# Performance & Optimization Report — Workshop AI 3.1

All figures below were measured directly in this environment on Windows (`Python 3.14.6`, `sentence-transformers/all-MiniLM-L6-v2`, `faiss-cpu 1.16.1`, Vite `6.4.6`).

---

## 1. Document Indexing & SQLite Embedding Cache (Measured)

Measured via `POST /api/upload` through `http://127.0.0.1:5173` on an uncached 5-passage workshop handout (`all-MiniLM-L6-v2` pre-loaded in backend process):

| Scenario | Upload + Parse + Index Latency | Delta / Speedup | Notes |
| --- | :---: | :---: | --- |
| **Uncached (Cold content SHA-256)** | `97.2 ms` | Baseline | Computes `all-MiniLM-L6-v2` dense vectors, validates finiteness, stores raw `float32` bytes in SQLite `embedding_cache`, builds FAISS + BM25 |
| **Cached (Duplicate SHA-256 + chunk key)** | `5.7 ms` | **-94.1% latency (17.1x faster)** | Zero model inference calls; validated cache hit + FAISS `IndexFlatIP` construction |

**v3.1 Concurrency & Integrity Improvements:**
- `POST /api/upload` now runs inside FastAPI's worker pool (`await run_in_threadpool(...)`), eliminating event-loop stalls for concurrent `/api/chat`, `/api/health`, and Studio requests while large PDFs parse or encode.
- Embedding cache keys now encode chunk size (`::c{max_passage_chars}`), preventing silent retrieval mismatches if passage size settings change.
- Added SQLite composite indexes (`idx_messages_conv`, `idx_flashcards_ws_doc`, `idx_recovery_ws`, `idx_quiz_attempts_ws`) to avoid full table scans on analytics, conversation loads, and flashcard cascade cleanup.

---

## 2. Hybrid RAG Benchmark Comparison (`POST /api/eval/run`, 12 Cases)

Executed on real `sentence-transformers/all-MiniLM-L6-v2` embeddings across the 12-case workshop dataset (`10` answerable cases, `2` unanswerable / prompt-injection cases):

| Retrieval Mode | Recall@1 | Recall@3 | MRR | p50 Latency | p95 Latency | Injection Detection |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Baseline FAISS (Dense)** | `0.500` | `0.700` | `0.700` | `8.87 ms` | `11.63 ms` | `100%` |
| **Hybrid (FAISS + BM25 RRF)** | `0.800` | `0.900` | `0.883` | `8.74 ms` | `12.33 ms` | `100%` |
| **Hybrid + Reranker (`v3.1`)** | **`0.800`** | **`1.000`** | **`0.900`** | **`8.66 ms`** | `12.12 ms` | **`100%`** |

- **Benchmark corpus indexing time:** `109.57 ms`  
- **Measured backend process RSS memory:** `611.8 MB` (`LIGHTWEIGHT_MODE=true`, `ENABLE_CROSS_ENCODER=false`)

---

## 3. Frontend Production Bundle & Build Time (`vite build`)

| Stage | Build Duration | Main Entry Bundle (`index.js`) | Main CSS (`index.css`) | Lazy Split Feature Chunks |
| --- | :---: | :---: | :---: | --- |
| **Pre-v3.1 Baseline (`9666259`)** | `12.84 s` | `443.27 kB` (`141.05 kB` gzip) | `35.26 kB` (`6.93 kB` gzip) | `MindMapView` `240.47 kB`, `BarChart` `421.25 kB`, `EvalLabView` `21.74 kB` |
| **Post-v3.1 (`stabilization/v3.1`)** | **`7.35 s`** | `445.58 kB` (`141.76 kB` gzip) | `36.14 kB` (`7.05 kB` gzip) | `MindMapView` `240.47 kB` (`82.09 kB` gzip), `BarChart` `421.25 kB` (`120.37 kB` gzip), `EvalLabView` `21.78 kB` (`6.95 kB` gzip), `OverviewDashboard` `6.25 kB`, `RecoveryView` `8.82 kB`, `TutorNotesView` `8.85 kB`, `DocumentsView` `8.67 kB`, `QuizLabView` `7.16 kB`, `LandingView` `5.95 kB`, `FlashcardsView` `4.75 kB`, `AnalyticsView` `3.22 kB` |

- Heavy libraries (`@xyflow/react`, `recharts`) remain isolated in route-level lazy chunks (`~661.7 kB` raw / `~202.5 kB` gzip combined), so initial load of the primary **AI Chat + Source Verification** workspace pays only the `141.76 kB` gzip JS / `7.05 kB` gzip CSS cost.
- React unmount cancellation guards across Studio views prevent redundant background state updates on rapid route transitions.

---

## 4. Production Deployment Sizing Note

Because PyTorch + `sentence-transformers` uses **`611.8 MB` RSS**, local CPU retrieval latency stays under **13 ms p95**, but cloud instances with only 512 MB RAM (such as Render Free) risk OOM kills. A **1 GB+ RAM** container (e.g., Render Starter) or remote embedding endpoint is recommended for production deployment.


---

## Workshop AI 3.2 — Bundle Footprint, Font Payload & Laboratory Chrome Metrics

> **Measurement Note:** All runtime timings below are **local laboratory measurements** captured via headless Google Chrome against a production `vite preview` server on `127.0.0.1:4173`. Real-user field telemetry (CrUX / RUM) has not been collected.

### 1. Vite Production Build (`cd frontend; npm run build`)
- **Build Time:** `12.17s`
- **Core Entry Assets vs Target Budgets:**
  - `index.html`: `0.80 kB` (`0.50 kB` gzip)
  - Main JS bundle (`index-BW6OjvXH.js`): `446.85 kB` raw / **`142.09 kB` gzip** (`<= 150 kB` budget met)
  - Main CSS bundle (`index-nsIg28_-.css`): `42.81 kB` raw / **`8.48 kB` gzip** (`<= 12 kB` budget met)
- **Code-Split Lazy Chunks (loaded on route navigation):**
  - `MindMapView` chunk: `241.60 kB` raw / `82.61 kB` gzip
  - `BarChart` (Recharts) chunk: `421.25 kB` raw / `120.37 kB` gzip

### 2. Self-Hosted WOFF2 Font Transfer Budget
- Initial Overview/Landing route transferred **`5` Latin `.woff2` files totaling `110,488 B`** (`~107.9 KiB`):
  - `plus-jakarta-sans-latin-700-normal.woff2`: `12,544 B`
  - `inter-latin-400-normal.woff2`: `23,964 B`
  - `inter-latin-500-normal.woff2`: `24,572 B`
  - `inter-latin-600-normal.woff2`: `24,752 B`
  - `inter-latin-700-normal.woff2`: `24,656 B`
- Remaining subset weights (`Plus Jakarta Sans 600`, `JetBrains Mono 400`) load only when matching headings or code elements render, avoiding unnecessary initial-route downloads.

### 3. Headless Chrome Laboratory Web Vitals (`vite preview` @ `127.0.0.1:4173`)
- **DOMContentLoaded:** `73.7 ms`
- **First Contentful Paint (FCP):** `784 ms`
- **Largest Contentful Paint (LCP):** `784 ms`
- **Cumulative Layout Shift (CLS):** `0.003`
- **Paste Notes Modal Interaction Latency (`modalInteractionMs`):** `55 ms`
- **Console / Page Errors:** `0` console errors, `0` uncaught page errors


---

## Workshop AI 5.0 — Creative Bento Production Bundle & Chrome Laboratory Telemetry

> **Measurement Distinction:** All runtime timings below are **local laboratory measurements** collected in headless Google Chrome against a production `vite preview` server (`127.0.0.1:4174`). Real-user field CrUX / RUM telemetry has not been collected.

### 1. Vite Production Build (`cd frontend; npm run build`)
- **Build Duration:** `12.06s`
- **Entry Bundles vs Target Budgets:**
  - `index.html`: `0.96 kB` (`0.56 kB` gzip)
  - Main JavaScript (`index-Z4QjnaWW.js`): `460.18 kB` raw / **`145.11 kB` gzip** (`<= 150–160 kB` target met)
  - Main CSS (`index-26bl7bY2.css`): `62.77 kB` raw / **`11.67 kB` gzip** (`<= 15 kB` target met)
- **Code-Split Lazy Chunks (loaded only when visited):**
  - `OverviewDashboard` chunk: `16.88 kB` (`5.01 kB` gzip; lightweight SVG donut avoids loading Recharts on Dashboard)
  - `MindMapView` chunk (`@xyflow/react`): `242.65 kB` (`82.98 kB` gzip)
  - `BarChart` chunk (`recharts`): `423.93 kB` (`121.21 kB` gzip)

### 2. Self-Hosted WOFF2 Font Transfer (`vite preview`)
- **BEFORE (v3.2 initial load):** `5` Latin `.woff2` files totaling `110,488 B`
- **AFTER (v5.0 initial load):** **`4` Latin `.woff2` files totaling `50,308 B`** (~`49.1 KiB`, **-54.5% transfer reduction**):
  - `plus-jakarta-sans-latin-400-normal-Dhut76fR.woff2`: `11,816 B`
  - `outfit-latin-700-normal-Cu9v6i1X.woff2`: `14,060 B`
  - `plus-jakarta-sans-latin-600-normal-DLTa1BUW.woff2`: `12,188 B`
  - `plus-jakarta-sans-latin-700-normal-CfpNZvy6.woff2`: `12,244 B`

### 3. Headless Chrome Production Lab Web Vitals (`vite preview` @ `127.0.0.1:4174`)
- **DOMContentLoaded:** `65.1 ms`
- **First Contentful Paint (FCP):** `956 ms` (budget `<= 2500 ms`)
- **Largest Contentful Paint (LCP):** `956 ms` (budget `<= 2500 ms`)
- **Cumulative Layout Shift (CLS):** `0.0062` (budget `<= 0.1`)
- **Paste Notes Modal Interaction (`modalInteractionMs`):** `67 ms` (budget `<= 200 ms`)
- **Console / Page Errors:** `0` console errors, `0` uncaught page errors

---

## Workshop AI 5.1 — Hotfix Telemetry & LLM Latency Optimization (`hotfix/workshop-ai-v5.1`)

> **Measurement Distinction:** Runtime API figures below were measured directly in local headless Chrome / Node against live Uvicorn (`127.0.0.1:8000`) + real Groq API (`openai/gpt-oss-20b` & `openai/gpt-oss-120b`), while `DOMContentLoaded` / `CLS` / font transfer were measured in local headless Chrome against production `vite preview` (`127.0.0.1:4176`).

### 1. Groq Reasoning Effort & Rate-Limit Fast-Fail Gains (`backend/app/llm.py`)
- **`openai/gpt-oss-20b` Reasoning Effort Impact (`reasoning_effort="low"`):**
  - **Before:** `1029.2 ms` latency, `109` completion tokens (`79` hidden reasoning tokens).
  - **After:** **`718.6 ms`** (`-30.2%` latency), **`65`** completion tokens (`35` hidden reasoning tokens, **`-55.7%`** token burn).
- **Rate-Limit (`429`) Fail-Fast Behavior (`x-should-retry: false` / `retry-after > 8s`):**
  - **Before:** ~`19 s` hang across redundant 8s backoff retries before emitting `503`.
  - **After:** Instant fail-fast HTTP `429` (`< 0.5 s` upstream roundtrip) with parsed cooldown notice.
- **Invalid Model Error Roundtrip:** **`228.7 ms`** (`HTTP 502` / `groq_bad_request` surfacing exact HTTP `404` model detail).

### 2. Measured Live API & Studio Timings (`verify_v51_live.mjs`, `openai/gpt-oss-120b` + `all-MiniLM-L6-v2`)
- **Cold Upload + Index (`5` passages):** `47.4 ms` | **Cached Duplicate Upload:** **`12.4 ms`** (`-73.8%`)
- **Chat (`/api/chat`):** `968.2 ms` | **SSE Stream (`/api/chat/stream`):** `1894.4 ms` TTFB / `1938.2 ms` total
- **Spot Check Default `openai/gpt-oss-20b` (`/api/chat`):** `1647.4 ms` (`200 OK`, verified `P1`)
- **Learning Studio (`200 OK`):** Recovery `2361.0 ms`, Quiz Generate `1792.8 ms` / Submit `1077.7 ms`, AI Tutor `1843.8 ms`, Flashcards `1424.7 ms`, Mind Map `2257.7 ms`, Study Notes `2399.6 ms`
- **Live 12-Case RAG Benchmark (`/api/eval/run`):** `209.26 ms` corpus indexing, `Hybrid + Rerank Recall@3 = 1.0`, `MRR = 0.900`, `p50 = 12.08 ms`, `p95 = 16.97 ms`, Backend RSS **`621.0 MB`**

### 3. Production Bundle & Vite Preview Chrome Vitals (`vite build` + `127.0.0.1:4176`)
- **Vite Build (`11.71 s`):** `index.html` `0.96 kB` (`0.56 kB` gzip), Main JS `461.52 kB` (**`145.61 kB` gzip**), Main CSS `62.97 kB` (**`11.71 kB` gzip**), `MindMapView` `242.67 kB` (`82.98 kB` gzip), `BarChart` `423.93 kB` (`121.21 kB` gzip).
- **Initial `.woff2` Payload (`4` files):** `11,816 B` + `14,060 B` + `12,188 B` + `12,244 B` (`50,308 B` total).
- **`vite preview` Vitals:** `DOMContentLoaded = 111.9 ms`, **`CLS = 0`** (`Paste Notes` modal open latency `177.4 ms`, HTTP `200` across `/` and `/api/health`).

---

## Workshop AI 5.2 — Post-Repair Benchmarks (`fix/workshop-ai-v5.2`)

- **12-Case RAG Benchmark (`/api/eval/run`, `Hybrid + Reranker`):**
  - `recall_at_1`: **`0.9`** (FAISS `0.5`, Hybrid `0.8`)
  - `recall_at_3`: **`1.0`** (FAISS `0.7`, Hybrid `0.9`)
  - `mrr`: **`0.95`** (up from `0.900` in v5.1; FAISS `0.70`, Hybrid `0.883`)
  - `p50_latency_ms`: **`8.74 ms`**, `p95_latency_ms`: **`10.75 ms`**, `indexing_total_ms`: **`93.63 ms`**, `process_memory_mb`: **`705.0 MB`**, `injection_detection_rate`: **`1.0`**.
- **Bounded Retrieval Latency & Quota Impact:** Self-contained follow-ups avoid long history concatenation in reranking; bounded evidence retry executes **0** extra Groq calls for normal grounded answers and off-topic unanswerable queries (`"what is free fire"`), capped strictly at **1** fallback pass only when initial evidence failed despite unretrieved keyword matches.
- **Production Bundle (`vite build`, `7.50 s`):** Main entry `479.50 kB` (`150.82 kB` gzip), Main CSS `69.48 kB` (`12.88 kB` gzip), Studio & MindMap chunks remain lazily split (`82.98 kB` gzip, `121.21 kB` gzip).
- **Layout Bounding Check (`1366×768` Live Chrome):** Eliminated `1127px` unintended document scroll (`1895px` -> `768px`) and `586px` blank chat gap while locking composer height (`131px`) flush inside viewport (`bottom: 747px`).
