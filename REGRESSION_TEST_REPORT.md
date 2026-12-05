# Regression Test & Release Evaluation Report — Workshop AI 5.1

**Date:** 2026-12-05  
**Branch:** `hotfix/workshop-ai-v5.1` (branched from `design/workshop-ai-v5-creative-bento` `1c7186e`)  

---

## 1. Automated Verification Summary (All Executed Post-Final-Edit)

| Suite | Command | Result | Coverage & New v5.1 Regression Tests |
| --- | --- | :---: | --- |
| **Backend (`pytest`)** | `cd backend; .\.venv\Scripts\python.exe run_tests.py -v` | **`23 passed, 1 warning in 29.47s`** (`0` failed, `0` skipped) | Preserves all `19` baseline tests + adds `4` new tests in `tests/test_llm_citations.py`: `429` `x-should-retry: false` fast-fail & org-ID redaction, empty SSE stream `groq_invalid_response`, fullwidth `【P2】` citation normalization, and double-escaped markdown `\n\n` unescaping. *(Single warning is pre-existing upstream FastAPI `opentelemetry._logs` deprecation.)* |
| **Frontend Unit/UI (`Vitest`)** | `cd frontend; npm test` *(run with `BypassSandbox: true`; mocked `fetch`)* | **`8 passed (8)` across `2` files in `11.76s`** | Preserves all `7` prior UI tests (`App.test.jsx` `2`, `WorkshopAI.test.jsx` `5`) + adds v5.1 regression test verifying `FloatingNav` `aria-label`s, Overview Quick Ask double-click race lock, Studio `modelId` propagation into `QuizLabView`, and SSE CRLF + trailing EOF buffer flush. |
| **Production Build (`Vite`)** | `cd frontend; npm run build` | **`built in 11.71s`** (`0` errors) | Main JS `461.52 kB` (`145.61 kB` gzip), Main CSS `62.97 kB` (`11.71 kB` gzip), lazy feature splits intact (`MindMapView` `242.67 kB`, Recharts `BarChart` `423.93 kB`). |
| **Real Chrome E2E (`Playwright`)** | `$env:E2E_MODEL="openai/gpt-oss-120b"; cd frontend; npm run test:browser` | **`PASSED` in `16s`** (`consoleErrors: 0`, `pageErrors: 0`) | Live FastAPI + Chrome: Model switcher, v1 `results.csv` + source quote, failed `scanned_empty.pdf` rollback, v2 `summary.pdf`, follow-up abstention, SSE streaming (`Room 312`), multi-doc comparison, `1366×768` `Paste Notes` button, Overview Quick Ask, reload persistence + History drawer, `200%` text scaling, `320px` mobile reflow (`mobileOverflowPx: 0`). *(When run unoverridden against `openai/gpt-oss-20b` during account TPD exhaustion, verified fail-fast `429` error card with exact wait time & model-switch prompt.)* |
| **Accessibility & Live UI Sweep** | `verify_v51_live.mjs` (`@axe-core/playwright` + real Studio APIs) | **`0` `axe-core` violations across tested views** | Verified `chat1366: []`, `overview1366: []`, `quiz1366: []`, `dark1440: []`; `navEmpty1366: 0`, `navEmpty390: 0`, `overflow390: 0`; verified rendered bullets/citations cleanly in `screenshots/v51_after/`. |

---

## 2. Backend & Infrastructure Preservation Proof

- **Protected Files Unmodified (`git diff` empty):** `backend/app/config.py`, `backend/app/models.py`, `backend/app/parser.py`, `backend/app/retrieval.py`, `backend/app/storage.py`, `backend/app/security.py`, `backend/app/vector_store.py`, `backend/app/studio.py`, `backend/app/evaluation.py`, `backend/app/main.py`, `render.yaml`, `vercel.json`, `frontend/vercel.json`, `.env.example`, `backend/.env.example`, `frontend/vite.config.js`.
- **SQLite Database Schema:** `sqlite_master` contains **`24`** schema objects across `10` tables (`conversations`, `documents`, `embedding_cache`, `flashcards`, `messages`, `quiz_attempts`, `quiz_store`, `recovery_sessions`, `schema_version`, `study_events`) — exact parity with baseline. Temporary benchmark/repro workspaces purged cleanly.
- **OpenAPI Contract:** Preserved all `26` API endpoint paths cleanly with zero route breaking changes.

---

## 3. Honest Release Evaluation Score (`Section 21` Rubric — Target `100` Scale)

| Category | Max Points | Score | Basis & Honest Deductions |
| --- | :---: | :---: | --- |
| **1. Core Chatbot Reliability** | **25** | **24** | Upload, parsing, FAISS+BM25 RRF retrieval, live Groq Q&A, citation verification (including `【P2】` fix & unescaped markdown newlines), SSE CRLF/EOF streaming, fail-fast `429` handling, and invalid-model recovery all verified live. `-1` because cumulative Groq free-tier 200k TPD quota throttled consecutive multi-turn suites on default `openai/gpt-oss-20b` until cooldown or model switch. |
| **2. Learning Studio Completeness** | **15** | **15** | All modules (`Recovery`, `Quiz Lab`, `Flashcards`, `Mind Maps`, `AI Tutor`, `Study Notes`, `Documents`, `Analytics`, `RAG Eval Lab`) tested live (`200 OK`), persist across reloads, and respect top-bar `modelId` selection. |
| **3. Creative Bento Visual Preservation** | **15** | **15** | Periwinkle `#D8E2FA` frame, rounded white shell, Outfit + Plus Jakarta Sans fonts, luminous `AIOrb`, bento color blocks, dark mode, and custom SVG artwork preserved identically in live screenshots. |
| **4. Accessibility & Responsiveness** | **15** | **15** | Zero `axe-core` WCAG violations across `chat1366`, `overview1366`, `quiz1366`, `dark1440`; `0` empty accessible button names at `1366×768` and `390×844`; `0px` horizontal overflow down to `320×640`. |
| **5. Security & API Key Protection** | **10** | **9** | Backend-only `GROQ_API_KEY`, org-ID error redaction, zero secrets in Git/logs/frontend (`git ls-files` clean). `-1` pending manual revocation/rotation of the pre-v5.1 chat-exposed Groq key (`SEC-01`). |
| **6. Performance & Responsiveness** | **10** | **9** | Cached indexing `12.4 ms`, `Hybrid+Rerank` RAG `p50 = 12.08 ms / p95 = 16.97 ms`, main gzip JS `145.61 kB`, `0` CLS in Chrome preview. `-1` because PyTorch backend RSS (`621 MB`) still requires Render Starter (`>=1 GB` RAM) rather than 512 MB Free tier. |
| **7. Test Coverage & Verification Honesty** | **10** | **10** | `23/23` backend tests, `8/8` Vitest tests, real Chrome E2E (`PASSED`), live Studio suite, visual screenshot audit, and transparent separation of mocked vs real Groq runs. |
| **Total Release Score** | **100** | **97 / 100** | **Production / Competition Ready** *(after owner rotates pre-v5.1 key & provisions `>=1 GB` backend instance on Render).* |
