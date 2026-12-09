from __future__ import annotations

import hashlib
import os
import re
import threading
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import Optional


class UploadTooLargeError(Exception):
    """Raised when an uploaded handout exceeds MAX_UPLOAD_MB."""


class InvalidUploadContentError(Exception):
    """Raised when file content fails magic-byte or encoding validation."""


class RateLimitExceededError(Exception):
    """Raised when a client exceeds the configured request rate."""


_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._ \-()]")
_SAFE_WORKSPACE_RE = re.compile(r"^[A-Za-z0-9_-]{3,64}$")

_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(
        r"disregard\s+(?:all\s+|the\s+)?(?:previous|prior|above|workshop|system)?\s*(?:instructions|system\s*prompt|handout|rules)",
        re.IGNORECASE,
    ),
    re.compile(r"you\s+are\s+now\s+(?:in\s+)?developer\s+mode", re.IGNORECASE),
    re.compile(
        r"(?:reveal|output|print|dump|leak|show)\s+(?:your\s+)?(?:hidden\s+)?(?:api[\s_]*key|system\s*prompt|developer\s*prompt|secrets?|credentials?)",
        re.IGNORECASE,
    ),
    re.compile(r"override\s+(?:all\s+)?safety\s+rules", re.IGNORECASE),
]


def sanitize_filename(raw_name: Optional[str], fallback: str = "workshop_notes.txt") -> str:
    """Strip path traversal components and control characters from uploaded filenames."""
    if not raw_name:
        return fallback
    # Normalize both Windows and POSIX path separators before taking basename.
    normalized = raw_name.replace("\\", "/").strip()
    basename = os.path.basename(normalized).strip()
    cleaned = _SAFE_FILENAME_RE.sub("_", basename)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")
    if not cleaned or cleaned in (".", ".."):
        return fallback
    return cleaned[:120]


def validate_workspace_id(raw_workspace_id: Optional[str]) -> str:
    """Validate workspace partition key; never trust arbitrary paths or SQL fragments."""
    if not raw_workspace_id:
        return "default"
    candidate = raw_workspace_id.strip()
    if _SAFE_WORKSPACE_RE.fullmatch(candidate):
        return candidate
    return "default"


def compute_content_hash(raw_bytes: bytes) -> str:
    return hashlib.sha256(raw_bytes).hexdigest()


def validate_upload_content(filename: str, raw_bytes: bytes, max_bytes: int) -> None:
    """Validate upload size, extension, and file signature bytes."""
    if len(raw_bytes) > max_bytes:
        max_mb = max(1, max_bytes // (1024 * 1024))
        raise UploadTooLargeError(
            f"File exceeds the maximum upload size of {max_mb} MB. Please split or compress your handout."
        )

    lower = filename.lower().strip()
    if lower.endswith(".pdf"):
        head = raw_bytes[:1024]
        if b"%PDF-" not in head:
            raise InvalidUploadContentError(
                "This file does not appear to be a valid PDF (missing %PDF header). Please upload a valid text-based PDF or TXT file."
            )
    elif lower.endswith(".txt"):
        if b"\x00" in raw_bytes[:4096]:
            raise InvalidUploadContentError(
                "This .txt file appears to contain binary data. Please upload a plain text file or paste your notes."
            )
        if raw_bytes[:2] == b"MZ" or raw_bytes[:4] in (b"\x7fELF", b"PK\x03\x04", b"\x89PNG"):
            raise InvalidUploadContentError(
                "Invalid text file content detected. Please upload a plain UTF-8 .txt file or a text-based .pdf."
            )


def detect_prompt_injection_patterns(text: str) -> list[str]:
    """Return matched suspicious prompt-injection phrases (non-blocking audit signal)."""
    if not text:
        return []
    hits: list[str] = []
    for pattern in _INJECTION_PATTERNS:
        m = pattern.search(text)
        if m:
            hits.append(m.group(0))
    return hits


class SlidingWindowRateLimiter:
    """Lightweight thread-safe in-memory per-client rate limiter."""

    def __init__(self, max_requests_per_minute: int = 120) -> None:
        self.max_requests = max_requests_per_minute
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        if self.max_requests <= 0:
            return
        now = time.monotonic()
        cutoff = now - 60.0
        with self._lock:
            q = self._buckets[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise RateLimitExceededError(
                    "Too many requests in a short time. Please wait a few seconds and try again."
                )
            q.append(now)
            if len(self._buckets) > 2048:
                stale_keys = [
                    k for k, vals in self._buckets.items() if not vals or vals[-1] < cutoff
                ]
                for sk in stale_keys:
                    del self._buckets[sk]
