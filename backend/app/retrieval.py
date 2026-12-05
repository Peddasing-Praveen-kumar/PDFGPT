from __future__ import annotations

import math
import re
import threading
from collections import Counter
from typing import Optional

from .models import ChatTurn, Passage

_TOKEN_RE = re.compile(r"[A-Za-z0-9_.\-]+")
_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "do",
        "for",
        "from",
        "how",
        "i",
        "in",
        "is",
        "it",
        "of",
        "on",
        "or",
        "should",
        "that",
        "the",
        "this",
        "to",
        "we",
        "what",
        "when",
        "where",
        "which",
        "who",
        "why",
        "with",
        "you",
        "your",
    }
)


def tokenize_for_bm25(text: str) -> list[str]:
    """Tokenize preserving filenames/code identifiers (e.g. results.csv) alongside split subtokens."""
    raw_tokens = _TOKEN_RE.findall((text or "").lower())
    out: list[str] = []
    for tok in raw_tokens:
        clean = tok.strip(".-_")
        if not clean:
            continue
        out.append(clean)
        # Also add split parts of snake_case/dotted tokens for resilient lexical matching.
        if "." in clean or "_" in clean or "-" in clean:
            for part in re.split(r"[._\-]+", clean):
                if part and part not in _STOPWORDS:
                    out.append(part)
    return out


class BM25Index:
    """Pure-Python BM25Okapi lexical retriever with zero extra memory footprint."""

    def __init__(self, passages: list[Passage], k1: float = 1.5, b: float = 0.75) -> None:
        self.passages = passages
        self.k1 = k1
        self.b = b
        self._doc_freqs: list[Counter[str]] = []
        self._doc_lens: list[int] = []
        self._idf: dict[str, float] = {}
        self._avgdl: float = 0.0
        self._build()

    def _build(self) -> None:
        n_docs = len(self.passages)
        if n_docs == 0:
            return
        df: Counter[str] = Counter()
        total_len = 0
        for p in self.passages:
            tokens = tokenize_for_bm25(f"{p.section_title or ''} {p.text}")
            counts = Counter(tokens)
            self._doc_freqs.append(counts)
            doc_len = len(tokens)
            self._doc_lens.append(doc_len)
            total_len += doc_len
            for term in counts.keys():
                df[term] += 1

        self._avgdl = (total_len / n_docs) if n_docs > 0 else 1.0
        for term, freq in df.items():
            # BM25+ smoothed IDF
            self._idf[term] = math.log(1.0 + (n_docs - freq + 0.5) / (freq + 0.5))

    def search(self, query: str, top_k: int = 10) -> list[tuple[int, float]]:
        if not self.passages:
            return []
        q_tokens = tokenize_for_bm25(query)
        # Filter pure stopwords unless query consists solely of stopwords.
        content_tokens = [t for t in q_tokens if t not in _STOPWORDS] or q_tokens
        if not content_tokens:
            return []

        scores: list[tuple[int, float]] = []
        for idx, doc_counts in enumerate(self._doc_freqs):
            dl = self._doc_lens[idx]
            norm_dl = dl / (self._avgdl or 1.0)
            score = 0.0
            for term in content_tokens:
                tf = doc_counts.get(term, 0)
                if tf == 0:
                    continue
                idf = self._idf.get(term, 0.0)
                denom = tf + self.k1 * (1.0 - self.b + self.b * norm_dl)
                score += idf * ((tf * (self.k1 + 1.0)) / denom)
            if score > 0.0:
                scores.append((idx, score))

        scores.sort(key=lambda item: item[1], reverse=True)
        return scores[:top_k]


def reciprocal_rank_fusion(
    ranked_lists: list[tuple[list[tuple[str, float]], float]],
    *,
    rrf_k: int = 60,
) -> dict[str, float]:
    """
    Fuse multiple ranked (passage_key, score) lists via weighted Reciprocal Rank Fusion.
    `passage_key` is unique per document+passage, e.g. f"{doc_id}::{passage_id}".
    """
    fused: dict[str, float] = {}
    for items, weight in ranked_lists:
        for rank_idx, (key, _raw_score) in enumerate(items, start=1):
            fused[key] = fused.get(key, 0.0) + weight * (1.0 / (rrf_k + rank_idx))
    return fused


def lightweight_rerank(
    query: str,
    candidates: list[tuple[Passage, float]],
) -> list[tuple[Passage, float]]:
    """
    Zero-RAM lexical & exact-identifier reranker that boosts passages matching
    exact query terms, filenames, numbers, and multi-word phrases without discarding semantic rank.
    """
    if len(candidates) <= 1:
        return candidates

    q_lower = query.lower().strip()
    q_tokens = [t for t in tokenize_for_bm25(q_lower) if t not in _STOPWORDS]
    q_token_set = set(q_tokens)

    # Identify high-signal identifiers like filenames (results.csv), numbers (300, lab 2), or uppercase acronyms.
    exact_identifiers = set(re.findall(r"[A-Za-z0-9_]+\.[A-Za-z0-9]+|\b[A-Z]{2,6}\b|\b\d+\b", query))

    rescored: list[tuple[Passage, float]] = []
    for passage, base_score in candidates:
        text_lower = passage.text.lower()
        p_tokens = set(tokenize_for_bm25(text_lower))
        overlap = (len(q_token_set & p_tokens) / len(q_token_set)) if q_token_set else 0.0

        identifier_bonus = 0.0
        for ident in exact_identifiers:
            if ident.lower() in text_lower:
                identifier_bonus += 0.15

        phrase_bonus = 0.0
        if len(q_tokens) >= 2:
            for i in range(len(q_tokens) - 1):
                bigram = f"{q_tokens[i]} {q_tokens[i + 1]}"
                if bigram in text_lower:
                    phrase_bonus += 0.08

        combined = float(base_score) + 0.18 * overlap + min(0.30, identifier_bonus) + min(0.16, phrase_bonus)
        rescored.append((passage, combined))

    rescored.sort(key=lambda item: item[1], reverse=True)
    return rescored


class OptionalCrossEncoderReranker:
    """Lazy-loaded Cross-Encoder reranker (disabled by default to keep Render memory low)."""

    def __init__(self, model_name: str = "cross-encoder/ms-marco-MiniLM-L-6-v2") -> None:
        self.model_name = model_name
        self._model = None
        self._lock = threading.Lock()

    def _ensure_loaded(self):
        if self._model is None:
            with self._lock:
                if self._model is None:
                    from sentence_transformers import CrossEncoder

                    try:
                        self._model = CrossEncoder(self.model_name, local_files_only=True)
                    except Exception:
                        self._model = CrossEncoder(self.model_name)
        return self._model

    def rerank(self, query: str, candidates: list[tuple[Passage, float]]) -> list[tuple[Passage, float]]:
        if len(candidates) <= 1:
            return candidates
        model = self._ensure_loaded()
        pairs = [(query, p.text) for p, _ in candidates]
        scores = model.predict(pairs)
        reranked = [(candidates[i][0], float(scores[i])) for i in range(len(candidates))]
        reranked.sort(key=lambda item: item[1], reverse=True)
        return reranked


def build_retrieval_queries(question: str, history: list[ChatTurn]) -> list[str]:
    """
    Build retrieval queries preserving exact technical questions while expanding pronoun follow-ups.
    """
    clean_q = (question or "").strip()
    queries = [clean_q]
    if not clean_q:
        return queries

    prior_user_turns = [t.content.strip() for t in history if t.role == "user" and t.content.strip()]
    if prior_user_turns:
        queries.append(f"{prior_user_turns[-1]}\n{clean_q}")
    return queries
