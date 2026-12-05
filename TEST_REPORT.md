# Test & Verification Report — Workshop AI 3.1

**Date:** 2026-12-05  
**Branch:** `stabilization/v3.1`  
**Environment:** Windows (Python 3.14.6, Node/Vite 6.4.6, Vitest 3.2.7, Groq `openai/gpt-oss-20b`, Hugging Face `sentence-transformers/all-MiniLM-L6-v2`)

---

## 1. Automated Backend Suite (`pytest` via `backend/run_tests.py`)

**Command:** `cd backend; & .\.venv\Scripts\python.exe run_tests.py -v`  
**Result:** **19 passed, 1 warning in 17.25s** (`0 failed`, `0 skipped`)

| Test File | Tests | Scope Covered | Status |
| --- | :---: | --- | :---: |
| `tests/test_api.py` | 1 | Upload v1 (`results.csv`), Q1, failed PDF replacement keeps v1 active, replace v2 (`summary.pdf`), follow-up `"When is it due?"`, citation verification | PASSED |
| `tests/test_llm_citations.py` | 5 | Exact stored text verification, rejecting hallucinated passage IDs, inline citation fallback, missing API key error, Groq connection error separation | PASSED |
| `tests/test_parser.py` | 4 | TXT section/paragraph extraction, PDF page extraction, empty/scanned PDF error handling, unsupported extension rejection | PASSED |
| `tests/test_real_embeddings.py` | 1 | Real `sentence-transformers/all-MiniLM-L6-v2` + FAISS retrieval accuracy across sample v1/v2 handouts | PASSED |
| `tests/test_vector_store.py` | 2 | Document replacement isolation & failure rollback preservation | PASSED |
| `tests/test_workshop_ai_v3.py` | 6 | Security & workspace isolation, SQLite float32 cache + persistence + delete cascade, Studio modules + SSE + analytics, 12-case RAG benchmark with real `all-MiniLM-L6-v2`, v3.1 empty `ENABLE_CROSS_ENCODER` & `NaN` cache guard & flashcard cascade delete, v3.1 stream HTTP 400 `"json"` fallback + follow-up reranking + MCQ letter resolution & empty Studio errors | PASSED |

*(Note: The single warning emitted is a pre-existing upstream FastAPI `DeprecationWarning` referencing `opentelemetry._logs`.)*

---

## 2. Automated Frontend Suite & Production Build

**Command:** `cd frontend; npm test` (Vitest) & `npm run build` (Vite)  
**Vitest Result:** **6 passed across 2 test files in 5.37s** (`0 failed`, `0 skipped`)  
**Vite Build Result:** **Built in 7.35s** (`0 errors`)

| Test File | Tests | Scope Covered | Status |
| --- | :---: | --- | :---: |
| `src/__tests__/App.test.jsx` | 2 | Core UI flow (v1 -> citation card -> failed PDF -> v2 -> follow-up abstention -> Groq error card), Paste Notes + Model config + Retry | PASSED |
| `src/__tests__/WorkshopAI.test.jsx` | 4 | XSS-safe Markdown rendering (`<script>` & `<img>` neutralized), Overview / Documents / Recovery / Quiz Lab / Dark theme toggle, `Escape` closing `PasteNotesModal` & Delete confirmation modal, overlapping submission guard + `New Quiz` reset | PASSED |

---

## 3. Live End-to-End Verification (Vite Dev Proxy -> FastAPI -> Live Groq API)

Executed against running servers (`http://127.0.0.1:5173` -> `http://127.0.0.1:8000`) using isolated temporary workspace `ws_v31_verify_60dff4` (cleaned after completion) and live Groq `openai/gpt-oss-20b`:

| Check | Input / Action | Observed Actual Output / Behavior | Result |
| --- | --- | --- | :---: |
| Frontend & Health | `GET /` & `GET /api/health` | HTTP 200; `status="ok"`, `default_groq_model="openai/gpt-oss-20b"`, `embedding_model="sentence-transformers/all-MiniLM-L6-v2"`, `groq_key_configured=true`, `lightweight_mode=true` | PASS |
| Version 1 Core QA | Upload `samples/workshop_handout_v1.txt`, ask `"Which file do I hand in after the second exercise?"` | Answer: `"results.csv [1]"`; Citation: `workshop_handout_v1.txt \| Section 2 · Paragraph 3` (`827.3 ms`) | PASS |
| Failure Isolation | Upload corrupted `broken.pdf` | HTTP `400`/`422`; `workshop_handout_v1.txt` stayed `is_active: true` | PASS |
| Version 2 Replace | Upload `samples/workshop_handout_v2.txt`, repeat identical question | Answer: `"summary.pdf [1]"`; Citation: `workshop_handout_v2.txt \| Section 2 · Paragraph 3` (`789.1 ms`) | PASS |
| Follow-up Absent Fact | Follow-up `"When is it due?"` with conversation history | `"The workshop notes do not specify a due date for the submission."` (`grounded: false`, `evidence_status: "insufficient"`) | PASS |
| Teammate Question + SSE | `POST /api/chat/stream` `"Where are instructors located for live troubleshooting and what DPI should the Lab 3 chart use?"` | `"Instructors are located in Room 312 for live troubleshooting, and the Lab 3 chart should be saved at 300 DPI. [1] [2]"` (`event: delta` + `event: verified`, 2 citations) | PASS |
| Multi-Doc Comparison | Select `v1` + `v2`, ask to compare Lab 2 submission files | Cited both `workshop_handout_v1.txt` and `workshop_handout_v2.txt` with `results.csv` and `summary.pdf` | PASS |
| PDF Handout Parsing | Upload `samples/workshop_handout_v1.pdf` | HTTP 200; extracted `3` passages cleanly | PASS |
| Recovery Plan | `POST /api/recovery` + `PATCH /progress` | Generated `4` structured steps; persisted completion `["step_1"]` | PASS |
| Smart Quiz | `POST /api/quiz/generate` (3 Qs) + `POST /api/quiz/submit` | Confirmed zero `correct_answer` fields leaked on generation; graded `66.7%` cleanly on submit | PASS |
| Flashcards + Cascade Delete | `POST /api/flashcards/generate` (3) -> `/review` -> `DELETE /api/documents/{id}` | Card #1 SM-2 updated (`repetitions=1`, `interval_days=1`); deleting document removed all linked flashcards (`0` orphaned remaining) | PASS |
| Mind Map, Tutor, Notes, Analytics | `POST /api/mindmap`, `/api/tutor`, `/api/study-notes`, `GET /api/analytics` | Mind Map returned `8` nodes & `7` edges; Tutor & Study Notes succeeded; Analytics reflected real session counts (`2` docs, `1` quiz, `1/3` flashcards) | PASS |
| Real RAG Eval Benchmark | `POST /api/eval/run` | 12-case live run completed in `109.57 ms` indexing, RSS `611.8 MB`, `Recall@3 = 1.000`, `MRR = 0.900` | PASS |

---

## 4. Environment Boundary Note

- **Interactive Chrome Browser Subagent:** Unavailable in this environment because Chrome is not running with `--remote-debugging-port` (`DevToolsActivePort` not present), and Playwright/Selenium are not installed. All React UI interactions, citation drawers, modals, theme switching, error cards, and lazy routes were tested in `jsdom` via Vitest/Testing Library (`6/6` passed) plus live end-to-end execution through the Vite dev server proxy (`127.0.0.1:5173`).


---

## Workshop AI 3.2 — Final Regression, Accessibility & Real-Chrome E2E Results

### 1. Backend Regression Suite (`cd backend; .\.venv\Scripts\python.exe run_tests.py -v`)
- **Status:** `19 passed, 1 warning in 21.00s` (`0` failed, `0` skipped; FastAPI `opentelemetry._logs` deprecation warning).
- **Guarantee:** Backend code (`backend/app/`) remained completely untouched throughout v3.2.

### 2. Frontend Unit & Integration Suite (`cd frontend; npm test`)
- **Status:** `6 passed (6)` across `2` test files in `5.81s` (`src/__tests__/App.test.jsx`: `2`, `src/__tests__/WorkshopAI.test.jsx`: `4`).

### 3. Real Chrome End-to-End Core Workflow (`cd frontend; npm run test:browser`)
- **Script:** `frontend/e2e/browser_workflow.mjs` running in headless Google Chrome against live FastAPI (`127.0.0.1:8000`) & Vite (`127.0.0.1:5173`).
- **Status:** `PASSED` (`consoleErrors: 0`, `pageErrors: 0`, `mobileOverflowPx: 0`).
- **Verified Behaviors:**
  - Upload/index `v1` CSV notes (`results.csv`), ask grounded question, click inline citation, and verify exact stored passage quote.
  - Broken PDF upload failure leaves `v1` active and usable.
  - Replace with `v2` PDF (`summary.pdf`), confirm `"When is it due?"` triggers explicit missing-answer abstention (`not-found-tag`), and verify SSE streaming response (`Room 312`).
  - Multi-document selection comparison across `results.csv` & `summary.pdf` without React duplicate-key warnings.
  - `200%` font scale and `320px` mobile reflow with `mobile-source-card` verification.

### 4. Automated Visual, Accessibility & Viewport Sweep (`screenshots/after/audit_metrics.json`)
- **`axe-core` WCAG 2.2 AA (`@axe-core/playwright`):** `0` violations across all `14` light & dark scans (`chat_light`, `modal_paste_light`, `landing_light`, `overview_light`, `documents_light`, `recovery_light`, `quiz_light`, `flashcards_light`, `mindmap_light`, `tutor_notes_light`, `analytics_light`, `eval_lab_light`, `overview_dark`, `chat_dark`).
- **Responsive Viewport Reflow (`10` viewports):** `0px` horizontal overflow and `0` visible clipped elements across `1920`, `1440`, `1280`, `1024`, `768`, `430`, `390`, `360`, `320`, and `640x360` landscape.
- **Offline WebFont Resilience:** Blocking all `.woff2` font requests preserved `horizontalOverflowPx: 0` and clean system fallback typography.


---

## Workshop AI 5.0 — Creative Bento Verification (`design/workshop-ai-v5-creative-bento`)

### 1. Backend Regression & Protection Suite (`.\.venv\Scripts\python.exe run_tests.py -v`)
- **Status:** `19 passed, 1 warning in 20.22s` (`0` failed, `0` skipped; FastAPI `opentelemetry._logs` deprecation warning).
- **Protected Integrity Verification:**
  - `17 / 17` protected backend & deployment files (`backend/app/*.py`, `pyproject.toml`, `requirements.txt`, `render.yaml`, `vercel.json`, `frontend/vercel.json`, `.env.example`, `backend/.env.example`) match baseline SHA-256 checksums (`diffs: []`).
  - OpenAPI spec (`app.openapi()`) matches 100% (`openApiExactMatch: true`).
  - SQLite schema (`sqlite_master` `24` objects) matches 100% (`sqliteSchemaExactMatch: true`).

### 2. Frontend Unit & Integration Suite (`cd frontend; npm test`)
- **Status:** `7 passed (7)` across `2` test files in `12.48s` (`BypassSandbox: true`; `App.test.jsx`: `2`, `WorkshopAI.test.jsx`: `5`). *(Inside standard Windows sandbox, Vitest's dependency check reports `EPERM` reading parent `C:\Users\pedda\package.json`; outside sandbox it completes cleanly with exit code `0`.)*
- Covers all v1/v2 handover flows, paste notes, model selector, Retry logic, Escape modal dismissal, overlapping submission guard, plus v5.0 `FloatingNav` dropdowns, `StudioSubNav`, `OverviewDashboard` 2×2 real metrics & empty quiz `'—'`, `EvalLabView`, and `LandingView` preview switching.

### 3. Real Chrome End-to-End Core RAG Safety Gate (`cd frontend; npm run test:browser`)
- **Script:** `frontend/e2e/browser_workflow.mjs` running against live FastAPI (`127.0.0.1:8000`) + Vite (`127.0.0.1:5173`).
- **Status:** `PASSED` (`consoleErrors: 0`, `pageErrors: 0`, `overflow: 0` at `1366×768`, `mobileOverflowPx: 0` at `320px`).
- **Verified Flows:** `v1` (`results.csv`) + clickable citation verbatim proof -> corrupted PDF rollback keeping `v1` active -> `v2` (`summary.pdf`) replacement -> `"When is it due?"` explicit abstention -> SSE streaming (`Room 312`) -> multi-document comparison (`results.csv` vs `summary.pdf`) -> `Outfit` wordmark & `Plus Jakarta Sans` body verification -> `200%` text zoom + `320px` mobile reflow + `mobile-source-card`.

### 4. Chrome Visual, Accessibility & Multi-Viewport Sweep (`screenshots/after_v5/audit_metrics_v5.json`)
- **`axe-core` WCAG 2.2 AA (`15 / 15` light & dark scans):** **`0` violations** across all views (`chat_light`, `modal_paste_light`, `landing_light`, `recovery_light`, `quiz_light`, `flashcards_light`, `mindmap_light`, `tutor_light`, `study_notes_light`, `documents_light`, `analytics_light`, `eval_lab_light`, `overview_light`, `overview_dark`, `chat_dark`).
- **Responsive Viewport Matrix (`30 / 30` checks):** `0px` horizontal overflow and `0` visible clipped nodes across `1920`, `1440`, `1366`, `1280`, `1024`, `768`, `430`, `390`, `360`, and `320` on AI Chat, Overview Bento Dashboard, and Landing pages.
- **Offline `.woff2` Resilience:** Blocking all `*.woff2` requests yielded `horizontalOverflowPx: 0` and legible system sans fallback.

---

## Workshop AI 5.1 — Post-Fix Regression Verification (`hotfix/workshop-ai-v5.1`)

See `REGRESSION_TEST_REPORT.md`, `LIVE_INTEGRATION_REPORT.md`, `CHATBOT_ROOT_CAUSE_REPORT.md`, and `DEFECT_REGISTER_V5_1.md` for full evidence.

- **Backend (`cd backend; .\.venv\Scripts\python.exe run_tests.py -v`):** **`23 passed, 1 warning in 29.47s`** (`0` failed, `0` skipped; includes `4` new `v5.1` tests covering `429` fast-fail + org-ID redaction, empty SSE `groq_invalid_response`, `【P2】` fullwidth citation normalization, and double-escaped markdown `\n\n` unescaping).
- **Frontend Unit/Integration (`cd frontend; npm test`, `BypassSandbox: true`, mocked `fetch`):** **`8 passed (8)` across `2` test files in `11.76s`** (includes new `v5.1` checks for topbar accessible labels, Overview Quick Ask race lock, Studio `modelId` propagation, and SSE CRLF + EOF buffer flush).
- **Production Bundle (`cd frontend; npm run build`):** **`built in 11.71s`** (`461.52 kB` JS / `145.61 kB` gzip; `62.97 kB` CSS / `11.71 kB` gzip).
- **Real Chrome E2E (`E2E_MODEL=openai/gpt-oss-120b`, `npm run test:browser`):** **`PASSED` in `16s`** (`0` console errors, `0` page errors, `0px` mobile overflow at `320px`, plus `1366×768` `Paste Notes`, Overview Quick Ask, Reload Persistence & History drawer). Live `openai/gpt-oss-20b` `/api/chat` spot check returned **`200 OK` in `1647.4 ms`**.
- **WCAG `axe-core` Sweep & Live Studio (`verify_v51_live.mjs`):** **`0` violations** across `chat1366`, `overview1366`, `quiz1366`, and `dark1440`; `0` empty accessible button names at `1366×768` and `390×844`; all `6` Learning Studio tabs (`Recovery`, `Quiz`, `Tutor`, `Flashcards`, `Mind Map`, `Study Notes`) + `Analytics` + `Eval Lab` returned `200 OK`.
- **Protected Integrity:** `backend/app/main.py`, `vector_store.py`, `retrieval.py`, `parser.py`, `storage.py`, `security.py`, `studio.py`, `evaluation.py`, `models.py`, `config.py`, deployment manifests, `.env.example`, OpenAPI `26` paths, and SQLite `24` schema objects all match baseline cleanly.

---

## Workshop AI 5.2 — Video-Driven Chat, RAG Accuracy & Voice Repair (`fix/workshop-ai-v5.2`)

See [CHAT_LAYOUT_FIX_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/CHAT_LAYOUT_FIX_REPORT.md), [RAG_ACCURACY_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/RAG_ACCURACY_REPORT.md), [VOICE_INTEGRATION_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/VOICE_INTEGRATION_REPORT.md), and [VIDEO_DEFECT_REGISTER.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/VIDEO_DEFECT_REGISTER.md) for full diagnostic traces and before/after comparisons.

- **Backend Pytest (`cd backend; .\.venv\Scripts\python.exe -m pytest -q`):** **`27 passed, 1 warning in 18.11s`** (`0` failed, `0` skipped; includes `4` new `v5.2` tests in [test_workshop_ai_v52.py](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/tests/test_workshop_ai_v52.py) verifying Week-8 PDF parsing/indentation/PUA stripping, reranker under summary history + float-array/account noise demotion, fenced code indentation preservation + `"Ask about..."` cleanup, multi-page summary coverage, unanswerable abstention, and bounded `<= 1` evidence retry, plus OpenMP guard in [conftest.py](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/tests/conftest.py)).
- **Frontend Unit/Integration (`cd frontend; npm test -- --run`, `BypassSandbox: true`, mocked Web Speech & `fetch`):** **`14 passed (14)` across `3` test files in `8.08s`** (`App.test.jsx`: `2`, `WorkshopAI.test.jsx`: `6`, [WorkshopAI_v52.test.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/__tests__/WorkshopAI_v52.test.jsx): `6` covering IME guard, `Shift+Enter`, draft preservation on error, `SourcePanel` tabs + passage expansion, Markdown `<ol start>` continuity / safe links / Unicode, `Jump to latest`, `SpeechRecognition` lifecycle & error mapping, `SpeechSynthesis` Play/Pause/Resume/chunking/Telugu missing-voice notice, and `AIOrb` states).
- **Production Bundle (`cd frontend; npm run build`, `BypassSandbox: true`):** **`built in 7.50s`** (`479.50 kB` main JS / `150.82 kB` gzip; `69.48 kB` main CSS / `12.88 kB` gzip).
- **Real Chrome E2E (`E2E_MODEL=openai/gpt-oss-120b node e2e/browser_workflow.mjs`, `BypassSandbox: true`):** **`PASSED` in `1m41s`** (`consoleErrors: 0`, `pageErrors: 0`, `1366×768` `docScrollH: 768`, `composerTop: 616`, `composerBottom: 747`, independent `msgHeight: 444` & `srcHeight: 603` overflow-y `auto`, `390×844` mobile `overflow: 0` & `composerBottom: 844`, `320px` `mobileOverflowPx: 0`). Verified full v1->v2 gate, multi-doc compare, Overview Quick Ask, reload & History drawer, Week-8 3-page PDF summary + followups + `"Ask about how to handle missing horsepower values."` (`df.dropna`) + `"How many rows remain after cleaning?"` (`392`) + `"How is the regression line visualized?"` (`plt`) + `"what is free fire"` strict abstention, and independent `.source-panel-body` scrolling.
  *(Note: Default `openai/gpt-oss-20b` reached its Groq daily token cap mid-session, so the full scripted browser E2E pass verified live Groq end-to-end via the UI top-bar model selector on `openai/gpt-oss-120b` while `openai/gpt-oss-20b` configuration and backend integration remain covered by existing config and live-health tests.)*
- **Secret Leak & DB Integrity Verification:** `git grep -n "gsk_"` confirmed zero real credentials in tracked files; `backend/data/workshop_ai.db` retained existing user workspaces `ws_zldo5vp9` and `ws_rg434yr5` untouched after purging temporary `ws_e2e_v5_%` rows.
