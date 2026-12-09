from __future__ import annotations

import difflib
import hashlib
import json
import random
import re
import threading
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Callable, Optional, Sequence

import numpy as np

from .llm import GroqServiceError
from .models import Passage

# Module-calibrated cosine similarity thresholds (L2-normalized embeddings)
DEFAULT_SEMANTIC_THRESHOLDS: dict[str, float] = {
    "quiz": 0.78,
    "flashcards": 0.79,
    "mindmap": 0.82,
    "recovery": 0.79,
    "lesson": 0.79,
    "study_notes": 0.80,
    "tutor": 0.80,
    "exam_coach": 0.79,
    "podcast": 0.80,
    "chat_suggestions": 0.77,
}

COGNITIVE_ANGLES: tuple[str, ...] = (
    "definition",
    "mechanism",
    "comparison",
    "application",
    "scenario",
    "code_trace",
    "debugging",
    "misconception",
    "calculation",
)

_LEAD_INS = (
    "question",
    "q",
    "step",
    "card",
    "item",
    "what is the",
    "what are the",
    "what is",
    "what are",
    "define",
    "explain how",
    "explain why",
    "explain what",
    "explain",
    "describe how",
    "describe the",
    "describe",
    "state the",
    "state",
    "identify the",
    "identify",
    "how does",
    "how do",
    "why does",
    "why is",
    "why are",
    "which of the following describes",
    "which of the following is",
    "which of the following",
    "according to the notes",
    "based on the notes",
    "in the workshop notes",
    "in the provided notes",
)

_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "the",
        "and",
        "or",
        "of",
        "in",
        "on",
        "at",
        "to",
        "for",
        "with",
        "by",
        "from",
        "is",
        "are",
        "was",
        "were",
        "be",
        "been",
        "being",
        "do",
        "does",
        "did",
        "what",
        "which",
        "who",
        "how",
        "why",
        "when",
        "where",
        "that",
        "this",
        "these",
        "those",
        "can",
        "could",
        "would",
        "should",
        "notes",
        "handout",
        "workshop",
        "following",
        "mean",
        "means",
        "term",
    }
)

_NEGATION_WORDS = frozenset(
    {"not", "never", "no", "none", "neither", "nor", "without", "cannot", "cant", "except", "false", "incorrect", "invalid"}
)

_MATH_MARKER_RE = re.compile(
    r"(?:\b\d+(?:\.\d+)?%?\b|\b[1-9]nf\b|\b[a-z]\d+\b|[<>=!]+|(?<![a-zA-Z])[+\-*/](?![a-zA-Z])|\bO\([^)]+\))",
    re.IGNORECASE,
)


def normalize_canonical_stem(text: str) -> str:
    """
    Canonicalize text for exact & near-duplicate matching while PRESERVING
    numeric literals, mathematical/comparison operators, code identifiers, and negations.
    """
    raw = str(text or "").strip().lower()
    if not raw:
        return ""
    raw = re.sub(r"^(?:q(?:uestion)?\s*\d+\s*[:.)\-]?|step\s*\d+\s*[:.)\-]?|\d+[.)])\s+", "", raw)
    # Normalize operators cleanly with surrounding spaces so comparisons preserve identity
    raw = re.sub(r"\s+", " ", raw)
    raw = re.sub(r"[?!,;:\"'`()\[\]{}]+", " ", raw)
    raw = re.sub(r"\s+", " ", raw).strip()
    return raw


def extract_distinct_markers(text: str) -> dict[str, Any]:
    """Extract numeric values, normal forms, math symbols, and negation words."""
    low = str(text or "").lower()
    tokens = set(re.findall(r"[a-z0-9_']+", low))
    negations = frozenset(t for t in tokens if t in _NEGATION_WORDS)
    math_tokens = tuple(sorted(set(m.lower() for m in _MATH_MARKER_RE.findall(low))))
    return {"negations": negations, "math": math_tokens}


def extract_core_tokens(text: str) -> list[str]:
    """Strip common question wrappers ('What is', 'Define', 'Explain') to expose the core concept."""
    s = normalize_canonical_stem(text)
    changed = True
    while changed:
        changed = False
        for lead in _LEAD_INS:
            prefix = f"{lead} "
            if s.startswith(prefix):
                s = s[len(prefix) :].strip()
                changed = True
                break
    words = re.findall(r"[a-z0-9_+\-*/=<>%]+", s)
    return [w for w in words if w and w not in _STOPWORDS]


def classify_cognitive_angle(text: str, item_type: str = "") -> str:
    """Classify the cognitive/learning objective angle of an educational item."""
    low = str(text or "").lower()
    t = str(item_type or "").lower()
    if t in ("code", "code_trace") or any(k in low for k in ("output", "snippet", "function", "code", "dropna(", "select ", "sql", "syntax")):
        return "code_trace"
    if any(k in low for k in ("bug", "debug", "error", "fails", "fix", "wrong", "trap", "pitfall", "misconception", "mistake")):
        return "debugging" if any(k in low for k in ("bug", "debug", "fix", "error")) else "misconception"
    if any(k in low for k in ("calculate", "compute", "how many", "complexity", "rate", "formula", "subnet", "cidr", "probability")):
        return "calculation"
    if any(k in low for k in ("compare", "difference", "contrast", "versus", "vs", "distinguish", "unlike")):
        return "comparison"
    if t == "scenario" or any(k in low for k in ("scenario", "suppose", "assume", "case", "if a process", "if a server", "happens when", "what occurs")):
        return "scenario"
    if any(k in low for k in ("apply", "use ", "implement", "design", "choose", "prevent", "resolve", "mitigate")):
        return "application"
    if any(k in low for k in ("how does", "how do", "why ", "mechanism", "workflow", "sequence", "step")):
        return "mechanism"
    return "definition"


@dataclass
class DuplicateCheckResult:
    is_duplicate: bool
    level: int = 0
    reason: str = ""
    matched_text: str = ""
    similarity_score: float = 0.0


@dataclass
class FreshGenerationResult:
    items: list[Any]
    requested_count: int
    generated_count: int
    rounds_used: int
    duplicates_rejected: int = 0
    partial_warning: Optional[str] = None
    angles_used: list[str] = field(default_factory=list)


class _EmbeddingLRUCache:
    """Thread-safe bounded cache mapping (model_id, canonical_text) -> normalized 1D np.ndarray."""

    def __init__(self, max_entries: int = 4096) -> None:
        self._lock = threading.Lock()
        self._cache: OrderedDict[tuple[str, str], np.ndarray] = OrderedDict()
        self._max = max_entries

    def get_many(self, model_key: str, texts: Sequence[str]) -> tuple[dict[int, np.ndarray], list[tuple[int, str]]]:
        hits: dict[int, np.ndarray] = {}
        misses: list[tuple[int, str]] = []
        with self._lock:
            for idx, txt in enumerate(texts):
                key = (model_key, txt)
                vec = self._cache.get(key)
                if vec is not None:
                    self._cache.move_to_end(key)
                    hits[idx] = vec
                else:
                    misses.append((idx, txt))
        return hits, misses

    def put_many(self, model_key: str, items: Sequence[tuple[str, np.ndarray]]) -> None:
        with self._lock:
            for txt, vec in items:
                key = (model_key, txt)
                self._cache[key] = vec
                self._cache.move_to_end(key)
            while len(self._cache) > self._max:
                self._cache.popitem(last=False)


class FreshGenerationService:
    """
    Centralized non-repetitive learning generation & 5-level deduplication engine.
    Safely wraps Groq generation calls using existing HuggingFace embeddings and SQLite
    study history without altering DB schema or core retrieval algorithms.
    """

    def __init__(
        self,
        *,
        embedder: Any = None,
        thresholds: Optional[dict[str, float]] = None,
    ) -> None:
        self.embedder = embedder
        self.thresholds = dict(DEFAULT_SEMANTIC_THRESHOLDS)
        if thresholds:
            self.thresholds.update(thresholds)
        self._emb_cache = _EmbeddingLRUCache(max_entries=4096)
        self._locks_guard = threading.Lock()
        self._ws_locks: dict[tuple[str, str], threading.Lock] = {}
        self._inflight: dict[tuple[str, str], list[str]] = {}

    def workspace_lock(self, workspace_id: str, module: str) -> threading.Lock:
        key = (workspace_id or "default", module)
        with self._locks_guard:
            lock = self._ws_locks.get(key)
            if lock is None:
                # Bound idle workspace lock retention so high-user bursts never leak memory.
                if len(self._ws_locks) >= 512:
                    idle_keys = [
                        k for k, lk in self._ws_locks.items()
                        if not lk.locked() and k not in self._inflight
                    ]
                    for old_k in idle_keys[: len(idle_keys) - 255]:
                        self._ws_locks.pop(old_k, None)
                lock = threading.Lock()
                self._ws_locks[key] = lock
            return lock

    def _encode_cached(self, texts: Sequence[str], embedder: Any = None) -> Optional[np.ndarray]:
        active_embedder = embedder or self.embedder
        if active_embedder is None or not texts:
            return None
        model_key = str(getattr(active_embedder, "model_name", "default_embedder"))
        clean_texts = [normalize_canonical_stem(t) or str(t) for t in texts]
        hits, misses = self._emb_cache.get_many(model_key, clean_texts)

        if misses:
            miss_inputs = [txt for _, txt in misses]
            try:
                vecs = active_embedder.encode(miss_inputs)
                arr = np.asarray(vecs, dtype=np.float32)
                if arr.ndim == 1:
                    arr = arr.reshape(1, -1)
                new_entries: list[tuple[str, np.ndarray]] = []
                for pos, (orig_idx, txt) in enumerate(misses):
                    v = arr[pos]
                    norm = float(np.linalg.norm(v))
                    if norm > 0:
                        v = v / norm
                    hits[orig_idx] = v
                    new_entries.append((txt, v))
                self._emb_cache.put_many(model_key, new_entries)
            except Exception:
                return None

        ordered = [hits[i] for i in range(len(clean_texts)) if i in hits]
        if len(ordered) != len(clean_texts):
            return None
        return np.vstack(ordered)

    def check_duplicate(
        self,
        candidate_text: str,
        history_entries: Sequence[dict[str, Any]],
        *,
        module: str = "quiz",
        candidate_type: str = "",
        embedder: Any = None,
        history_vectors: Optional[np.ndarray] = None,
    ) -> DuplicateCheckResult:
        """
        Execute Levels 1-4 duplicate inspection for a single candidate against prior items.
        """
        cand_norm = normalize_canonical_stem(candidate_text)
        if not cand_norm:
            return DuplicateCheckResult(True, level=1, reason="empty_candidate")

        cand_markers = extract_distinct_markers(candidate_text)
        cand_core = extract_core_tokens(candidate_text)
        cand_core_set = set(cand_core)
        cand_angle = classify_cognitive_angle(candidate_text, candidate_type)
        base_thresh = self.thresholds.get(module, 0.82)

        # Level 1 & Level 2 checks across all history strings
        for entry in history_entries:
            h_text = str(entry.get("text") or "")
            h_norm = entry.get("norm") or normalize_canonical_stem(h_text)
            if not h_norm:
                continue

            # Level 1: exact normalized equality (numbers & negations preserved)
            if cand_norm == h_norm:
                return DuplicateCheckResult(
                    True, level=1, reason="exact_normalized", matched_text=h_text, similarity_score=1.0
                )

            h_markers = entry.get("markers") or extract_distinct_markers(h_text)
            markers_conflict = (
                cand_markers["negations"] != h_markers["negations"]
                or cand_markers["math"] != h_markers["math"]
            )
            if markers_conflict and (cand_markers["math"] or h_markers["math"] or cand_markers["negations"] != h_markers["negations"]):
                # Numeric values, normal forms, or negations differ meaningfully
                continue

            h_core = entry.get("core") if entry.get("core") is not None else extract_core_tokens(h_text)
            h_core_set = set(h_core)
            h_angle = entry.get("angle") or classify_cognitive_angle(h_text, str(entry.get("item_type") or ""))

            # Level 2a: exact stripped core match (catches "What is deadlock?" == "Define deadlock")
            if cand_core_set and cand_core_set == h_core_set:
                if cand_angle == h_angle or (cand_angle in ("definition", "mechanism") and h_angle in ("definition", "mechanism")) or len(cand_core_set) <= 3:
                    return DuplicateCheckResult(
                        True, level=2, reason="paraphrase_core_match", matched_text=h_text, similarity_score=0.95
                    )

            # Level 2b: high token overlap / SequenceMatcher ratio
            if cand_core_set and h_core_set:
                inter = cand_core_set & h_core_set
                min_len = min(len(cand_core_set), len(h_core_set))
                max_len = max(len(cand_core_set), len(h_core_set))
                overlap_min = len(inter) / max(1, min_len)
                jaccard = len(inter) / max(1, len(cand_core_set | h_core_set))
                if (len(inter) >= 2 and overlap_min >= 0.78 and (max_len - min_len) <= 3 and jaccard >= 0.60) or jaccard >= 0.74:
                    return DuplicateCheckResult(
                        True, level=2, reason="lexical_overlap", matched_text=h_text, similarity_score=round(jaccard, 3)
                    )

            seq_ratio = difflib.SequenceMatcher(None, cand_norm, h_norm).ratio()
            if seq_ratio >= 0.82:
                return DuplicateCheckResult(
                    True, level=2, reason="sequence_similarity", matched_text=h_text, similarity_score=round(seq_ratio, 3)
                )

        # Level 3: Semantic cosine similarity via SentenceTransformerEmbedder
        if history_entries:
            h_vecs = history_vectors
            if h_vecs is None:
                h_vecs = self._encode_cached([str(e.get("text") or "") for e in history_entries], embedder=embedder)
            c_vec = self._encode_cached([candidate_text], embedder=embedder)
            if h_vecs is not None and c_vec is not None and h_vecs.shape[0] > 0:
                sims = (c_vec @ h_vecs.T)[0]
                for idx in np.argsort(-sims):
                    sim = float(sims[int(idx)])
                    if sim < base_thresh:
                        break
                    h_entry = history_entries[int(idx)]
                    h_text = str(h_entry.get("text") or "")
                    h_markers = h_entry.get("markers") or extract_distinct_markers(h_text)
                    markers_conflict = (
                        cand_markers["negations"] != h_markers["negations"]
                        or (cand_markers["math"] != h_markers["math"] and bool(cand_markers["math"] or h_markers["math"]))
                    )
                    if markers_conflict:
                        continue
                    return DuplicateCheckResult(
                        True,
                        level=3,
                        reason="semantic_similarity",
                        matched_text=h_text,
                        similarity_score=round(sim, 3),
                    )

        return DuplicateCheckResult(False, similarity_score=0.0)

    def _prepare_history_entries(self, raw_texts: Sequence[str], item_types: Optional[Sequence[str]] = None) -> list[dict[str, Any]]:
        entries: list[dict[str, Any]] = []
        for idx, txt in enumerate(raw_texts):
            clean = str(txt or "").strip()
            if not clean:
                continue
            itype = item_types[idx] if item_types and idx < len(item_types) else ""
            entries.append(
                {
                    "text": clean,
                    "norm": normalize_canonical_stem(clean),
                    "core": extract_core_tokens(clean),
                    "markers": extract_distinct_markers(clean),
                    "angle": classify_cognitive_angle(clean, itype),
                    "item_type": itype,
                }
            )
        return entries

    def filter_unique_candidates(
        self,
        candidates: Sequence[Any],
        *,
        text_fn: Callable[[Any], str],
        type_fn: Optional[Callable[[Any], str]] = None,
        history_texts: Sequence[str],
        module: str = "quiz",
        embedder: Any = None,
    ) -> tuple[list[Any], list[dict[str, Any]]]:
        """
        Level 5 batch-vs-history and intra-batch validation.
        Returns (accepted_items, rejected_diagnostics).
        """
        combined_entries = self._prepare_history_entries(history_texts)
        h_vecs = self._encode_cached([e["text"] for e in combined_entries], embedder=embedder) if combined_entries else None

        accepted: list[Any] = []
        rejected: list[dict[str, Any]] = []

        for item in candidates:
            cand_text = text_fn(item)
            cand_type = type_fn(item) if type_fn else ""
            res = self.check_duplicate(
                cand_text,
                combined_entries,
                module=module,
                candidate_type=cand_type,
                embedder=embedder,
                history_vectors=h_vecs,
            )
            if res.is_duplicate:
                rejected.append(
                    {
                        "text": cand_text,
                        "level": res.level,
                        "reason": res.reason,
                        "matched": res.matched_text,
                        "score": res.similarity_score,
                    }
                )
                continue

            accepted.append(item)
            new_entry = self._prepare_history_entries([cand_text], [cand_type])[0]
            combined_entries.append(new_entry)
            new_vec = self._encode_cached([cand_text], embedder=embedder)
            if new_vec is not None:
                h_vecs = new_vec if h_vecs is None else np.vstack([h_vecs, new_vec])

        return accepted, rejected

    def select_diverse_passages(
        self,
        retrieved: list[tuple[Passage, float]],
        *,
        used_passage_counts: Optional[dict[str, int]] = None,
        seed_text: str = "",
        keep_count: int = 8,
    ) -> list[tuple[Passage, float]]:
        """
        Re-rank retrieved passages softly toward under-explored chunks while preserving
        document/topic relevance so successive runs probe fresh sections of notes.
        """
        if not retrieved:
            return []
        counts = used_passage_counts or {}
        scored: list[tuple[float, int, Passage, float]] = []
        rng = random.Random(hashlib.sha256(seed_text.encode("utf-8")).hexdigest()[:16]) if seed_text else None
        for idx, (p, rel_score) in enumerate(retrieved):
            freq = counts.get(p.passage_id, 0) + counts.get(f"{p.doc_id}:{p.passage_id}", 0)
            jitter = (rng.uniform(-0.04, 0.04) if rng else 0.0)
            # Prioritize high relevance while penalizing heavily re-used passages
            fresh_priority = float(rel_score) - (freq * 0.28) + jitter
            scored.append((fresh_priority, -idx, p, rel_score))
        scored.sort(key=lambda t: (t[0], t[1]), reverse=True)
        return [(p, orig_score) for _, _, p, orig_score in scored[: max(1, min(keep_count, len(scored)))]]

    def suggest_next_angles(self, history_entries: Sequence[dict[str, Any]], count: int = 4) -> list[str]:
        """Return least-recently/least-frequently used cognitive angles for objective rotation."""
        counts: dict[str, int] = {a: 0 for a in COGNITIVE_ANGLES}
        for e in history_entries:
            ang = e.get("angle") or classify_cognitive_angle(str(e.get("text") or ""))
            if ang in counts:
                counts[ang] += 1
        ranked = sorted(COGNITIVE_ANGLES, key=lambda a: (counts.get(a, 0), COGNITIVE_ANGLES.index(a)))
        return ranked[: max(1, min(count, len(ranked)))]

    def build_fresh_directive(
        self,
        *,
        module: str,
        excluded_stems: Sequence[str],
        recommended_angles: Sequence[str],
        underused_sections: Sequence[str] = (),
        round_idx: int = 0,
    ) -> str:
        """Build a compact, structured anti-repetition & cognitive-diversity directive for Groq."""
        bounded_excludes = [s.strip()[:140] for s in excluded_stems if str(s).strip()][:28]
        parts = [
            f"FRESH GENERATION DIRECTIVE (Module: {module}, Round: {round_idx + 1}):",
            "- Do NOT repeat, rephrase, or produce slight wording variations of any previously generated items listed below.",
            "- Strictly remain 100% grounded in the provided <untrusted_workshop_notes> passages with valid citations.",
        ]
        if recommended_angles:
            parts.append(f"- Emphasize varied cognitive angles: {', '.join(recommended_angles)}.")
        if underused_sections:
            parts.append(f"- Prioritize under-covered sections/passages: {', '.join(list(underused_sections)[:6])}.")
        if bounded_excludes:
            ex_lines = "\n".join(f"  * {stem}" for stem in bounded_excludes)
            parts.append(f"- EXCLUDED PREVIOUS CONCEPTS / QUESTIONS (DO NOT REPEAT OR PARAPHRASE):\n{ex_lines}")
        parts.append("- Vary opening phrasing across items so items explore distinct aspects, edge cases, comparisons, and scenarios.")
        return "\n".join(parts)

    def load_workspace_history(
        self,
        db: Any,
        workspace_id: str,
        module: str,
        *,
        doc_ids: Optional[Sequence[str]] = None,
        limit: int = 160,
    ) -> tuple[list[str], dict[str, int]]:
        """
        Load workspace-isolated historical item stems & passage usage counts from existing SQLite tables.
        """
        stems: list[str] = []
        passage_counts: dict[str, int] = {}
        doc_set = set(doc_ids or [])

        if db is None:
            return stems, passage_counts

        # 1. Existing quiz_store history
        if module == "quiz" and hasattr(db, "list_quizzes"):
            try:
                quizzes = db.list_quizzes(workspace_id, limit=40)
                for qz in quizzes:
                    qz_docs = set(qz.get("doc_ids") or [])
                    if doc_set and qz_docs and not (doc_set & qz_docs):
                        continue
                    for item in qz.get("questions") or []:
                        p_txt = str(item.get("prompt") or "").strip()
                        if p_txt:
                            stems.append(p_txt)
                        for pid in item.get("cited_passage_ids") or []:
                            passage_counts[str(pid)] = passage_counts.get(str(pid), 0) + 1
            except Exception:
                pass

        # 2. Existing flashcards table (always respect existing deck per workspace)
        if module == "flashcards" and hasattr(db, "list_flashcards"):
            try:
                cards = db.list_flashcards(workspace_id)
                for c in cards[:limit]:
                    if doc_set and getattr(c, "doc_id", None) and c.doc_id not in doc_set:
                        continue
                    front = str(getattr(c, "front", "") or "").strip()
                    if front:
                        stems.append(front)
                    for cit in getattr(c, "citations", None) or []:
                        pid = getattr(cit, "passage_id", None)
                        if pid:
                            passage_counts[str(pid)] = passage_counts.get(str(pid), 0) + 1
            except Exception:
                pass

        # 3. Existing recovery_sessions table
        if module == "recovery" and hasattr(db, "list_recovery_sessions"):
            try:
                sessions = db.list_recovery_sessions(workspace_id)
                for s in sessions[:25]:
                    s_docs = set(s.get("doc_ids") or [])
                    if doc_set and s_docs and not (doc_set & s_docs):
                        continue
                    for step in s.get("steps") or []:
                        title = str(step.get("title") or "").strip()
                        chk = str(step.get("checkpoint_question") or "").strip()
                        if title:
                            stems.append(title)
                        if chk:
                            stems.append(chk)
            except Exception:
                pass

        # 4. Normalized metadata recorded in existing study_events table (no schema change!)
        if hasattr(db, "list_study_events"):
            try:
                events = db.list_study_events(workspace_id, limit=160)
                target_evt = f"fresh_gen_{module}"
                for ev in events:
                    if ev.get("event_type") != target_evt:
                        continue
                    meta = ev.get("metadata") or {}
                    ev_docs = set(meta.get("doc_ids") or [])
                    if doc_set and ev_docs and not (doc_set & ev_docs):
                        continue
                    for s in meta.get("stems") or []:
                        clean = str(s).strip()
                        if clean:
                            stems.append(clean)
                    for pid in meta.get("passage_ids") or []:
                        passage_counts[str(pid)] = passage_counts.get(str(pid), 0) + 1
            except Exception:
                pass

        # 5. Include in-flight reserved stems for concurrency safety
        with self._locks_guard:
            inflight = list(self._inflight.get((workspace_id or "default", module), []))
            stems.extend(inflight)

        # Deduplicate preserving recency order
        dedup_stems: list[str] = []
        seen: set[str] = set()
        for s in stems:
            n = normalize_canonical_stem(s)
            if n and n not in seen:
                seen.add(n)
                dedup_stems.append(s)
            if len(dedup_stems) >= limit:
                break
        return dedup_stems, passage_counts

    def record_history_event(
        self,
        db: Any,
        workspace_id: str,
        module: str,
        *,
        topic: str,
        doc_ids: Sequence[str],
        stems: Sequence[str],
        passage_ids: Sequence[str] = (),
    ) -> None:
        if db is None or not hasattr(db, "record_event"):
            return
        clean_stems = [str(s).strip()[:160] for s in stems if str(s).strip()][:50]
        if not clean_stems:
            return
        try:
            db.record_event(
                event_id=f"evt_{uuid.uuid4().hex[:10]}",
                workspace_id=workspace_id,
                event_type=f"fresh_gen_{module}",
                topic=(topic or module)[:120],
                score=float(len(clean_stems)),
                metadata={
                    "doc_ids": list(doc_ids),
                    "stems": clean_stems,
                    "passage_ids": list(dict.fromkeys(str(p) for p in passage_ids if p))[:40],
                },
            )
        except Exception:
            pass

    def run_bounded_generation(
        self,
        *,
        workspace_id: str,
        module: str,
        topic: str,
        doc_ids: Sequence[str],
        requested_count: int,
        retrieved: list[tuple[Passage, float]],
        generate_batch_fn: Callable[[int, str, list[tuple[Passage, float]], int, float], Sequence[Any]],
        text_fn: Callable[[Any], str],
        type_fn: Optional[Callable[[Any], str]] = None,
        passage_ids_fn: Optional[Callable[[Any], Sequence[str]]] = None,
        db: Any = None,
        embedder: Any = None,
        max_rounds: int = 3,
        cancel_event: Optional[threading.Event] = None,
        record_event: bool = True,
    ) -> FreshGenerationResult:
        """
        Orchestrate non-repetitive generation with up to `max_rounds` bounded repair loops.
        Never retries indefinitely and propagates Groq 429 / auth errors cleanly.
        """
        lock = self.workspace_lock(workspace_id, module)
        with lock:
            history_stems, passage_counts = self.load_workspace_history(
                db, workspace_id, module, doc_ids=doc_ids
            )
            history_entries = self._prepare_history_entries(history_stems)
            h_vecs = self._encode_cached([e["text"] for e in history_entries], embedder=embedder) if history_entries else None

            accepted: list[Any] = []
            accepted_stems: list[str] = []
            rejected_total = 0
            rounds_used = 0
            temperatures = (0.28, 0.45, 0.62)

            inflight_key = (workspace_id or "default", module)
            try:
                for round_idx in range(max(1, max_rounds)):
                    if cancel_event is not None and cancel_event.is_set():
                        break
                    remaining = requested_count - len(accepted)
                    if remaining <= 0:
                        break
                    rounds_used = round_idx + 1

                    # Prioritize under-explored passages on each round
                    diverse_hits = self.select_diverse_passages(
                        retrieved,
                        used_passage_counts=passage_counts,
                        seed_text=f"{workspace_id}:{module}:{topic}:{len(history_stems)}:{round_idx}",
                        keep_count=max(6, min(14, len(retrieved))),
                    )
                    underused_secs = [
                        f"{p.location_label}{(' - ' + p.section_title) if p.section_title else ''}"
                        for p, _ in diverse_hits[:6]
                    ]
                    rec_angles = self.suggest_next_angles(history_entries, count=min(4, max(2, remaining)))
                    excluded = list(history_stems) + accepted_stems
                    directive = self.build_fresh_directive(
                        module=module,
                        excluded_stems=excluded,
                        recommended_angles=rec_angles,
                        underused_sections=underused_secs,
                        round_idx=round_idx,
                    )
                    temp = temperatures[min(round_idx, len(temperatures) - 1)]
                    # Request modest buffer on repair rounds so dedup still fills remaining slots cleanly
                    ask_count = remaining if round_idx == 0 else min(max(remaining + 2, remaining), remaining * 2)

                    try:
                        raw_items = list(generate_batch_fn(ask_count, directive, diverse_hits, round_idx, temp) or [])
                    except GroqServiceError as exc:
                        if exc.status_code in (401, 403, 429) or exc.error_type == "groq_missing_key":
                            raise
                        if accepted:
                            break
                        raise

                    if not raw_items:
                        break

                    # Filter sequentially against accumulated history_entries & current accepted batch
                    round_added = 0
                    for item in raw_items:
                        if len(accepted) >= requested_count:
                            break
                        cand_text = text_fn(item)
                        cand_type = type_fn(item) if type_fn else ""
                        chk = self.check_duplicate(
                            cand_text,
                            history_entries,
                            module=module,
                            candidate_type=cand_type,
                            embedder=embedder,
                            history_vectors=h_vecs,
                        )
                        if chk.is_duplicate:
                            rejected_total += 1
                            continue

                        accepted.append(item)
                        accepted_stems.append(cand_text)
                        round_added += 1

                        new_entry = self._prepare_history_entries([cand_text], [cand_type])[0]
                        history_entries.append(new_entry)
                        new_vec = self._encode_cached([cand_text], embedder=embedder)
                        if new_vec is not None:
                            h_vecs = new_vec if h_vecs is None else np.vstack([h_vecs, new_vec])
                        if passage_ids_fn:
                            for pid in passage_ids_fn(item):
                                passage_counts[str(pid)] = passage_counts.get(str(pid), 0) + 1
                        with self._locks_guard:
                            self._inflight.setdefault(inflight_key, []).append(cand_text)

                    if len(accepted) >= requested_count:
                        break
                    # Stop early if a repair round could yield zero distinct items from the source
                    if round_added == 0 and round_idx >= 1:
                        break

                if record_event and accepted_stems:
                    used_pids: list[str] = []
                    if passage_ids_fn:
                        for it in accepted:
                            used_pids.extend(passage_ids_fn(it))
                    self.record_history_event(
                        db,
                        workspace_id,
                        module,
                        topic=topic,
                        doc_ids=doc_ids,
                        stems=accepted_stems,
                        passage_ids=used_pids,
                    )

                partial_warn = None
                if len(accepted) < requested_count:
                    partial_warn = (
                        f"Generated {len(accepted)} unique non-repetitive items out of {requested_count} requested. "
                        "Your uploaded notes do not contain enough distinct unexplored facts to generate more without repetition."
                    )

                return FreshGenerationResult(
                    items=accepted[:requested_count],
                    requested_count=requested_count,
                    generated_count=len(accepted),
                    rounds_used=rounds_used,
                    duplicates_rejected=rejected_total,
                    partial_warning=partial_warn,
                    angles_used=[e.get("angle", "") for e in history_entries[-len(accepted) :] if accepted],
                )
            finally:
                with self._locks_guard:
                    self._inflight.pop(inflight_key, None)
