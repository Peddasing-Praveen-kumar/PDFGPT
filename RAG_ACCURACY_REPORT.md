# RAG Accuracy & Retrieval Diagnostic Report — Workshop AI 5.2 (`fix/workshop-ai-v5.2`)

## 1. Confirmed Failure Trace (`WEEk-8(Linear-D4).pdf`, Workspace `ws_zldo5vp9`)
Reproduced against the real stored 11-passage PDF record (`doc_id='d2c28bac906e'`) and exact video conversation history:
- **Turn 1:** `"Summarize key points in WEEk-8(Linear-D4).pdf"`
- **Turn 2:** `"Ask about how to handle missing horsepower values."`

### Stage-by-Stage Retrieval Trace (`top_k=6`, BEFORE vs AFTER)
| Stage | BEFORE v5.2 (`P6` rank = **`#9` -> DROPPED!**) | AFTER v5.2 (`P6` rank = **`#1` -> INCLUDED!**) |
|---|---|---|
| Dense FAISS (`all-MiniLM-L6-v2`) | `P6` rank `#4` (`0.4028`) | `P6` rank `#4` (`0.3783`) |
| Lexical BM25 | `P6` rank **`#1`** (`4.9043`) | `P6` rank **`#1`** (`4.9043`) |
| RRF Fusion | `P6` rank **`#2`** (`0.03038`) | `P6` rank **`#2`** (`0.03038`) |
| Reranker Query Used | `"Summarize key points in WEEk-8(Linear-D4).pdf\nAsk about how to handle missing horsepower values."` | `"Ask about how to handle missing horsepower values."` |
| Reranked Final `top_k=6` | `['P2', 'P4', 'P1', 'P3', 'P10', 'P8']` (False Abstention!) | **`['P6', 'P1', 'P3', 'P11', 'P2', 'P4']`** (`P6` at **#1**, `0.4754`!) |

---

## 2. Exact Root Causes Fixed
1. **Unconditional Context Contamination (`backend/app/retrieval.py` -> `build_retrieval_queries`, `backend/app/vector_store.py` -> `search`):**
   - Previously, `build_retrieval_queries` unconditionally prepended the prior turn `"Summarize key points in WEEk-8(Linear-D4).pdf"` onto self-contained questions, and `ActiveNoteStore.search` always passed the longest expanded string to `lightweight_rerank`.
   - Added `is_referential_followup()` so history expansion runs only on genuinely referential follow-ups (`it`, `that`, `those`, short fragments) and strips noisy filenames (`.pdf`/`.txt`) cleanly. Self-contained questions rerank strictly on `clean_queries[0]`, plus strip conversational meta-prefixes (`"Ask about ..."`) in secondary retrieval variants.
2. **Single-Digit Identifier & Float-Array Inflation (`backend/app/retrieval.py` -> `lightweight_rerank`):**
   - Previously, `r"\b\d+\b"` matched bare `"8"` inside `WEEk-8(Linear-D4).pdf`, awarding `identifier_bonus += 0.15` to table dumps and prediction float arrays (`P2`, `P4`, `P8`), diluting keyword overlap and ejecting `P6` (`Step 3:Drop Missing values / df = df.dropna(subset=['horsepower']) / df.shape (392, 9)`) out of `top_k=6`.
   - Restricted numeric identifier boosts to explicit unit/step expressions (`Step 3`, `Exercise 8`, `Lab 2`) and multi-digit numbers (`\b\d{2,}\b`) after stripping referenced `.pdf`/`.txt` filenames. Added `passage_noise_penalty` to demote dense raw numeric prediction arrays (`array([...])`) and short account header metadata when queries are not asking about raw arrays or account info.
3. **Tabular/Code Concept Bridging (`backend/app/retrieval.py` -> `_expand_query_tokens_for_match`):**
   - Real MiniLM testing revealed `"How many rows remain after cleaning?"` and `"How many rows were removed?"` only matched `rows` lexically in `P10` (`79 rows × 1 columns`) while dropping `P6` (`df.shape`, `df.dropna`, `(392, 9)`) to rank #7. Adding lightweight morphological stemming + technical concept bridges (`row/rows <-> shape/count/dropna`, `clean/cleaning/removed <-> drop/dropna/isna/missing`, `visualize <-> plt/scatter/plot`) promoted `P6` (`0.155` / `0.135`), `P3`, and `P4` directly into `top_k=6`.
4. **PDF Parsing & Indentation Integrity ([parser.py](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/parser.py)):**
   - Extended `_SECTION_HEADER_RE` to recognize `Exercise`, `Lab`, `Week`, `Task`; added `_detect_step_subtitle` for `Step N` metadata; stripped PDF private-use glyphs (`[\ue000-\uf8ff]`) while preserving Telugu/Devanagari Unicode; scanned multi-line chunk headers in `_detect_section`; and replaced line-by-line `.strip()` with `.rstrip()` in `_split_long_lines_preserving_indent` to preserve Python indentation across PDF blocks.
5. **Adaptive Summary Coverage & Single Bounded Evidence Retry ([vector_store.py](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/vector_store.py), [main.py](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/main.py)):**
   - Broad summary queries on compact documents (`<= 18` passages) receive adaptive `effective_top_k` (`max(top_k, min(12, scope_passages))`) ordered so substantive workflow steps precede float arrays/footers.
   - Added `_maybe_retry_ungrounded` in `/api/chat` and `/api/chat/stream`: if `verify_and_build_response` initially returns `grounded=False`, checks unretrieved scope passages via `find_evidence_retry_candidates`; if keyword/stem matches exist, executes at most **1** bounded evidence retry; otherwise preserves strict abstention with **0** extra LLM calls (verified on `"what is free fire"`).
6. **Structured Answers, Code Card Indentation & Follow-Up Question Repair ([llm.py](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/llm.py), [MarkdownRenderer.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/MarkdownRenderer.jsx), [styles.css](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles.css)):**
   - Fixed `[ \t]{2,}` normalization in `verify_and_build_response` so Python indentation inside fenced code blocks is never collapsed.
   - Added `_clean_suggested_followups` to rewrite `"Ask about ..."` meta-instructions into crisp, natural student questions ending in `?`.
   - Upgraded system prompt to require structured headings, numbered steps / bullets on separate lines, fenced code blocks, and careful inspection of code snippets; styled `.md-code-block`, `.md-code-head`, `.md-heading`, `.md-math-block`; and preserved `<ol start={num}>` across intervening bullet sublists in `MarkdownRenderer.jsx`.

---

## 3. Measured Retrieval Benchmark (`/api/eval/run`) & Live Verification
- **Hybrid + Reranker (`12` Benchmark Cases):** `recall_at_1 = 0.9`, **`recall_at_3 = 1.0`**, **`mrr = 0.95`** (up from `0.900` in v5.1), `p50_latency_ms = 8.74 ms`, `p95_latency_ms = 10.75 ms`, `injection_detection_rate = 1.0`.
- **Real MiniLM `top_k=6` Query Matrix (`WEEk-8(Linear-D4).pdf`):**
  - `"Ask about how to handle missing horsepower values."` -> `P6` `#1` (`0.515`)
  - `"How many rows remain after cleaning?"` -> `P6` `#2` (`0.155`), `P4` `#4`, `P3` `#5`
  - `"How many rows were removed?"` -> `P10` `#1`, `P11` `#2`, `P6` `#3`, `P3` `#4`, `P4` `#5`
  - `"How is the regression line visualized?"` -> `P11` `#1` (`0.698`)
  - `"What is the R2 score?"` -> `P10` `#2` (`0.531`)
- **Live Chrome E2E (`openai/gpt-oss-120b`):** Uploaded synthetic 3-page `WEEk-8(Linear-D4).pdf` mirroring all technical steps; verified summary structure + zero `"Ask about..."` followups, exact `df = df.dropna(subset=['horsepower'])` answer, `392` remaining rows, Matplotlib `plt.scatter`/`plt.plot`, and strict `[data-testid="not-found-tag"]` abstention on `"what is free fire"`.
