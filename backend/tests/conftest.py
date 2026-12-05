from __future__ import annotations

import faulthandler
import hashlib
import math
import os
import re
from typing import Iterable

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
os.environ.setdefault("OMP_NUM_THREADS", "1")

# Prevent Windows SEH 0xc0000008 exception interference during FAISS OpenMP DLL init under pytest.
if faulthandler.is_enabled():
    faulthandler.disable()

import numpy as np


def build_minimal_pdf(pages_lines: list[list[str]]) -> bytes:
    """
    Build a minimal valid text-based PDF (PDF 1.4) in pure Python for tests and sample generation.
    Each entry in `pages_lines` is a list of text lines on that page.
    Passing `[[]]` produces a valid PDF page with zero readable text (simulating an image/scanned PDF).
    """
    objects: list[bytes] = []

    # 1: Catalog, 2: Pages, 3: Font (Helvetica)
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")

    page_obj_nums: list[int] = []
    # Reserve object 2 for Pages, object 3 for Font
    next_obj_num = 4
    page_and_content_objs: list[bytes] = []

    for lines in pages_lines:
        page_num = next_obj_num
        content_num = next_obj_num + 1
        next_obj_num += 2
        page_obj_nums.append(page_num)

        stream_cmds = ["BT", "/F1 11 Tf", "50 750 Td", "15 TL"]
        for line in lines:
            escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
            stream_cmds.append(f"({escaped}) Tj T*")
        stream_cmds.append("ET")
        stream_bytes = ("\n".join(stream_cmds) + "\n").encode("latin-1", errors="replace")

        page_obj = (
            f"{page_num} 0 obj\n"
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_num} 0 R >>\n"
            f"endobj\n"
        ).encode("ascii")
        content_obj = (
            f"{content_num} 0 obj\n"
            f"<< /Length {len(stream_bytes)} >>\n"
            f"stream\n"
        ).encode("ascii") + stream_bytes + b"endstream\nendobj\n"

        page_and_content_objs.append(page_obj)
        page_and_content_objs.append(content_obj)

    kids_str = " ".join(f"{n} 0 R" for n in page_obj_nums)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>\nendobj\n".encode("ascii"))
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")
    objects.extend(page_and_content_objs)

    pdf = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    pdf.extend(
        (
            f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\n"
            f"startxref\n{xref_offset}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(pdf)


class DeterministicTestEmbedder:
    """Fast deterministic bag-of-words hashed embedder for isolated unit/API tests without downloading HF models."""

    def __init__(self, dim: int = 128) -> None:
        self.dim = dim

    def _embed_one(self, text: str) -> np.ndarray:
        vec = np.zeros(self.dim, dtype=np.float32)
        tokens = re.findall(r"[a-z0-9_.]+", text.lower())
        # Add mild semantic bridges for unit test synonyms (e.g., exercise <-> lab, hand in <-> submit)
        synonym_map = {
            "exercise": "lab",
            "second": "2",
            "hand": "submit",
            "upload": "submit",
            "due": "deadline",
        }
        expanded: list[str] = list(tokens)
        for tok in tokens:
            if tok in synonym_map:
                expanded.append(synonym_map[tok])
        for tok in expanded:
            digest = hashlib.sha256(tok.encode("utf-8")).digest()
            idx = int.from_bytes(digest[:4], "little") % self.dim
            sign = 1.0 if digest[4] % 2 == 0 else -1.0
            vec[idx] += sign
        norm = float(math.sqrt(float(np.dot(vec, vec))))
        if norm > 0:
            vec /= norm
        return vec

    def encode(self, texts: Iterable[str]) -> np.ndarray:
        rows = [self._embed_one(t) for t in texts]
        return np.ascontiguousarray(np.vstack(rows), dtype=np.float32)
