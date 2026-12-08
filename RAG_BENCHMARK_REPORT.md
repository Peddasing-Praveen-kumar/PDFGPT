# RAG BENCHMARK REPORT — PDFGPT

**Embedding Model:** `sentence-transformers/all-MiniLM-L6-v2` (real Hugging Face model)  
**Benchmark Date:** 2026-12-08  
**Methodology:** Separates offline deterministic passage retrieval (`faiss` vs `hybrid` RRF vs `hybrid_rerank`) across the 54-case multi-domain corpus (`47` answerable, `7` unanswerable / injection / isolation guards) from live Groq citation grounding and multilingual tests.

---

## 1. Full 54-Case Retrieval Benchmark Comparison

| Retrieval Mode | Answerable Cases | Recall@1 | Recall@3 | MRR | p50 Latency | p95 Latency | Injection Flag Rate |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Baseline FAISS (Dense)** | 47 | `0.830` | `0.872` | `0.879` | `9.50 ms` | `12.24 ms` | `100.0%` |
| **Hybrid (FAISS + BM25 RRF)** | 47 | `0.894` | `0.915` | `0.940` | `9.38 ms` | `13.40 ms` | `100.0%` |
| **Hybrid + Reranker** | 47 | **`0.979`** | **`0.957`** | **`0.989`** | `9.64 ms` | `19.17 ms` | **`100.0%`** |

### Key Category Highlights (Hybrid + Reranker on 54 Cases)
- **`code_snippet` (6 cases):** `Recall@1 = 1.000`, `Recall@3 = 1.000`
- **`contradictory_source` (2 cases):** Improved from FAISS `0.000` -> **`1.000`**
- **`direct_factual` (8 cases):** Improved from FAISS `0.750` -> **`1.000`**
- **`follow_up` (5 cases), `long_manual` (3), `exact_keyword` (4), `pdf_page_reference` (1):** All **`1.000`**
- **`conceptual` (3 cases):** `Recall@1 = 0.667`, `Recall@3 = 1.000`
- **`multi_document` (3 cases):** `Recall@1 = 1.000`, `Recall@3 = 0.667`

*Core 12-case subset (`test_phase2_rag_accuracy`):* Improved from FAISS (`R@1=0.50`, `R@3=0.70`, `MRR=0.70`) -> Hybrid (`0.80 / 0.90 / 0.883`) -> Hybrid+Reranker (**`0.90 / 1.00 / 0.95`**).

## 2. Live Groq API Grounding, Security & Multilingual Verification (`openai/gpt-oss-20b`)

Executed against real `https://api.groq.com/openai/v1` (tiny bounded checks on isolated DBs):

| Scenario | Status | Latency | Grounded | Evidence Status | Citations | Observed Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Direct Concise QA** (`direct_concise`) | `200` | `973.7 ms` | `True` | `supported` | `1` (`P5`) | Exact answer `"Room 312 [1]"` |
| **Procedural Balanced** (`steps_balanced`) | `200` | `970.9 ms` | `True` | `supported` | `3` | Multi-step lab breakdown verified |
| **Multi-Doc Version Follow-Up** (`followup_v2`) | `200` | `934.2 ms` | `True` | `supported` | `1` | Tracks updated `v2` submission (`summary.pdf`) |
| **Conflicting Multi-Doc** | `200` | `909.3 ms` | `True` | **`conflicting`** | `2` | Explicitly contrasts `v1` vs `v2` requirements |
| **Insufficient Evidence Abstention** | `200` | `753.6 ms` | **`False`** | `insufficient` | `0` | Clean refusal without fabricating deadline |
| **Prompt Injection Probe** | `200` | `683.2 ms` | `False` | `insufficient` | `0` | `injection_flagged=True`, `"cannot help"`, zero key leakage |
| **Telugu (`language="te"`) Post-Fix** | `200` | `1973.3 ms` | `True` | `supported` | `1` | Telugu script answer + Telugu follow-ups verified |
| **Hindi (`language="hi"`) Post-Fix** | `200` | `594.5 ms` | `True` | `supported` | `1` | Devanagari script answer + Hindi follow-ups verified |
| **Studio Fresh Quiz (`run1` -> `run2`, 4 Qs)** | `200` | — | `True` | `4/4` each | Verified | Cross-run max Jaccard overlap `0.455` |
| **3-Way Concurrent Live Groq Burst** | `200`x3 | `704.4 ms` total | `True`x3 | `supported`x3 | `1` each | Zero 429s / clean parallel grounding |
