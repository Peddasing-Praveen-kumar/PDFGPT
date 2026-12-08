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


_LOW_SIGNAL_ACCOUNT_RE = re.compile(
    r"(?:@gmail\.com|google\s+account|register\s+no|roll\s+no|reg\.?\s*no)",
    re.IGNORECASE,
)
_ARRAY_DUMP_RE = re.compile(r"\barray\s*\(\s*\[", re.IGNORECASE)
_FILENAME_IN_QUERY_RE = re.compile(r"\b[\w()\-]+\.(?:pdf|txt)\b", re.IGNORECASE)
_META_PREFIX_RE = re.compile(
    r"^(?:ask(?:\s+me)?\s+about|tell\s+me\s+about|explain\s+about)\s+",
    re.IGNORECASE,
)
_REFERENTIAL_PRONOUN_RE = re.compile(
    r"\b(?:it|its|they|them|their|those|these|there|above|former|previous|same)\b",
    re.IGNORECASE,
)
_SUMMARY_INTENT_RE = re.compile(
    r"\b(?:summarize|summary|key\s+points|key\s+takeaways|overview|outline|main\s+steps|all\s+steps)\b",
    re.IGNORECASE,
)
_QUERY_FILLER_WORDS = frozenset(
    {
        "ask",
        "tell",
        "explain",
        "summarize",
        "summary",
        "describe",
        "give",
        "list",
        "show",
        "about",
        "note",
        "notes",
        "handout",
        "pdf",
        "txt",
        "document",
    }
)


_TECHNICAL_BRIDGES: dict[str, tuple[str, ...]] = {
    "clean": ("drop", "dropna", "missing", "isna", "fillna"),
    "cleaning": ("drop", "dropna", "missing", "isna", "fillna"),
    "cleaned": ("drop", "dropna", "missing", "isna", "fillna"),
    "missing": ("isna", "isnull", "dropna", "null", "nan"),
    "remove": ("drop", "dropna", "shape", "count", "isna"),
    "removed": ("drop", "dropna", "shape", "count", "isna"),
    "remain": ("shape", "count", "dropna", "after"),
    "remaining": ("shape", "count", "dropna", "after"),
    "row": ("shape", "count", "len", "dropna"),
    "rows": ("shape", "count", "len", "dropna"),
    "shape": ("rows", "columns", "dropna", "dimension"),
    "visualize": ("plt", "scatter", "plot", "show", "chart"),
    "visualized": ("plt", "scatter", "plot", "show", "chart"),
    "graph": ("plt", "scatter", "plot", "chart"),
    "regression": ("linearregression", "coef", "intercept", "predict", "plot"),
    "subnet": ("cidr", "subnet", "mask", "network", "broadcast"),
    "subnetting": ("cidr", "subnet", "mask", "network", "host"),
    "routing": ("ospf", "rip", "bgp", "route", "gateway"),
    "packet": ("frame", "header", "tcp", "udp", "wireshark"),
}


def classify_question_intent(question: str) -> str:
    """Classify the expected answer form ('code'|'steps'|'comparison'|'summary'|'fact') without altering grounding rules."""
    q = (question or "").strip().lower()
    if not q:
        return "fact"
    if re.search(r"\b(?:compare|difference|differ|vs\.?|versus|between\b.*\band\b|changed)\b", q):
        return "comparison"
    if is_broad_summary_query(q) or re.search(r"\b(?:what is (?:this|the) (?:document|handout|manual|workshop) about)\b", q):
        return "summary"
    if re.search(r"\b(?:code|snippet|command|syntax|function|script|pandas|matplotlib|import|dropna|scatter|cli|config)\b", q):
        return "code"
    if re.search(r"\b(?:steps?|how do i|how to|procedure|workflow|sequence|walk through|perform|configure|run)\b", q):
        return "steps"
    return "fact"


def generate_document_starter_questions(
    passages: list[Passage],
    filename: str = "",
    *,
    max_questions: int = 3,
    asked_questions: Optional[list[str]] = None,
) -> list[str]:
    """Generate concise, strictly note-grounded, non-repetitive starter questions from headings and substantive sentences."""
    if not passages:
        return []

    asked_norm: set[str] = set()
    for q in asked_questions or []:
        norm = re.sub(r"\W+", " ", str(q).lower()).strip()
        if norm:
            asked_norm.add(norm)

    doc_label = (filename or passages[0].filename or "these notes").strip()
    suggestions: list[str] = []
    seen_norm: set[str] = set()

    def _is_similar_to_existing(norm: str) -> bool:
        if norm in seen_norm or norm in asked_norm:
            return True
        cand_words = set(norm.split()) - _STOPWORDS
        if not cand_words:
            return True
        for prev in asked_norm | seen_norm:
            prev_words = set(prev.split()) - _STOPWORDS
            if prev_words and cand_words == prev_words:
                return True
        return False

    def _add(cand: str, *, allow_even_if_asked: bool = False) -> None:
        clean = re.sub(r"\s+", " ", cand).strip()
        if not clean or len(clean) > 96:
            return
        norm = re.sub(r"\W+", " ", clean.lower()).strip()
        if not norm:
            return
        if allow_even_if_asked:
            if norm not in seen_norm:
                seen_norm.add(norm)
                suggestions.append(clean)
        elif not _is_similar_to_existing(norm):
            seen_norm.add(norm)
            suggestions.append(clean)

    # Prefer specific topics first, keeping overview summary if not already asked
    summary_prompt = f"Summarize the key concepts covered in {doc_label}"
    if re.sub(r"\W+", " ", summary_prompt.lower()).strip() not in asked_norm:
        _add(summary_prompt)

    # 1. Grounded section headings from clean passages
    for p in passages:
        if len(suggestions) >= max_questions:
            break
        if _LOW_SIGNAL_ACCOUNT_RE.search(p.text or "") or _ARRAY_DUMP_RE.search(p.text or ""):
            continue
        sec = (p.section_title or "").strip()
        if sec and len(sec) >= 5 and not _LOW_SIGNAL_ACCOUNT_RE.search(sec):
            clean_sec = re.sub(r"^#{1,6}\s+", "", sec).strip()
            if not any(tok in clean_sec.lower() for tok in ("gmail", "register", "roll")):
                _add(f"How are {clean_sec} explained in the notes?")

    # 2. Extract concrete concept phrases directly from substantive lines/sentences (avoids generic Paragraph 1/2 prompts!)
    for p in passages:
        if len(suggestions) >= max_questions:
            break
        if _LOW_SIGNAL_ACCOUNT_RE.search(p.text or "") or _ARRAY_DUMP_RE.search(p.text or ""):
            continue
        for raw_line in (p.text or "").splitlines():
            if len(suggestions) >= max_questions:
                break
            ln = re.sub(r"^(?:[-*•\d.)]+\s*)", "", raw_line).strip()
            if len(ln) < 14 or _LOW_SIGNAL_ACCOUNT_RE.search(ln):
                continue
            head = ln.split(":", 1)[0].strip() if ":" in ln and 4 <= len(ln.split(":", 1)[0]) <= 46 else ""
            if head and not head.lower().startswith(("http", "note", "example", "page", "section")):
                _add(f"Explain {head} and its key rules or role in {doc_label}.")
                continue
            snippet = ln.split(".", 1)[0].strip()
            words = snippet.split()
            if 3 <= len(words) <= 10:
                _add(f"What do the notes state about {snippet.rstrip('.')}?")

    # 3. Grounded technical patterns present in passages
    combined_sample = "\n".join(p.text for p in passages[:40] if not _ARRAY_DUMP_RE.search(p.text or ""))
    lower_sample = combined_sample.lower()
    if len(suggestions) < max_questions and any(k in lower_sample for k in ("dropna", "linearregression", "plt.scatter", "import pandas")):
        _add("What preprocessing or Python code steps are shown in the notes?")
    if len(suggestions) < max_questions and any(k in lower_sample for k in ("ospf", "vlan", "subnet", "cidr", "wireshark", "router")):
        _add("What networking protocols or commands are configured in this manual?")
    if len(suggestions) < max_questions and any(k in lower_sample for k in ("submit ", "results.csv", "summary.pdf", "deliverable")):
        _add("What files or outputs are required to be submitted?")

    # 4. Last resort if all distinct starters were already asked
    if len(suggestions) < max_questions:
        _add(f"Compare the core concepts introduced in {doc_label}.", allow_even_if_asked=True)
    for p in passages:
        if len(suggestions) >= max_questions:
            break
        if _LOW_SIGNAL_ACCOUNT_RE.search(p.text or "") or _ARRAY_DUMP_RE.search(p.text or ""):
            continue
        first_line = next((ln.strip() for ln in p.text.splitlines() if len(ln.strip()) >= 12), "")
        if first_line and not _LOW_SIGNAL_ACCOUNT_RE.search(first_line):
            _add(f"Give an applied example from {p.location_label}.", allow_even_if_asked=True)

    return suggestions[:max_questions]


def _simple_stem(tok: str) -> str:
    for suf in ("ing", "ied", "ed", "es", "s"):
        if tok.endswith(suf) and len(tok) - len(suf) >= 4:
            return tok[: -len(suf)]
    return tok


def _expand_query_tokens_for_match(tokens: list[str]) -> set[str]:
    expanded = set(tokens)
    for tok in tokens:
        expanded.add(_simple_stem(tok))
        for alias in _TECHNICAL_BRIDGES.get(tok, ()):
            expanded.add(alias)
    return expanded


def is_broad_summary_query(query: str) -> bool:
    return bool(_SUMMARY_INTENT_RE.search(query or ""))


def is_referential_followup(question: str) -> bool:
    """Return True only when the question actually relies on prior context or dangling pronouns."""
    q_clean = _FILENAME_IN_QUERY_RE.sub(" ", (question or "").strip())
    if _REFERENTIAL_PRONOUN_RE.search(q_clean):
        return True
    # Also catch bare demonstrative 'that' when followed by a verb/punctuation rather than a specific noun.
    if re.search(r"\bthat\s+(?:is|was|does|do|means|requires?|needs?|step|part|output|\?|$)", q_clean, re.I):
        return True
    content_tokens = [
        t for t in tokenize_for_bm25(q_clean) if t not in _STOPWORDS and t not in _QUERY_FILLER_WORDS
    ]
    return len(content_tokens) < 2 and len(q_clean.split()) <= 4


def passage_noise_penalty(passage_text: str, query_lower: str) -> float:
    """
    Gently demote raw float array dumps or student account header metadata when
    the query is not explicitly asking about arrays, predictions, or account info.
    """
    text = (passage_text or "").strip()
    if not text:
        return 0.0
    t_lower = text.lower()
    penalty = 0.0

    asks_about_arrays = any(
        w in query_lower for w in ("array", "predicted", "prediction", "y_pred", "y_test", "raw output", "values list")
    )
    if not asks_about_arrays and len(text) > 90:
        non_ws = re.sub(r"\s+", "", text)
        digit_ratio = (sum(ch.isdigit() for ch in non_ws) / len(non_ws)) if non_ws else 0.0
        if _ARRAY_DUMP_RE.search(t_lower) or (digit_ratio > 0.42 and text.count(",") >= 8):
            penalty += 0.24

    asks_about_account = any(w in query_lower for w in ("account", "email", "gmail", "roll", "register", "student"))
    if not asks_about_account and _LOW_SIGNAL_ACCOUNT_RE.search(t_lower):
        alpha_words = [w for w in tokenize_for_bm25(t_lower) if w.isalpha() and len(w) > 2]
        if len(alpha_words) <= 26:
            penalty += 0.22

    return penalty


def lightweight_rerank(
    query: str,
    candidates: list[tuple[Passage, float]],
) -> list[tuple[Passage, float]]:
    """
    Zero-RAM lexical & exact-identifier reranker that boosts passages matching
    exact query terms, code/file identifiers, structured numbers, and multi-word
    phrases without letting filename numbers or numeric dumps crowd out prose/code.
    """
    if len(candidates) <= 1:
        return candidates

    q_raw = (query or "").strip()
    q_lower = q_raw.lower()
    # Strip referenced .pdf/.txt filenames so 'WEEk-8(Linear-D4).pdf' doesn't inject a bogus '8' boost.
    q_for_identifiers = _FILENAME_IN_QUERY_RE.sub(" ", q_raw)

    q_tokens = [
        t
        for t in tokenize_for_bm25(q_for_identifiers.lower())
        if t not in _STOPWORDS and t not in _QUERY_FILLER_WORDS
    ]
    if not q_tokens:
        q_tokens = [t for t in tokenize_for_bm25(q_lower) if t not in _STOPWORDS]
    q_token_set = set(q_tokens)
    q_stem_set = {_simple_stem(t) for t in q_tokens}
    q_bridge_set = _expand_query_tokens_for_match(q_tokens) - q_token_set - q_stem_set

    # Extract high-signal identifiers: code/file dotted names, uppercase acronyms,
    # explicit section/step numbers, and 2+ digit numbers (never bare single digits).
    exact_identifiers: set[str] = set()
    for match in re.findall(
        r"[A-Za-z0-9_]+\.[A-Za-z0-9_]+|\b[A-Z]{2,6}\b|\b(?:step|lab|exercise|section|part|page|task)\s+\d+\b|\b\d{2,}\b",
        q_for_identifiers,
        flags=re.IGNORECASE,
    ):
        exact_identifiers.add(match)

    rescored: list[tuple[Passage, float]] = []
    for passage, base_score in candidates:
        title_plus_text = f"{passage.section_title or ''} {passage.text}"
        text_lower = title_plus_text.lower()
        p_tokens = set(tokenize_for_bm25(text_lower))
        p_stems = {_simple_stem(t) for t in p_tokens}
        exact_overlap = (len(q_token_set & p_tokens) / len(q_token_set)) if q_token_set else 0.0
        stem_overlap = (len(q_stem_set & p_stems) / len(q_stem_set)) if q_stem_set else 0.0
        bridge_hits = len(q_bridge_set & p_tokens)
        bridge_bonus = min(0.14, 0.04 * bridge_hits)
        overlap = max(exact_overlap, 0.85 * stem_overlap)

        identifier_bonus = 0.0
        for ident in exact_identifiers:
            if ident.lower() in text_lower:
                identifier_bonus += 0.14

        phrase_bonus = 0.0
        if len(q_tokens) >= 2:
            for i in range(len(q_tokens) - 1):
                bigram = f"{q_tokens[i]} {q_tokens[i + 1]}"
                if bigram in text_lower:
                    phrase_bonus += 0.08

        noise_penalty = passage_noise_penalty(passage.text, q_lower)
        combined = (
            float(base_score)
            + 0.22 * overlap
            + bridge_bonus
            + min(0.30, identifier_bonus)
            + min(0.16, phrase_bonus)
            - noise_penalty
        )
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
    Build retrieval queries preserving exact technical questions while expanding
    ONLY truly referential follow-ups without injecting unrelated filename noise.
    """
    clean_q = (question or "").strip()
    queries = [clean_q]
    if not clean_q:
        return queries

    stripped_meta = _META_PREFIX_RE.sub("", clean_q).strip()
    if stripped_meta and stripped_meta.lower() != clean_q.lower() and stripped_meta not in queries:
        queries.append(stripped_meta)

    if is_referential_followup(clean_q):
        prior_user_turns = [t.content.strip() for t in history if t.role == "user" and t.content.strip()]
        if prior_user_turns:
            cleaned_prev = _FILENAME_IN_QUERY_RE.sub(" ", prior_user_turns[-1])
            cleaned_prev = re.sub(r"\s+", " ", cleaned_prev).strip()
            if cleaned_prev:
                queries.append(f"{cleaned_prev}\n{clean_q}")
    return queries
