# Workshop AI 8.0 — Comprehensive Automated Test Report

**Branch:** `design/workshop-ai-v8-spatial-os`  
**Execution Timing:** All checks below were executed cleanly **after the final code edit**.

---

## 1. Automated Suite Summary

| Suite | Command | Total Cases | Result | Scope Covered |
|---|---|---|---|---|
| **Backend Pytest** | `cd backend; $env:OMP_NUM_THREADS='1'; $env:KMP_DUPLICATE_LIB_OK='TRUE'; .\.venv\Scripts\python.exe -m pytest -s -p no:faulthandler -q` | **`49` tests** (`43` baseline + `6` v8) | **`49 passed, 1 warning`** (`82.08s`) | Core RAG parsing, hybrid FAISS+BM25 retrieval, `54`-case benchmark, SSRF/injection checks, Argon2id workspace isolation, Whisper validation, + custom flashcard `1–100` / quiz `1–50` batching, Exam answer holdback, deterministic & rubric grading, job cancellation |
| **Frontend Vitest (JSDOM)** | `cd frontend; npm test -- --run` | **`37` tests** across **`11` test files** | **`11 passed (37 passed)`** (`15.86s`) | Chat workflows, streaming safety, voice lifecycle, diagnostics, command palette, concept labs, research glossary, v7 Argon2id auth/3D cards, + v8 flicker-free Overview navigation caching, Chat `response_length`, Flashcards `1–100` cancellation, Quiz Exam Mode formats, Library Grid/List |
| **Production Build** | `cd frontend; npm run build` | Bundle check | **Passed** (`29.01s`) | Initial JS `513.39 kB` (`160.71 kB` gzip), R3F Three.js isolated in async `847.75 kB` chunk |
| **Real Chrome Visual & 7-Viewport Gate** | `cd frontend; node e2e/verify_v80_spatial.mjs` | `7` viewports + WebGL on/off + dark/light + flicker | **`VERIFICATION_V80_PASSED`** | `320x720`–`1920x1080` zero overflow, single-row laptop nav, WebGL 3D hero/login/orb, `--disable-webgl` fallback, frame-0 metric stability |
| **Real Chrome Live Groq RAG Gate** | `cd frontend; node e2e/browser_workflow.mjs` | Full live RAG walkthrough | **`PASSED`** (`0` console/page errors) | `v1` `results.csv`, scanned PDF rejection, `v2` `summary.pdf`, SSE Room 312, multi-doc diff, `WEEk-8` `df.dropna` + `392` rows + bounded `1366x768` chat |

**Skipped / Relaxed Assertions:** None (`0` skipped, `0` relaxed). Warning noted: existing non-blocking FastAPI OpenTelemetry upstream deprecation warning in `.venv\Lib\site-packages\fastapi\telemetry\_api.py:10`.
