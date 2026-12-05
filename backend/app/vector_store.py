from __future__ import annotations

import threading
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional, Protocol

import faiss
import numpy as np

from .models import DocumentMetadata, Passage
from .parser import parse_text_notes, parse_uploaded_file


class NoActiveDocumentError(Exception):
    """Raised when a chat query is submitted before any handout is uploaded."""


class StaleDocumentError(Exception):
    """Raised when the client references a replaced or outdated document ID."""


class Embedder(Protocol):
    def encode(self, texts: list[str]) -> np.ndarray: ...


class SentenceTransformerEmbedder:
    """Lazy-loading Hugging Face SentenceTransformer wrapper producing L2-normalized float32 vectors."""

    def __init__(self, model_name: str) -> None:
        self.model_name = model_name
        self._model = None
        self._load_lock = threading.Lock()

    def _ensure_loaded(self):
        if self._model is None:
            with self._load_lock:
                if self._model is None:
                    from sentence_transformers import SentenceTransformer

                    try:
                        self._model = SentenceTransformer(self.model_name, local_files_only=True)
                    except Exception:
                        self._model = SentenceTransformer(self.model_name)
        return self._model

    def warmup(self) -> None:
        self._ensure_loaded()

    def encode(self, texts: list[str]) -> np.ndarray:
        model = self._ensure_loaded()
        vectors = model.encode(
            texts,
            convert_to_numpy=True,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        arr = np.asarray(vectors, dtype=np.float32)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        return np.ascontiguousarray(arr, dtype=np.float32)


@dataclass
class IndexedDocument:
    doc_id: str
    filename: str
    source_type: str
    passages: list[Passage]
    passage_by_id: dict[str, Passage]
    index: faiss.IndexFlatIP
    page_count: Optional[int]
    paragraph_count: Optional[int]
    uploaded_at: str

    def to_metadata(self, include_passages: bool = True) -> DocumentMetadata:
        return DocumentMetadata(
            doc_id=self.doc_id,
            filename=self.filename,
            source_type=self.source_type,  # type: ignore[arg-type]
            status="ready",
            passage_count=len(self.passages),
            page_count=self.page_count,
            paragraph_count=self.paragraph_count,
            uploaded_at=self.uploaded_at,
            passages=self.passages if include_passages else [],
        )


class ActiveNoteStore:
    """Thread-safe in-memory store holding ONLY the student's active workshop notes and FAISS index."""

    def __init__(self, embedder: Embedder, max_passage_chars: int = 550) -> None:
        self._embedder = embedder
        self._max_passage_chars = max_passage_chars
        self._lock = threading.RLock()
        self._active: Optional[IndexedDocument] = None

    def _build_index(self, passages: list[Passage]) -> faiss.IndexFlatIP:
        texts = [p.text for p in passages]
        embeddings = self._embedder.encode(texts)
        if embeddings.ndim != 2 or embeddings.shape[0] != len(passages):
            raise RuntimeError("Embedding shape mismatch while indexing workshop notes.")
        dim = embeddings.shape[1]
        index = faiss.IndexFlatIP(dim)
        index.add(embeddings)
        return index

    def replace_with_file(self, *, filename: str, raw_bytes: bytes) -> DocumentMetadata:
        doc_id = uuid.uuid4().hex[:12]
        passages, source_type, page_count, paragraph_count = parse_uploaded_file(
            doc_id=doc_id,
            filename=filename,
            raw_bytes=raw_bytes,
            max_chars=self._max_passage_chars,
        )
        # Build FAISS index completely before replacing the active document.
        index = self._build_index(passages)
        indexed = IndexedDocument(
            doc_id=doc_id,
            filename=filename,
            source_type=source_type,
            passages=passages,
            passage_by_id={p.passage_id: p for p in passages},
            index=index,
            page_count=page_count,
            paragraph_count=paragraph_count,
            uploaded_at=datetime.now(timezone.utc).isoformat(),
        )
        with self._lock:
            self._active = indexed
        return indexed.to_metadata()

    def replace_with_pasted_text(self, *, filename: str, text: str) -> DocumentMetadata:
        clean_name = (filename or "").strip() or "Pasted Workshop Notes.txt"
        doc_id = uuid.uuid4().hex[:12]
        passages, paragraph_count = parse_text_notes(
            doc_id=doc_id,
            filename=clean_name,
            raw_text=text,
            source_type="pasted",
            max_chars=self._max_passage_chars,
        )
        index = self._build_index(passages)
        indexed = IndexedDocument(
            doc_id=doc_id,
            filename=clean_name,
            source_type="pasted",
            passages=passages,
            passage_by_id={p.passage_id: p for p in passages},
            index=index,
            page_count=None,
            paragraph_count=paragraph_count,
            uploaded_at=datetime.now(timezone.utc).isoformat(),
        )
        with self._lock:
            self._active = indexed
        return indexed.to_metadata()

    def get_active_metadata(self, include_passages: bool = True) -> Optional[DocumentMetadata]:
        with self._lock:
            if self._active is None:
                return None
            return self._active.to_metadata(include_passages=include_passages)

    def search(
        self,
        queries: list[str],
        *,
        top_k: int = 5,
        expected_doc_id: Optional[str] = None,
    ) -> tuple[IndexedDocument, list[tuple[Passage, float]]]:
        with self._lock:
            active = self._active

        if active is None:
            raise NoActiveDocumentError("Please upload or paste your workshop notes before asking a question.")

        if expected_doc_id and expected_doc_id != active.doc_id:
            raise StaleDocumentError(
                "Your active handout was replaced. Refreshing to use the latest handout."
            )

        clean_queries = [q.strip() for q in queries if q and q.strip()]
        if not clean_queries:
            raise ValueError("Question must not be empty.")

        q_vecs = self._embedder.encode(clean_queries)
        k = min(max(top_k, 1), len(active.passages))
        scores_mat, indices_mat = active.index.search(q_vecs, k)

        best_by_idx: dict[int, float] = {}
        for row_idx in range(scores_mat.shape[0]):
            for col_idx in range(scores_mat.shape[1]):
                p_idx = int(indices_mat[row_idx, col_idx])
                if p_idx < 0 or p_idx >= len(active.passages):
                    continue
                score = float(scores_mat[row_idx, col_idx])
                if p_idx not in best_by_idx or score > best_by_idx[p_idx]:
                    best_by_idx[p_idx] = score

        ranked = sorted(best_by_idx.items(), key=lambda item: item[1], reverse=True)[:k]
        results = [(active.passages[p_idx], score) for p_idx, score in ranked]
        return active, results
