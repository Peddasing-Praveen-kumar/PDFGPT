# Live Integration Report — Workshop AI 5.1

**Date:** 2026-12-05  
**Branch:** `hotfix/workshop-ai-v5.1`  
**Servers Tested Live:** FastAPI Uvicorn (`http://127.0.0.1:8000`) + Vite Dev (`http://127.0.0.1:5173`) & Production `vite preview` (`http://127.0.0.1:4176`)

---

## 1. Environment & Key Configuration Verification
- **Backend `.env` loading (`backend/app/config.py`):** Confirmed `GROQ_MODEL=openai/gpt-oss-20b`, `EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2`, `ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`, `LIGHTWEIGHT_MODE=true`, `ENABLE_HYBRID_RETRIEVAL=true`, `ENABLE_RERANKER=true`, `ENABLE_CROSS_ENCODER=false`, `MAX_UPLOAD_MB=15`, `RATE_LIMIT_RPM=120`.
- **Key Security:** `GROQ_API_KEY` is read exclusively in Python backend; `/api/health` returns `groq_key_configured: true` without exposing key material; zero `gsk_*` strings exist in tracked repository files (`git ls-files`).

---

## 2. Live Groq API & Quota Diagnostics (`https://api.groq.com/openai/v1`)
- **`GET /openai/v1/models`:** HTTP `200`, confirming access to `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, and other models.
- **Default Model (`openai/gpt-oss-20b`):**
  - **Reasoning Token Behavior:** Measured directly via live Groq API calls:
    - Without effort cap: `1029.2 ms`, `completion_tokens: 109` (`reasoning_tokens: 79`).
    - With `reasoning_effort: "low"` (now applied in `backend/app/llm.py`): **`718.6 ms`** (`-30.2%`), `completion_tokens: 65` (`reasoning_tokens: 35`, `-55.7%`).
  - **Live `/api/chat` Result:** Returned HTTP **`200 OK`** in **`1647.4 ms`** (`model: "openai/gpt-oss-20b"`, `answer: "results.csv [1]"`, `grounded: true`, verified citation `P1`).
  - **Account Quota Observation:** Upstream Groq `on_demand` tier enforces **8,000 TPM / 200,000 TPD** on `openai/gpt-oss-20b`. Because cumulative test suites prior to and during audit reached `199,594 / 200,000` TPD, rapid consecutive 6+ call suites triggered upstream `429 rate_limit_exceeded` (`x-should-retry: false`) on `openai/gpt-oss-20b`, while `openai/gpt-oss-120b` (`999/1000` remaining requests) and `qwen/qwen3.8-27b` (`999/1000`) remained unthrottled on the same key.

---

## 3. End-to-End Live System Verification Results (`verify_v51_live.mjs` + `browser_workflow.mjs`)

> **Distinction:** All checks below hit the **live FastAPI backend (`all-MiniLM-L6-v2` + FAISS + BM25 + SQLite) and real Groq API** (`openai/gpt-oss-120b` for full multi-call suites via the top-bar Model Switcher, plus live `openai/gpt-oss-20b` `/api/chat` spot check). Unit tests in `pytest`/`Vitest` are reported separately in `REGRESSION_TEST_REPORT.md`.

| Endpoint / Flow | Request Scope | Measured Latency | Observed Output | Status |
| --- | --- | :---: | --- | :---: |
| `GET /api/health` | Workspace health & config | `23.8 ms` | HTTP `200`, `groq_key_configured: true` | **PASS** |
| `POST /api/upload-text` (Cold / Cached) | `workshop_handout_v1.txt` (5 passages) | `47.4 ms` / `12.4 ms` | HTTP `200`, SHA-256 cached embedding reuse `-73.8%` | **PASS** |
| `POST /api/chat` (`openai/gpt-oss-20b`) | `"Which file after Lab 2?"` | `1647.4 ms` | HTTP `200`, `"results.csv [1]"`, `grounded: true` | **PASS** |
| `POST /api/chat` (`openai/gpt-oss-120b`) | `"Which file do I hand in after the second exercise?"` | `968.2 ms` | HTTP `200`, `results.csv`, verified `[1]` citation | **PASS** |
| `POST /api/chat/stream` (SSE) | `"Where are instructors located..."` | `1894.4 ms` TTFB / `1938.2 ms` total | HTTP `200`, streamed deltas + `event: verified`, `"Room 312"` | **PASS** |
| Invalid Model Error Path | `model="invalid/nonexistent-v51"` | `228.7 ms` | HTTP `502` (`groq_bad_request`), fast fail, clear HTTP 404 model message | **PASS** |
| Core Chrome E2E (`browser_workflow.mjs`) | v1 -> broken PDF rollback -> v2 (`summary.pdf`) -> `"When is it due?"` abstention -> SSE -> Multi-Doc v1 vs v2 -> Paste Notes (`1366px`) -> Overview Quick Ask -> Reload + History -> `320px` mobile | `~16 s` suite total | `PASSED`, `consoleErrors: 0`, `pageErrors: 0`, `mobileOverflowPx: 0` | **PASS** |
| `POST /api/recovery` + `PATCH /progress` | 15-min Recovery Plan + Step toggle | `2361.0 ms` | HTTP `200`, `4` grounded steps + persisted completion | **PASS** |
| `POST /api/quiz/generate` + `/submit` | 3 mixed questions (MCQ/TF/Short) + grade | `1792.8 ms` / `1077.7 ms` | HTTP `200`, `scorePct: 33.3%`, zero leaked answers before submit | **PASS** |
| `POST /api/tutor` | Beginner tutoring mode | `1843.8 ms` | HTTP `200`, `grounded: true` | **PASS** |
| `POST /api/flashcards/generate` + `/review` | 4 cards + SM-2 `"good"` review | `1424.7 ms` | HTTP `200`, interval/reps persisted cleanly | **PASS** |
| `POST /api/mindmap` | Interactive concept graph | `2257.7 ms` | HTTP `200`, `9` nodes & `10` edges | **PASS** |
| `POST /api/study-notes` | Revision study sheet | `2399.6 ms` | HTTP `200`, `summaryLen: 680` chars | **PASS** |
| `GET /api/analytics` | Live telemetry aggregation | `< 20 ms` | HTTP `200`, `docs: 2`, `quizzes: 1`, `cardsReviewed: 1` | **PASS** |
| `POST /api/eval/run` | 12-case RAG evaluation benchmark | `671.5 ms` | HTTP `200`, `Hybrid + Rerank Recall@3 = 1.0`, `MRR = 0.900`, `p50 = 12.08 ms`, `p95 = 16.97 ms`, RSS `621.0 MB` | **PASS** |
| Vite Preview Production Proxy (`4175`) | Built `frontend/dist` `GET /` & `GET /api/health` | `111.9 ms` DCL / `0` CLS | HTTP `200` across static bundle + `/api` proxy | **PASS** |
