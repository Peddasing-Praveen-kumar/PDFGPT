# Verification & Test Report — Workshop AI 6.0

## 1. Automated Backend Suite (`pytest`)

Command executed after all code edits (`OMP_NUM_THREADS=1`, `KMP_DUPLICATE_LIB_OK=TRUE`, `-s -p no:faulthandler -q`):
- **Result:** **`39 passed, 1 warning in 45.80s`** (exit code `0`; the single warning is an upstream `fastapi.telemetry._api` `DeprecationWarning` regarding `opentelemetry._logs`).
- **Covered Suites (`backend/tests/`):**
  - `test_api.py`, `test_parser.py`, `test_vector_store.py`, `test_real_embeddings.py`, `test_llm_citations.py`, `test_workshop_ai_v3.py`, `test_workshop_ai_v52.py`
  - `test_phase1_provider_reliability.py`: `ProviderRuntime`, circuit breaker, concurrency slots, diagnostics sanitization, `Not Tested` initial state
  - `test_phase2_rag_accuracy.py`: `54`-case evaluation dataset validation, table/code chunk cohesion, dynamic document suggestions
  - `test_phase4_whisper_voice.py`: `/api/audio/transcribe` MIME/extension/model/25 MB guardrails, `transcribe` vs `translate` routing
  - `test_phase5_studio_upgrades.py`: `/api/health` feature flags, Mind Map `evidence_kind` & `supplementary` inference flags, adaptive analytics rules
  - `test_phase6_public_research.py`: SSRF IP/localhost/port/redirect/XXE protections, Crossref/OpenAlex/arXiv/OpenLibrary parsing, note-first glossary priority, SQLite v2 `external_cache`

*(Note: On Windows Python 3.14, passing `OMP_NUM_THREADS=1`, `KMP_DUPLICATE_LIB_OK=TRUE`, and `-s -p no:faulthandler` avoids OpenMP/`_swigfaiss` SEH `0xc0000008` contention inside pytest capture.)*

---

## 2. Automated Frontend Suite & Production Build (`vitest` & `vite build`)

Commands executed after the final CSS/JSX fix in `EvalLabView.jsx` and `styles.css`:
- **Vitest (`npm test -- --run`):** **`Test Files 9 passed (9), Tests 29 passed (29) in 12.85s`** (exit `0`).
  - `App.test.jsx` (`2`), `WorkshopAI.test.jsx` (`6`), `WorkshopAI_v52.test.jsx` (`6`),
  - `WorkshopAI_v60_Phase1.test.jsx` (`2`), `WorkshopAI_v60_Phase2.test.jsx` (`4`), `WorkshopAI_v60_Phase3.test.jsx` (`3`), `WorkshopAI_v60_Phase4.test.jsx` (`2`), `WorkshopAI_v60_Phase5.test.jsx` (`3`), `WorkshopAI_v60_Phase6.test.jsx` (`1`).
- **Production Build (`npm run build`):** `vite v6.4.6` built `2740` modules cleanly in `11.13s` (exit `0`).

---

## 3. Live API Integration Verification (Against Running `127.0.0.1:8000`)

- **Diagnostics & Live Groq Models (`POST /api/diagnostics/probe`, `include_completion: true`):** `200 OK`, `openai/gpt-oss-20b` operational in `389.4 ms` (`11` live models enumerated via `/v1/models`, safe rate-limit headers `1000` req / `8000` TPM populated).
- **Live 54-Case `all-MiniLM-L6-v2` Benchmark (`POST /api/eval/run`):** Core 12 Hybrid+Rerank `R@1 0.900 / R@3 1.000 / MRR 0.950`; Full 54 Hybrid+Rerank `R@1 0.979 / R@3 0.957 / MRR 0.989`, `injection_detection_rate 1.0`.
- **Protected User Workspace Probes (`backend/data/workshop_ai.db`):**
  - `ws_zldo5vp9` (`WEEk-8(Linear-D4).pdf`): `"How are missing horsepower values removed?"` -> `grounded: true`, includes `dropna`, `1` verified citation; `"what is free fire"` -> `grounded: false`, `status: "insufficient"`.
  - `ws_rg434yr5` (`CN Lab Manual (1) (2).pdf`, 54 pages, `200` passages): confirmed document-derived suggestions, live note-first `/api/glossary/define?term=TCP` returning `4` handout citations (`07_research_glossary_1366.png`), and live `/api/research/search?q=linear+regression&providers=crossref,openalex&limit=3` returning `6` deduplicated external records.

---

## 4. Multi-Viewport Headless Chrome Playwright Verification

Executed against live Vite (`127.0.0.1:5173`) + FastAPI (`127.0.0.1:8000`) via Chrome executable after final `EvalLabView.jsx` / `styles.css` polish (`verify_v60_viewports.mjs`, exit `0`, `28s`):
- `consoleErrors`: `[]`, `pageErrors`: `[]`, `failedHttp`: `[]`.
- DOM & functional assertions: `initialIndexedPassageNodes: 25`, `afterShowMoreNodes: 50`, `chatNoGenericDeliverables: true`, `overviewNoMorningGreeting: true`, `overviewHasActiveSourceSummary: true`, `docsHasInspector: true`, `landingTitle: "Learn from the workshops you missed."`, `diagStatus: "Operational"`.
- **Horizontal Overflow across all 7 Viewports (`scrollWidth - clientWidth`):**
  - `320×720`: Chat `0px`, Overview `0px`
  - `390×844`: Chat `0px`, Overview `0px`
  - `768×1024`: Chat `0px`, Overview `0px`
  - `1024×768`: Chat `0px`, Overview `0px`
  - `1366×768`: Chat `0px`, Overview `0px`
  - `1440×900`: Chat `0px`, Overview `0px`
  - `1920×1080`: Chat `0px`, Overview `0px`

---

## 5. Honest Scope & Residual Limitations

- `EvalLabView` Recall@K/MRR measures passage retrieval quality on labeled benchmarks (`evaluation.py`), distinct from live generative answer scoring.
- Whisper and `MediaRecorder` / `SpeechSynthesis` UI flows were verified end-to-end against mocked audio streams/blobs in automated tests rather than real physical room microphones or speakers.
- SQLite user database schema migrated cleanly from `v1` to `v2` (`external_cache`), keeping `ws_zldo5vp9` and `ws_rg434yr5` untouched.
