from __future__ import annotations

import contextvars
import re
import threading
import time
from collections import deque
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator, Optional

import httpx

from .config import Settings, get_groq_api_key, get_groq_env_status

_SECRET_PATTERNS = re.compile(
    r"(gsk_[A-Za-z0-9_\-]+|Bearer\s+[A-Za-z0-9._\-]+|\borg_[A-Za-z0-9]+\b)",
    re.IGNORECASE,
)

_SAFE_RATE_LIMIT_HEADERS = (
    "x-ratelimit-limit-requests",
    "x-ratelimit-remaining-requests",
    "x-ratelimit-reset-requests",
    "x-ratelimit-limit-tokens",
    "x-ratelimit-remaining-tokens",
    "x-ratelimit-reset-tokens",
    "retry-after",
)

# Request-scoped runtime & correlation ID propagated transparently across chat, streaming, and Studio modules.
current_provider_runtime: contextvars.ContextVar[Optional["ProviderRuntime"]] = contextvars.ContextVar(
    "current_provider_runtime",
    default=None,
)
current_request_id: contextvars.ContextVar[Optional[str]] = contextvars.ContextVar(
    "current_request_id",
    default=None,
)


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sanitize_log_text(text: str) -> str:
    """Redact API keys, Bearer tokens, and org identifiers from telemetry or user-facing logs."""
    return _SECRET_PATTERNS.sub("[REDACTED]", str(text or ""))


def extract_safe_rate_limit_headers(headers: Any) -> dict[str, str]:
    if not headers:
        return {}
    out: dict[str, str] = {}
    for key in _SAFE_RATE_LIMIT_HEADERS:
        val = headers.get(key)
        if val is not None and str(val).strip():
            out[key] = sanitize_log_text(str(val).strip())
    return out


class CircuitBreakerOpenError(Exception):
    """Raised when consecutive upstream outages open the circuit breaker."""

    def __init__(self, retry_after_s: float) -> None:
        self.retry_after_s = max(1.0, float(retry_after_s))
        super().__init__(
            f"Upstream Groq circuit breaker is temporarily open after repeated failures. Retry in ~{int(round(self.retry_after_s))}s."
        )


class ProviderConcurrencyError(Exception):
    """Raised when bounded Groq concurrency slots are exhausted."""


class ProviderRuntime:
    """
    Centralized provider engine managing:
    - Connection-pooled shared httpx.Client
    - Bounded request concurrency semaphore
    - Upstream failure circuit breaker (closed -> open -> half_open)
    - Sanitized request diagnostics, rate-limit header tracking, and model availability catalog
    """

    def __init__(
        self,
        *,
        connect_timeout: float = 10.0,
        read_timeout: float = 45.0,
        max_concurrency: int = 6,
        failure_threshold: int = 4,
        cooldown_seconds: float = 30.0,
    ) -> None:
        self._connect_timeout = connect_timeout
        self._read_timeout = read_timeout
        self._semaphore = threading.BoundedSemaphore(max(1, max_concurrency))
        self._lock = threading.RLock()
        self._client: Optional[httpx.Client] = None

        self._failure_threshold = max(2, failure_threshold)
        self._cooldown_seconds = max(5.0, cooldown_seconds)
        self._consecutive_upstream_failures = 0
        self._opened_until_mono: float = 0.0
        self._circuit_state: str = "closed"

        self._auth_status: str = "not_tested"
        self._last_auth_check_at: Optional[str] = None
        self._available_models: list[str] = []
        self._models_checked_at: Optional[str] = None
        self._last_success: Optional[dict[str, Any]] = None
        self._last_failure: Optional[dict[str, Any]] = None
        self._rate_limit_headers: dict[str, str] = {}
        self._error_counts: dict[str, int] = {}
        self._recent_requests: deque[dict[str, Any]] = deque(maxlen=15)

    def get_shared_client(self) -> httpx.Client:
        with self._lock:
            if self._client is None or self._client.is_closed:
                self._client = httpx.Client(
                    timeout=httpx.Timeout(self._read_timeout, connect=self._connect_timeout),
                    limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
                )
            return self._client

    def close(self) -> None:
        with self._lock:
            if self._client is not None and not self._client.is_closed:
                try:
                    self._client.close()
                except Exception:
                    pass
                self._client = None

    def before_request(self) -> None:
        with self._lock:
            now = time.monotonic()
            if self._circuit_state == "open":
                if now < self._opened_until_mono:
                    raise CircuitBreakerOpenError(self._opened_until_mono - now)
                self._circuit_state = "half_open"

    @contextmanager
    def concurrency_slot(self, timeout_s: float = 8.0) -> Iterator[None]:
        acquired = self._semaphore.acquire(timeout=timeout_s)
        if not acquired:
            raise ProviderConcurrencyError(
                "Too many concurrent AI requests are active right now. Please wait a moment and retry."
            )
        try:
            yield
        finally:
            self._semaphore.release()

    def record_success(
        self,
        *,
        request_id: Optional[str],
        operation: str,
        model: str,
        latency_ms: float,
        headers: Any = None,
    ) -> None:
        safe_headers = extract_safe_rate_limit_headers(headers)
        now_iso = _utc_now()
        with self._lock:
            self._consecutive_upstream_failures = 0
            self._circuit_state = "closed"
            self._opened_until_mono = 0.0
            self._auth_status = "operational"
            self._last_auth_check_at = now_iso
            if safe_headers:
                self._rate_limit_headers.update(safe_headers)
            entry = {
                "request_id": request_id or "internal",
                "operation": operation,
                "model": model,
                "status": "ok",
                "latency_ms": round(float(latency_ms), 1),
                "timestamp": now_iso,
                "error_type": None,
            }
            self._last_success = entry
            self._recent_requests.appendleft(entry)

    def record_failure(
        self,
        *,
        request_id: Optional[str],
        operation: str,
        model: str,
        error_type: str,
        message: str,
        status_code: int,
        headers: Any = None,
        count_circuit: bool = False,
        latency_ms: Optional[float] = None,
    ) -> None:
        safe_headers = extract_safe_rate_limit_headers(headers)
        now_iso = _utc_now()
        safe_msg = sanitize_log_text(message)
        with self._lock:
            self._error_counts[error_type] = self._error_counts.get(error_type, 0) + 1
            if safe_headers:
                self._rate_limit_headers.update(safe_headers)

            if error_type in ("groq_missing_key",):
                self._auth_status = "not_configured"
            elif error_type in ("groq_auth_error",):
                self._auth_status = "unavailable"
            elif error_type == "groq_rate_limit":
                self._auth_status = "rate_limited"
            elif error_type in ("groq_timeout", "groq_unavailable", "circuit_open", "groq_concurrency_limit"):
                self._auth_status = "degraded" if self._last_success else "unavailable"

            if count_circuit:
                self._consecutive_upstream_failures += 1
                if (
                    self._circuit_state == "half_open"
                    or self._consecutive_upstream_failures >= self._failure_threshold
                ):
                    self._circuit_state = "open"
                    self._opened_until_mono = time.monotonic() + self._cooldown_seconds

            failure_entry = {
                "request_id": request_id or "internal",
                "operation": operation,
                "model": model,
                "status": "error",
                "error_type": error_type,
                "status_code": status_code,
                "message": safe_msg,
                "latency_ms": round(float(latency_ms), 1) if latency_ms is not None else None,
                "timestamp": now_iso,
            }
            self._last_failure = failure_entry
            self._recent_requests.appendleft(
                {
                    "request_id": failure_entry["request_id"],
                    "operation": operation,
                    "model": model,
                    "status": "error",
                    "latency_ms": failure_entry["latency_ms"],
                    "timestamp": now_iso,
                    "error_type": error_type,
                }
            )

    def fetch_live_models(
        self,
        *,
        settings: Settings,
        http_client: Optional[httpx.Client] = None,
    ) -> dict[str, Any]:
        """Explicit check against Groq /v1/models validating credential auth cleanly without consuming completion tokens."""
        api_key = get_groq_api_key()
        if not api_key:
            with self._lock:
                self._auth_status = "not_configured"
            return {
                "checked": False,
                "auth_status": "not_configured",
                "error": "GROQ_API_KEY is missing.",
                "models": [],
            }

        client = http_client or self.get_shared_client()
        url = f"{settings.groq_api_base_url}/models"
        req_id = current_request_id.get() or "probe_models"
        t0 = time.perf_counter()
        try:
            resp = client.get(
                url,
                headers={"Authorization": f"Bearer {api_key}"},
                timeout=httpx.Timeout(12.0, connect=8.0),
            )
        except httpx.TimeoutException:
            self.record_failure(
                request_id=req_id,
                operation="models_probe",
                model="models",
                error_type="groq_timeout",
                message="Timed out checking Groq /models.",
                status_code=504,
                count_circuit=True,
                latency_ms=(time.perf_counter() - t0) * 1000.0,
            )
            return {"checked": True, "auth_status": "unavailable", "error": "Timeout reaching Groq /models.", "models": []}
        except httpx.RequestError:
            self.record_failure(
                request_id=req_id,
                operation="models_probe",
                model="models",
                error_type="groq_unavailable",
                message="Network connection error reaching Groq /models.",
                status_code=503,
                count_circuit=True,
                latency_ms=(time.perf_counter() - t0) * 1000.0,
            )
            return {"checked": True, "auth_status": "unavailable", "error": "Could not reach Groq /models.", "models": []}

        latency_ms = (time.perf_counter() - t0) * 1000.0
        if resp.status_code in (401, 403):
            self.record_failure(
                request_id=req_id,
                operation="models_probe",
                model="models",
                error_type="groq_auth_error",
                message="Groq API authentication failed (HTTP 401/403). Check GROQ_API_KEY.",
                status_code=resp.status_code,
                headers=resp.headers,
                count_circuit=False,
                latency_ms=latency_ms,
            )
            return {"checked": True, "auth_status": "unavailable", "error": "Authentication failed.", "models": []}

        if resp.status_code == 429:
            self.record_failure(
                request_id=req_id,
                operation="models_probe",
                model="models",
                error_type="groq_rate_limit",
                message="Groq rate limit active on account.",
                status_code=429,
                headers=resp.headers,
                count_circuit=False,
                latency_ms=latency_ms,
            )
            return {"checked": True, "auth_status": "rate_limited", "error": "Rate limited.", "models": self._available_models}

        if resp.status_code >= 500:
            self.record_failure(
                request_id=req_id,
                operation="models_probe",
                model="models",
                error_type="groq_unavailable",
                message=f"Groq server error HTTP {resp.status_code}.",
                status_code=resp.status_code,
                headers=resp.headers,
                count_circuit=True,
                latency_ms=latency_ms,
            )
            return {"checked": True, "auth_status": "unavailable", "error": f"HTTP {resp.status_code}", "models": []}

        try:
            payload = resp.json()
            ids = sorted({str(item["id"]) for item in payload.get("data", []) if isinstance(item, dict) and item.get("id")})
        except Exception:
            ids = []

        with self._lock:
            self._available_models = ids
            self._models_checked_at = _utc_now()
        self.record_success(
            request_id=req_id,
            operation="models_probe",
            model=settings.groq_model,
            latency_ms=latency_ms,
            headers=resp.headers,
        )
        return {
            "checked": True,
            "auth_status": "operational",
            "latency_ms": round(latency_ms, 1),
            "models": ids,
        }

    def get_snapshot(
        self,
        *,
        settings: Settings,
        storage: Any = None,
        external_integrations: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        env_info = get_groq_env_status()
        with self._lock:
            auth_status = "not_configured" if not env_info["configured"] else self._auth_status
            cache_stats = storage.get_cache_stats() if storage is not None and hasattr(storage, "get_cache_stats") else {
                "embedding_cache_entries": 0,
                "external_cache_entries": 0,
            }
            return {
                "backend_reachable": True,
                "auth_status": auth_status,
                "last_auth_check_at": self._last_auth_check_at,
                "key_configured": env_info["configured"],
                "env_source": env_info["source"],
                "configured_model": settings.groq_model,
                "default_model": settings.groq_model,
                "available_models": list(self._available_models),
                "available_models_checked_at": self._models_checked_at,
                "circuit_state": self._circuit_state,
                "max_concurrency": settings.groq_max_concurrency,
                "timeouts": {
                    "connect_seconds": settings.groq_connect_timeout,
                    "read_seconds": settings.groq_read_timeout,
                },
                "last_success": dict(self._last_success) if self._last_success else None,
                "last_failure": dict(self._last_failure) if self._last_failure else None,
                "rate_limit_headers": dict(self._rate_limit_headers),
                "error_counts": dict(self._error_counts),
                "recent_requests": list(self._recent_requests),
                "cache_stats": cache_stats,
                "feature_flags": {
                    "whisper_transcription": settings.enable_whisper_transcription,
                    "public_research": settings.enable_public_research,
                    "concept_labs": settings.enable_concept_labs,
                    "hybrid_retrieval": settings.enable_hybrid_retrieval,
                    "reranker": settings.enable_reranker,
                },
                "optional_integrations": external_integrations or {},
            }
