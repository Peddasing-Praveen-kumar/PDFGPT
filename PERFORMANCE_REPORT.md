# Performance Report — Workshop AI 6.0

## 1. DOM & UI Rendering Scalability (`SourcePanel.jsx`, `DocumentsView.jsx`)

Before v6.0, loading a long lab manual such as `ws_rg434yr5` (`CN Lab Manual (1) (2).pdf`, 54 pages) mounted **`200` `.indexed-passage-item` cards synchronously** into the Chat Evidence Panel DOM.

- **Paginated Evidence Windowing (`SourcePanel.jsx`):**
  - Set `PASSAGES_PAGE_SIZE = 25` with incremental `Show more` (`+25` per click) and `Show all` controls, plus `data-testid="source-location-filter"` page filtering.
  - Verified live in Playwright (`verify_v60_viewports.mjs`):
    - Initial rendered `.indexed-passage-item` nodes: **`25`** (`87.5%` reduction in initial Chat passage DOM nodes on the `200`-passage CN manual).
    - After clicking `Show more`: **`50`** nodes.
- **Document Library Preview Windowing (`DocumentsView.jsx`):**
  - Paginates inspector passages (`20/200` initial slice shown cleanly in `02_documents_light_1366.png`).

---

## 2. Vite Production Bundle & Code Splitting (`npm run build`)

Executed on `vite v6.4.6` (`11.13s`, 2740 modules transformed, self-hosted Latin fonts):
- **Core Entry Shell:** `dist/assets/index-DO7lcxt0.js` (`496.42 kB` / `155.88 kB` gzip) and `dist/assets/index-BpjY-5RC.css` (`77.89 kB` / `14.25 kB` gzip).
- **Route/Feature Lazy Chunks (`React.lazy`):**
  - `ResearchView`: `7.29 kB` (`2.63 kB` gzip)
  - `DiagnosticsView`: `8.35 kB` (`2.69 kB` gzip)
  - `ConceptLabView`: `14.88 kB` (`5.06 kB` gzip)
  - `OverviewDashboard`: `18.14 kB` (`5.23 kB` gzip)
  - `EvalLabView`: `25.36 kB` (`7.81 kB` gzip)
  - `AnalyticsView`: `27.12 kB` (`8.91 kB` gzip)
  - `MindMapView`: `245.13 kB` (`83.79 kB` gzip) + `15.14 kB` CSS
  - `BarChart` (`recharts`): `423.93 kB` (`121.21 kB` gzip)

*(New Phase 1, 5, and 6 UI modules add zero eager weight to the core landing/chat bundle.)*

---

## 3. Backend Memory, Indexing & Retrieval Latency

Measured live against Uvicorn + FastAPI (`sentence-transformers/all-MiniLM-L6-v2` + `faiss-cpu`, single-worker lightweight mode):
- **Process Memory (`process_memory_mb`):** `625.3 MB` observed after executing the 54-case real-embedding benchmark (comparing directly against the `579.2 MB` idle -> `705.0 MB` benchmark load baseline in `BASELINE_REPORT.md`).
- **Benchmark Corpus Indexing Time (`indexing_total_ms`):** `582.53 ms` across the evaluation fixture corpus.
- **54-Case Retrieval Latency:**
  - Baseline FAISS: `p50 = 11.60 ms`, `p95 = 14.93 ms`
  - Hybrid (`FAISS + BM25 RRF`): `p50 = 12.72 ms`, `p95 = 18.63 ms`
  - Hybrid + Lightweight Reranker: `p50 = 10.61 ms`, `p95 = 13.96 ms`
- **Live Groq End-to-End Latencies Observed:**
  - `/api/diagnostics/probe` (`include_completion: true`, `openai/gpt-oss-20b`): `389.4 ms`.
  - `/api/diagnostics/probe` (`/v1/models`): `304.4–369.7 ms`.
  - Live `/api/chat` (`chat` trace records in `06_diagnostics_1366.png`): `441.3–553.7 ms`.

---

## 4. Animation & Runtime Resource Restraint

- `AIOrb.jsx` pauses CSS/SVG transforms whenever scrolled offscreen (`IntersectionObserver`), backgrounded (`document.visibilityState`), or when `prefers-reduced-motion: reduce` matches (`0.01ms` transition/animation clamp in `styles.css`).
- External research lookups cache sanitized payloads in SQLite `external_cache` (`SCHEMA_VERSION = 2`) to eliminate redundant upstream HTTP requests.
