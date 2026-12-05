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
