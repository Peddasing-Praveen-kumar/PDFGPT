from __future__ import annotations

import gc
import os
import threading
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable, Literal, Optional, Protocol

import faiss
import numpy as np

from .models import DocumentMetadata, Passage
from .parser import parse_text_notes, parse_uploaded_file
from .retrieval import (
    _QUERY_FILLER_WORDS,
    _STOPWORDS,
    BM25Index,
    OptionalCrossEncoderReranker,
    is_broad_summary_query,
    is_referential_followup,
    lightweight_rerank,
    passage_noise_penalty,
    reciprocal_rank_fusion,
    tokenize_for_bm25,
)
from .security import compute_content_hash, sanitize_filename, validate_upload_content
from .storage import SQLiteStorage


class NoActiveDocumentError(Exception):
    """Raised when a chat query is submitted before any handout is uploaded."""


class StaleDocumentError(Exception):
    """Raised when the client references a replaced or outdated document ID."""


class Embedder(Protocol):
    def encode(self, texts: list[str]) -> np.ndarray: ...


class SentenceTransformerEmbedder:
    """Lazy-loading Hugging Face embedder (prefers low-RAM ONNX Runtime, falls back to PyTorch)."""

    def __init__(self, model_name: str) -> None:
        self.model_name = model_name
        self._model = None
        self._onnx_session = None
        self._onnx_tokenizer = None
        self._onnx_input_names: set[str] = set()
        self._backend: Optional[str] = None
        self._load_lock = threading.Lock()

    def _try_load_onnx(self) -> bool:
        import os

        pref = (os.getenv("EMBEDDING_RUNTIME") or "auto").strip().lower()
        if pref in ("torch", "pytorch", "sentence-transformers"):
            return False

        try:
            from huggingface_hub import hf_hub_download
            import onnxruntime as ort
            from tokenizers import Tokenizer
        except ImportError:
            return False

        onnx_candidates = (
            "onnx/model_quint8_avx2.onnx",
            "onnx/model.onnx",
        )
        tok_path: Optional[str] = None
        onnx_path: Optional[str] = None

        for local_only in (True, False):
            try:
                tok_path = hf_hub_download(self.model_name, "tokenizer.json", local_files_only=local_only)
                for candidate in onnx_candidates:
                    try:
                        onnx_path = hf_hub_download(self.model_name, candidate, local_files_only=local_only)
                        break
                    except Exception:
                        continue
                if tok_path and onnx_path:
                    break
            except Exception:
                if not local_only:
                    return False

        if not tok_path or not onnx_path:
            return False

        try:
            so = ort.SessionOptions()
            so.intra_op_num_threads = 1
            so.inter_op_num_threads = 1
            so.enable_cpu_mem_arena = True
            so.enable_mem_pattern = True
            sess = ort.InferenceSession(onnx_path, sess_options=so, providers=["CPUExecutionProvider"])
            tok = Tokenizer.from_file(tok_path)
            tok.enable_truncation(max_length=256)
            tok.enable_padding(pad_id=0, pad_token="[PAD]")
        except Exception:
            return False

        self._onnx_session = sess
        self._onnx_tokenizer = tok
        self._onnx_input_names = {inp.name for inp in sess.get_inputs()}
        self._backend = "onnx"
        return True

    def _ensure_loaded(self):
        if self._backend is None:
            with self._load_lock:
                if self._backend is None:
                    if self._try_load_onnx():
                        return self._onnx_session
                    import os

                    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
                    try:
                        import torch

                        torch.set_num_threads(1)
                    except Exception:
                        pass
                    from sentence_transformers import SentenceTransformer

                    try:
                        self._model = SentenceTransformer(self.model_name, local_files_only=True)
                    except Exception:
                        self._model = SentenceTransformer(self.model_name)
                    self._backend = "torch"
        return self._onnx_session if self._backend == "onnx" else self._model

    def warmup(self) -> None:
        self._ensure_loaded()

    def _encode_onnx(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, 384), dtype=np.float32)

        assert self._onnx_session is not None
        assert self._onnx_tokenizer is not None
        batch_size = 16
        # Sort by character length so short chunks are not padded to a long outlier's length.
        order = sorted(range(len(texts)), key=lambda idx: len(texts[idx])) if len(texts) > batch_size else list(range(len(texts)))
        ordered_texts = [texts[idx] for idx in order]
        batches: list[np.ndarray] = []
        for start in range(0, len(ordered_texts), batch_size):
            batch_texts = ordered_texts[start : start + batch_size]
            encodings = self._onnx_tokenizer.encode_batch(batch_texts)
            input_ids = np.array([e.ids for e in encodings], dtype=np.int64)
            attention_mask = np.array([e.attention_mask for e in encodings], dtype=np.int64)
            feeds: dict[str, np.ndarray] = {
                "input_ids": input_ids,
                "attention_mask": attention_mask,
            }
            if "token_type_ids" in self._onnx_input_names:
                feeds["token_type_ids"] = np.array([e.type_ids for e in encodings], dtype=np.int64)

            token_embeddings = self._onnx_session.run(None, feeds)[0]
            mask_expanded = attention_mask[:, :, None].astype(np.float32)
            pooled = (token_embeddings * mask_expanded).sum(axis=1) / np.clip(mask_expanded.sum(axis=1), 1e-9, None)
            norms = np.linalg.norm(pooled, axis=1, keepdims=True)
            normalized = (pooled / np.clip(norms, 1e-12, None)).astype(np.float32)
            batches.append(normalized)

        out = np.vstack(batches) if len(batches) > 1 else batches[0]
        if order != list(range(len(texts))):
            restored = np.empty_like(out)
            for pos, orig_idx in enumerate(order):
                restored[orig_idx] = out[pos]
            out = restored
        return np.ascontiguousarray(out, dtype=np.float32)

    def encode(self, texts: list[str]) -> np.ndarray:
        self._ensure_loaded()
        if self._backend == "onnx":
            return self._encode_onnx(texts)

        model = self._model
        try:
            import torch

            with torch.inference_mode():
                vectors = model.encode(
                    texts,
                    batch_size=16,
                    convert_to_numpy=True,
                    normalize_embeddings=True,
                    show_progress_bar=False,
                )
        except Exception:
            vectors = model.encode(
                texts,
                batch_size=16,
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
    workspace_id: str
    filename: str
    source_type: str
    passages: list[Passage]
    passage_by_id: dict[str, Passage]
    index: faiss.IndexFlatIP
    bm25: BM25Index
    page_count: Optional[int]
    paragraph_count: Optional[int]
    uploaded_at: str
    content_hash: str
    size_bytes: int
    version: int = 1
    duplicate_of: Optional[str] = None
    ocr_used: bool = False
    _meta_full: Optional[DocumentMetadata] = field(default=None, init=False, repr=False)
    _meta_summary: Optional[DocumentMetadata] = field(default=None, init=False, repr=False)

    def invalidate_meta_cache(self) -> None:
        self._meta_full = None
        self._meta_summary = None

    def to_metadata(self, include_passages: bool = True, is_active: bool = True) -> DocumentMetadata:
        cached = self._meta_full if include_passages else self._meta_summary
        if cached is not None:
            return cached if cached.is_active == is_active else cached.model_copy(update={"is_active": is_active})
        built = DocumentMetadata(
            doc_id=self.doc_id,
            filename=self.filename,
            source_type=self.source_type,  # type: ignore[arg-type]
            status="ready",
            passage_count=len(self.passages),
            page_count=self.page_count,
            paragraph_count=self.paragraph_count,
            uploaded_at=self.uploaded_at,
            passages=self.passages if include_passages else [],
            content_hash=self.content_hash,
            size_bytes=self.size_bytes,
            version=self.version,
            is_active=is_active,
            duplicate_of=self.duplicate_of,
            ocr_used=self.ocr_used,
        )
        if include_passages:
            self._meta_full = built
        else:
            self._meta_summary = built
        return built


class ActiveNoteStore:
    """
    Thread-safe hybrid FAISS + BM25 document store with SQLite persistence,
    bounded LRU workspace memory cache, lazy hydration, content-hash embedding
    caching, atomic replacement, and multi-document search.
    """

    def __init__(
        self,
        embedder: Embedder,
        max_passage_chars: int = 550,
        storage: Optional[SQLiteStorage] = None,
        max_upload_mb: int = 15,
        enable_cross_encoder: bool = False,
        enable_ocr: bool = False,
        max_cached_workspaces: Optional[int] = None,
    ) -> None:
        self._embedder = embedder
        self._max_passage_chars = max_passage_chars
        self._storage = storage or SQLiteStorage(":memory:")
        self._max_upload_bytes = max_upload_mb * 1024 * 1024
        self._enable_cross_encoder = enable_cross_encoder
        self._enable_ocr = enable_ocr
        self._cross_encoder: Optional[OptionalCrossEncoderReranker] = (
            OptionalCrossEncoderReranker() if enable_cross_encoder else None
        )
        if max_cached_workspaces is None:
            try:
                max_cached_workspaces = int((os.getenv("MAX_CACHED_WORKSPACES") or "32").strip())
            except ValueError:
                max_cached_workspaces = 32
        self._max_cached_workspaces = max(2, min(512, int(max_cached_workspaces)))
        self._lock = threading.RLock()
        self._docs: OrderedDict[str, dict[str, IndexedDocument]] = OrderedDict()
        self._active_id: dict[str, str] = {}
        self._empty_workspaces: OrderedDict[str, None] = OrderedDict()
        self._restore_from_storage()

    def get_cached_workspace_count(self) -> int:
        with self._lock:
            return len(self._docs)

    def _evict_if_needed_locked(self, protect_workspace: Optional[str] = None) -> None:
        while len(self._docs) > self._max_cached_workspaces:
            evict_ws: Optional[str] = None
            for ws_key in self._docs.keys():
                if ws_key != protect_workspace:
                    evict_ws = ws_key
                    break
            if evict_ws is None:
                break
            self._docs.pop(evict_ws, None)
            self._active_id.pop(evict_ws, None)

    def _mark_empty_locked(self, workspace_id: str) -> None:
        self._empty_workspaces[workspace_id] = None
        self._empty_workspaces.move_to_end(workspace_id)
        while len(self._empty_workspaces) > 4096:
            self._empty_workspaces.popitem(last=False)

    def _build_workspace_docs(self, workspace_id: str) -> tuple[dict[str, IndexedDocument], Optional[str]]:
        docs = self._storage.list_documents(workspace_id, include_passages=True)
        ws_map: dict[str, IndexedDocument] = {}
        active_doc_id: Optional[str] = None
        for doc in docs:
            if not doc.passages:
                continue
            content_hash = doc.content_hash or ""
            cached_vecs = self._storage.get_cached_embeddings(content_hash, self._model_cache_key())
            if (
                cached_vecs is not None
                and cached_vecs.shape[0] == len(doc.passages)
                and np.all(np.isfinite(cached_vecs))
            ):
                index = self._build_faiss_index(cached_vecs)
            else:
                vecs = self._embedder.encode([p.text for p in doc.passages])
                if content_hash and np.all(np.isfinite(vecs)):
                    self._storage.save_cached_embeddings(content_hash, self._model_cache_key(), vecs)
                index = self._build_faiss_index(vecs)

            ws_map[doc.doc_id] = IndexedDocument(
                doc_id=doc.doc_id,
                workspace_id=workspace_id,
                filename=doc.filename,
                source_type=doc.source_type,
                passages=doc.passages,
                passage_by_id={p.passage_id: p for p in doc.passages},
                index=index,
                bm25=BM25Index(doc.passages),
                page_count=doc.page_count,
                paragraph_count=doc.paragraph_count,
                uploaded_at=doc.uploaded_at,
                content_hash=content_hash,
                size_bytes=doc.size_bytes or 0,
                version=doc.version,
                duplicate_of=doc.duplicate_of,
                ocr_used=doc.ocr_used,
            )
            if doc.is_active:
                active_doc_id = doc.doc_id
        if ws_map and not active_doc_id:
            active_doc_id = next(iter(ws_map.keys()))
        return ws_map, active_doc_id

    def _ensure_workspace_loaded(self, workspace_id: str) -> None:
        with self._lock:
            if workspace_id in self._docs:
                self._docs.move_to_end(workspace_id)
                return
            if workspace_id in self._empty_workspaces:
                self._empty_workspaces.move_to_end(workspace_id)
                return

        try:
            ws_map, active_doc_id = self._build_workspace_docs(workspace_id)
        except Exception:
            return

        with self._lock:
            if workspace_id in self._docs:
                self._docs.move_to_end(workspace_id)
                return
            if not ws_map:
                self._mark_empty_locked(workspace_id)
                return
            self._empty_workspaces.pop(workspace_id, None)
            self._docs[workspace_id] = ws_map
            self._docs.move_to_end(workspace_id)
            if active_doc_id:
                self._active_id[workspace_id] = active_doc_id
            self._evict_if_needed_locked(protect_workspace=workspace_id)

    def _model_cache_key(self) -> str:
        base = getattr(self._embedder, "model_name", type(self._embedder).__name__)
        return f"{base}::c{self._max_passage_chars}"

    def _build_faiss_index(self, vectors: np.ndarray) -> faiss.IndexFlatIP:
        dim = vectors.shape[1]
        index = faiss.IndexFlatIP(dim)
        index.add(np.ascontiguousarray(vectors, dtype=np.float32))
        return index

    def _get_or_compute_embeddings(
        self,
        content_hash: str,
        passages: list[Passage],
        progress_callback: Optional[Callable[[int, int], None]] = None,
    ) -> np.ndarray:
        model_key = self._model_cache_key()
        cached = self._storage.get_cached_embeddings(content_hash, model_key)
        total = len(passages)
        if (
            cached is not None
            and cached.shape[0] == total
            and np.all(np.isfinite(cached))
        ):
            if progress_callback is not None:
                progress_callback(total, total)
            return cached

        texts = [p.text for p in passages]
        if progress_callback is not None and total > 32:
            slice_size = 32
            slices: list[np.ndarray] = []
            for start in range(0, total, slice_size):
                sub_texts = texts[start : start + slice_size]
                part = self._embedder.encode(sub_texts)
                slices.append(part)
                progress_callback(min(total, start + len(sub_texts)), total)
            vectors = np.ascontiguousarray(np.vstack(slices), dtype=np.float32)
        else:
            vectors = self._embedder.encode(texts)
            if progress_callback is not None:
                progress_callback(total, total)
        if vectors.ndim != 2 or vectors.shape[0] != total or not np.all(np.isfinite(vectors)):
            raise RuntimeError("Embedding shape or value mismatch while indexing workshop notes.")
        self._storage.save_cached_embeddings(content_hash, model_key, vectors)
        return vectors

    def _restore_from_storage(self) -> None:
        # Warm only the hottest recent workspaces at boot; older workspaces hydrate lazily on demand.
        try:
            warmup_limit = min(8, self._max_cached_workspaces)
            workspaces = self._storage.list_workspaces(limit=warmup_limit)
        except Exception:
            return

        for ws in workspaces:
            try:
                ws_map, active_doc_id = self._build_workspace_docs(ws)
            except Exception:
                continue
            if ws_map:
                with self._lock:
                    self._docs[ws] = ws_map
                    if active_doc_id:
                        self._active_id[ws] = active_doc_id
                    self._evict_if_needed_locked(protect_workspace=ws)

    def replace_with_file(
        self,
        *,
        filename: str,
        raw_bytes: bytes,
        workspace_id: str = "default",
        stage_callback: Optional[Callable[[str, int, int], None]] = None,
    ) -> DocumentMetadata:
        safe_name = sanitize_filename(filename, fallback="workshop_notes.txt")
        validate_upload_content(safe_name, raw_bytes, self._max_upload_bytes)

        content_hash = compute_content_hash(raw_bytes)
        size_bytes = len(raw_bytes)
        existing_dup = self._storage.find_by_hash(workspace_id, content_hash)
        next_version = self._storage.count_versions_for_filename(workspace_id, safe_name) + 1

        if stage_callback is not None:
            stage_callback("parsing", 0, 0)
        doc_id = uuid.uuid4().hex[:12]
        passages, source_type, page_count, paragraph_count = parse_uploaded_file(
            doc_id=doc_id,
            filename=safe_name,
            raw_bytes=raw_bytes,
            max_chars=self._max_passage_chars,
            version=next_version,
            enable_ocr=self._enable_ocr,
        )
        del raw_bytes

        total_passages = len(passages)
        if stage_callback is not None:
            stage_callback("indexing", 0, total_passages)

        # Build FAISS & BM25 completely before mutating active state (atomic replacement guarantee!).
        vectors = self._get_or_compute_embeddings(
            content_hash,
            passages,
            progress_callback=(
                (lambda done, tot: stage_callback("indexing", done, tot))
                if stage_callback is not None
                else None
            ),
        )
        if stage_callback is not None:
            stage_callback("saving", total_passages, total_passages)
        index = self._build_faiss_index(vectors)
        bm25 = BM25Index(passages)
        ocr_used = any(p.ocr_extracted for p in passages)

        indexed = IndexedDocument(
            doc_id=doc_id,
            workspace_id=workspace_id,
            filename=safe_name,
            source_type=source_type,
            passages=passages,
            passage_by_id={p.passage_id: p for p in passages},
            index=index,
            bm25=bm25,
            page_count=page_count,
            paragraph_count=paragraph_count,
            uploaded_at=datetime.now(timezone.utc).isoformat(),
            content_hash=content_hash,
            size_bytes=size_bytes,
            version=next_version,
            duplicate_of=existing_dup.filename if existing_dup else None,
            ocr_used=ocr_used,
        )
        meta = indexed.to_metadata(include_passages=True, is_active=True)

        # Persist to SQLite FIRST inside the lock so storage failures never leave RAM split-brained.
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            self._storage.save_document(workspace_id, meta, set_active=True)
            self._empty_workspaces.pop(workspace_id, None)
            self._docs.setdefault(workspace_id, {})[doc_id] = indexed
            self._docs.move_to_end(workspace_id)
            self._active_id[workspace_id] = doc_id
            self._evict_if_needed_locked(protect_workspace=workspace_id)

        if total_passages > 200:
            gc.collect()
        return meta

    def replace_with_pasted_text(
        self,
        *,
        filename: str,
        text: str,
        workspace_id: str = "default",
    ) -> DocumentMetadata:
        safe_name = sanitize_filename(filename, fallback="Pasted Workshop Notes.txt")
        raw_bytes = text.encode("utf-8", errors="replace")
        content_hash = compute_content_hash(raw_bytes)
        existing_dup = self._storage.find_by_hash(workspace_id, content_hash)
        next_version = self._storage.count_versions_for_filename(workspace_id, safe_name) + 1

        doc_id = uuid.uuid4().hex[:12]
        passages, paragraph_count = parse_text_notes(
            doc_id=doc_id,
            filename=safe_name,
            raw_text=text,
            source_type="pasted",
            max_chars=self._max_passage_chars,
            version=next_version,
        )

        vectors = self._get_or_compute_embeddings(content_hash, passages)
        index = self._build_faiss_index(vectors)
        bm25 = BM25Index(passages)

        indexed = IndexedDocument(
            doc_id=doc_id,
            workspace_id=workspace_id,
            filename=safe_name,
            source_type="pasted",
            passages=passages,
            passage_by_id={p.passage_id: p for p in passages},
            index=index,
            bm25=bm25,
            page_count=None,
            paragraph_count=paragraph_count,
            uploaded_at=datetime.now(timezone.utc).isoformat(),
            content_hash=content_hash,
            size_bytes=len(raw_bytes),
            version=next_version,
            duplicate_of=existing_dup.filename if existing_dup else None,
            ocr_used=False,
        )
        meta = indexed.to_metadata(include_passages=True, is_active=True)

        # Persist to SQLite FIRST inside the lock so storage failures never leave RAM split-brained.
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            self._storage.save_document(workspace_id, meta, set_active=True)
            self._empty_workspaces.pop(workspace_id, None)
            self._docs.setdefault(workspace_id, {})[doc_id] = indexed
            self._docs.move_to_end(workspace_id)
            self._active_id[workspace_id] = doc_id
            self._evict_if_needed_locked(protect_workspace=workspace_id)

        return meta

    def get_active_metadata(
        self,
        include_passages: bool = True,
        workspace_id: str = "default",
    ) -> Optional[DocumentMetadata]:
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            active_id = self._active_id.get(workspace_id)
            if not active_id:
                return None
            doc = self._docs.get(workspace_id, {}).get(active_id)
            if doc is None:
                return None
            return doc.to_metadata(include_passages=include_passages, is_active=True)

    def list_documents(
        self,
        workspace_id: str = "default",
        include_passages: bool = False,
    ) -> list[DocumentMetadata]:
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            active_id = self._active_id.get(workspace_id)
            ws_docs = list(self._docs.get(workspace_id, {}).values())
        ws_docs.sort(key=lambda d: d.uploaded_at, reverse=True)
        return [
            d.to_metadata(include_passages=include_passages, is_active=(d.doc_id == active_id))
            for d in ws_docs
        ]

    def get_document(self, doc_id: str, workspace_id: str = "default") -> Optional[DocumentMetadata]:
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            active_id = self._active_id.get(workspace_id)
            doc = self._docs.get(workspace_id, {}).get(doc_id)
            if doc is None:
                return None
            return doc.to_metadata(include_passages=True, is_active=(doc.doc_id == active_id))

    def activate_document(self, doc_id: str, workspace_id: str = "default") -> Optional[DocumentMetadata]:
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            doc = self._docs.get(workspace_id, {}).get(doc_id)
            if doc is None:
                return None
            self._storage.set_active_document(workspace_id, doc_id)
            self._active_id[workspace_id] = doc_id
            return doc.to_metadata(include_passages=True, is_active=True)

    def rename_document(
        self,
        doc_id: str,
        new_filename: str,
        workspace_id: str = "default",
    ) -> Optional[DocumentMetadata]:
        safe_name = sanitize_filename(new_filename, fallback="workshop_notes.txt")
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            doc = self._docs.get(workspace_id, {}).get(doc_id)
            if doc is None:
                return None
            self._storage.rename_document(workspace_id, doc_id, safe_name)
            doc.filename = safe_name
            for p in doc.passages:
                p.filename = safe_name
                p.doc_title = safe_name
            doc.invalidate_meta_cache()
            active_id = self._active_id.get(workspace_id)
            return doc.to_metadata(include_passages=True, is_active=(doc.doc_id == active_id))

    def delete_document(self, doc_id: str, workspace_id: str = "default") -> bool:
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            ws_docs = self._docs.get(workspace_id, {})
            if doc_id not in ws_docs:
                return False
            self._storage.delete_document(workspace_id, doc_id)
            del ws_docs[doc_id]
            if not ws_docs:
                self._docs.pop(workspace_id, None)
                self._active_id.pop(workspace_id, None)
                self._mark_empty_locked(workspace_id)
            elif self._active_id.get(workspace_id) == doc_id:
                remaining = sorted(ws_docs.values(), key=lambda d: d.uploaded_at, reverse=True)
                self._active_id[workspace_id] = remaining[0].doc_id
            return True

    def _resolve_target_docs(
        self,
        *,
        workspace_id: str,
        expected_doc_id: Optional[str],
        selected_doc_ids: Optional[list[str]],
    ) -> list[IndexedDocument]:
        self._ensure_workspace_loaded(workspace_id)
        with self._lock:
            ws_docs = self._docs.get(workspace_id, {})
            active_id = self._active_id.get(workspace_id)

            if selected_doc_ids:
                targets = [ws_docs[did] for did in selected_doc_ids if did in ws_docs]
                if not targets:
                    raise NoActiveDocumentError(
                        "None of the selected workshop documents exist. Please upload or select a handout."
                    )
                return targets

            active = ws_docs.get(active_id) if active_id else None
            if active is None:
                raise NoActiveDocumentError("Please upload or paste your workshop notes before asking a question.")
            if expected_doc_id and expected_doc_id != active.doc_id:
                raise StaleDocumentError(
                    "Your active handout was replaced. Refreshing to use the latest handout."
                )
            return [active]

    def search(
        self,
        queries: list[str],
        *,
        top_k: int = 6,
        expected_doc_id: Optional[str] = None,
        selected_doc_ids: Optional[list[str]] = None,
        retrieval_mode: Literal["faiss", "hybrid", "hybrid_rerank"] = "hybrid_rerank",
        workspace_id: str = "default",
    ) -> tuple[IndexedDocument, list[tuple[Passage, float]]]:
        targets = self._resolve_target_docs(
            workspace_id=workspace_id,
            expected_doc_id=expected_doc_id,
            selected_doc_ids=selected_doc_ids,
        )

        clean_queries = [q.strip() for q in queries if q and q.strip()]
        if not clean_queries:
            raise ValueError("Question must not be empty.")

        q_vecs = self._embedder.encode(clean_queries)
        primary_doc = targets[0]
        passage_lookup: dict[str, Passage] = {}
        semantic_best: dict[str, float] = {}
        lexical_best: dict[str, float] = {}

        # Search each selected document cleanly (isolating passages to target doc_ids only).
        for doc in targets:
            k_doc = min(max(top_k * 2, 6), len(doc.passages))
            scores_mat, indices_mat = doc.index.search(q_vecs, k_doc)
            for row_idx in range(scores_mat.shape[0]):
                for col_idx in range(scores_mat.shape[1]):
                    p_idx = int(indices_mat[row_idx, col_idx])
                    if p_idx < 0 or p_idx >= len(doc.passages):
                        continue
                    passage = doc.passages[p_idx]
                    key = f"{doc.doc_id}::{passage.passage_id}"
                    passage_lookup[key] = passage
                    score = float(scores_mat[row_idx, col_idx])
                    if key not in semantic_best or score > semantic_best[key]:
                        semantic_best[key] = score

            if retrieval_mode in ("hybrid", "hybrid_rerank"):
                for q_text in clean_queries:
                    bm25_hits = doc.bm25.search(q_text, top_k=k_doc)
                    for p_idx, b_score in bm25_hits:
                        passage = doc.passages[p_idx]
                        key = f"{doc.doc_id}::{passage.passage_id}"
                        passage_lookup[key] = passage
                        if key not in lexical_best or b_score > lexical_best[key]:
                            lexical_best[key] = b_score

        semantic_ranked = sorted(semantic_best.items(), key=lambda x: x[1], reverse=True)
        if retrieval_mode == "faiss":
            results = [(passage_lookup[k], score) for k, score in semantic_ranked[:top_k]]
            return primary_doc, results

        lexical_ranked = sorted(lexical_best.items(), key=lambda x: x[1], reverse=True)
        fused = reciprocal_rank_fusion(
            [(semantic_ranked, 1.0), (lexical_ranked, 0.9)],
            rrf_k=60,
        )
        fused_ranked = sorted(fused.items(), key=lambda x: x[1], reverse=True)
        pool_size = min(len(passage_lookup), max(top_k * 2, 12))
        candidates = [(passage_lookup[k], score) for k, score in fused_ranked[:pool_size]]

        base_query = clean_queries[0]
        use_expanded_rerank = len(clean_queries) > 1 and is_referential_followup(base_query)
        rerank_query = max(clean_queries, key=len) if use_expanded_rerank else base_query

        if retrieval_mode == "hybrid_rerank":
            if self._cross_encoder is not None:
                try:
                    candidates = self._cross_encoder.rerank(rerank_query, candidates)
                except Exception:
                    candidates = lightweight_rerank(rerank_query, candidates)
            else:
                candidates = lightweight_rerank(rerank_query, candidates)

        # For summary/overview questions with roomy top_k, ensure substantive passages across all pages/sections appear first.
        if is_broad_summary_query(base_query) and len(targets) == 1 and len(primary_doc.passages) <= 18 and top_k > len(candidates):
            seen_ids = {p.passage_id for p, _ in candidates}
            for p in primary_doc.passages:
                if p.passage_id not in seen_ids:
                    candidates.append((p, 0.0 - passage_noise_penalty(p.text, base_query.lower())))

        if is_broad_summary_query(base_query) and len(candidates) > 1:
            q_lower = base_query.lower()
            candidates.sort(
                key=lambda item: (
                    passage_noise_penalty(item[0].text, q_lower) > 0.0,
                    -item[1],
                )
            )

        return primary_doc, candidates[:top_k]

    def count_scope_passages(
        self,
        *,
        expected_doc_id: Optional[str] = None,
        selected_doc_ids: Optional[list[str]] = None,
        workspace_id: str = "default",
    ) -> int:
        targets = self._resolve_target_docs(
            workspace_id=workspace_id,
            expected_doc_id=expected_doc_id,
            selected_doc_ids=selected_doc_ids,
        )
        return sum(len(doc.passages) for doc in targets)

    def find_evidence_retry_candidates(
        self,
        *,
        question: str,
        already_retrieved: list[tuple[Passage, float]],
        expected_doc_id: Optional[str] = None,
        selected_doc_ids: Optional[list[str]] = None,
        workspace_id: str = "default",
        limit: int = 4,
    ) -> list[tuple[Passage, float]]:
        """
        Inspect unretrieved passages in active scope for exact keyword/stem matches
        or direct neighbors of retrieved hits when an answer initially returned ungrounded.
        Returns [] for questions whose content terms do not appear anywhere in the notes.
        """
        targets = self._resolve_target_docs(
            workspace_id=workspace_id,
            expected_doc_id=expected_doc_id,
            selected_doc_ids=selected_doc_ids,
        )
        raw_q_tokens = tokenize_for_bm25((question or "").lower())
        q_terms = [t for t in raw_q_tokens if len(t) >= 3 and t not in _STOPWORDS and t not in _QUERY_FILLER_WORDS]
        if not q_terms:
            return []

        def _stem(tok: str) -> str:
            for suf in ("ing", "ied", "ed", "es", "s"):
                if tok.endswith(suf) and len(tok) - len(suf) >= 4:
                    return tok[: -len(suf)]
            return tok

        q_stems = {_stem(t) for t in q_terms}
        seen_keys = {f"{p.doc_id}::{p.passage_id}" for p, _ in already_retrieved}
        neighbor_keys: set[str] = set()
        for doc in targets:
            idx_by_pid = {p.passage_id: idx for idx, p in enumerate(doc.passages)}
            for p, _ in already_retrieved[:4]:
                if p.doc_id == doc.doc_id and p.passage_id in idx_by_pid:
                    idx = idx_by_pid[p.passage_id]
                    for adj in (idx - 1, idx + 1):
                        if 0 <= adj < len(doc.passages):
                            neighbor_keys.add(f"{doc.doc_id}::{doc.passages[adj].passage_id}")

        scored: list[tuple[Passage, float]] = []
        q_lower = (question or "").lower()
        for doc in targets:
            for passage in doc.passages:
                key = f"{doc.doc_id}::{passage.passage_id}"
                if key in seen_keys:
                    continue
                title_plus_text = f"{passage.section_title or ''} {passage.text}".lower()
                p_tokens = set(tokenize_for_bm25(title_plus_text))
                p_stems = {_stem(t) for t in p_tokens}
                exact_hits = len(set(q_terms) & p_tokens)
                stem_hits = len(q_stems & p_stems)
                if exact_hits == 0 and stem_hits == 0:
                    continue
                score = 0.25 * exact_hits + 0.18 * stem_hits
                if key in neighbor_keys:
                    score += 0.12
                score -= passage_noise_penalty(passage.text, q_lower)
                scored.append((passage, score))

        scored.sort(key=lambda item: item[1], reverse=True)
        return scored[:limit]
