# PROJECT AUDIT REPORT — PDFGPT

**Branch:** `audit/pdfgpt-final-production-readiness`  
**Audit Date:** 2026-12-08  
**Scope:** End-to-end engineering, security, database, RAG accuracy, concurrency/load, UI/UX, typography, and deployment audit of **PDFGPT** (React + Vite frontend, Python + FastAPI + SQLite + FAISS/BM25/SentenceTransformers + Groq backend).

---

## 1. Technology Stack Verified in Repository

- **Frontend:** React 18+, Vite `6.4.6`, Tailwind CSS v4, Framer Motion, Three.js / `@react-three/fiber`, Recharts, Lucide React, `@fontsource/manrope`, `@fontsource/fredoka`, `@fontsource/gochi-hand`, `@fontsource/jetbrains-mono`.
- **Backend:** Python `3.14.6`, FastAPI, Uvicorn, SQLite (WAL mode), `faiss-cpu`, `sentence-transformers/all-MiniLM-L6-v2`, `rank-bm25` / BM25 index + Reciprocal Rank Fusion + lightweight reranker, `httpx`, `argon2-cffi` (Argon2id), Groq OpenAI-compatible API (`openai/gpt-oss-20b` default).
- **Deployment Configured:** `vercel.json` / `frontend/vercel.json` (SPA frontend) and `render.yaml` (single-worker FastAPI web service).

## 2. Executive Summary of Audit & Repairs

| Area | Baseline / Findings | Action Taken | Verified Post-Fix State |
| :--- | :--- | :--- | :--- |
| **Backend Tests (`pytest`)** | Missing `Any` import in `config.py`, Bandit High S324, unvalidated upload buffering, split-brain RAM/DB doc mutations | Repaired all confirmed backend defects + added regression suite (`10` tests) | **76/76 passed** (`40.48s` plain / `53.06s` with cov), **78.14%** combined branch+stmt coverage |
| **Frontend Tests (`vitest`)** | Secondary doc rename cleared active doc, `PasteNotesModal` wiped textarea on parent re-render, `?view=studio_hub` ignored, timer leak | Repaired all confirmed frontend defects + added regression suite (`6` tests) | **53/53 passed** across **14 test files** (`14.65s`), **98.95%** on `EvalLabView.jsx` |
| **UI / Browser Verification** | Translucent Learning Studio flyout (`03`), blank cream Login 3D stage (`01`), `CLS=0.294`, `VISUAL_LESSONS` Sparkles icon, `150%` zoom overflow on KPI cards | Fixed opaque `#ffffff` flyout, non-transmission PBR + `<LoginRetroStage>` fallback, CLS sizing, `@container shellmain` breakpoints | **4/4 Playwright checks passed** on Chrome & Edge (`0px` overflow across 9 viewports/zooms, `CLS=0.00117`, `LCP=1588ms`) |
| **RAG Quality (`54` cases)** | Telugu (`te`) & Hindi (`hi`) chat returned English prose live | Added explicit script-locking prompt suffix when `language != "en"` | Offline Hybrid+Rerank **`Recall@1=0.979`, `Recall@3=0.957`, `MRR=0.989`**; Live Groq TE/HI verified |
| **Scalability & Load (`1 -> 200 VUs`)** | Coarse single `SQLiteStorage._lock` + in-event-loop auth locking stalled Track A to `52.1 RPS` (`p95=7810ms`) at `200 VUs` | Added WAL thread-local reader connections, outside-lock JSON parsing, `get_flashcard_counts`, metadata cache | Track A `@ 200 VUs` jumped **`52.1 -> 90.0 RPS` (+72.7%)**, **`p95: 7810ms -> 4340ms` (-44.4%)**, `0%` errors |
| **Security & Integrity** | Bandit 2 High (`sha1`), unbounded upload read into RAM, missing rate limit on Studio routes | `usedforsecurity=False`, `defusedxml` guard, bounded 1MB chunked upload reader (`413`), uniform `studio` rate limits | **0 Bandit High**, **0 prod npm CVEs**, **0 app Python CVEs**, `workshop_ai.db` **`integrity_check = ok`** |

## 3. Non-Fabrication & Environment Limitations Recorded

1. **Playwright Engine Matrix:** Chrome (`channel: 'chrome'`) and Edge (`channel: 'msedge'`) executed live checks cleanly. Standalone Firefox and WebKit Playwright binaries are not installed in `AppData\Local\ms-playwright` and were skipped honestly.
2. **External Branding Archive:** `PDFGPT-branding-assets.zip` (`pdfgpt-logo.webp`, `pdfgpt-icon.webp`, `favicon.png`) was not present in the repository or conversation attachments; custom inline SVG paper-glass robot branding and favicon are active instead.
3. **Production Database & SMTP Gate:** `backend/data/workshop_ai.db` was kept strictly untouched for mutating recovery/load tests (`auth_schema_version = 1`, `AUTH_APPLY_RESET_MIGRATION=false` unapplied on production DB, live SMTP credentials unconfigured). Password reset was verified end-to-end against an isolated copy DB + local loopback SMTP capture server (`port 55115`).
4. **Lint Hygiene:** Backend `ruff check app tests` flags `418` pre-existing style/upgrade items (`UP017`, `UP045`, `C408`, plus `6` unused `F401`/`F841` in `app`/`tests`); frontend ESLint flags `101` pre-existing items (`55` React 19 `react-hooks/refs` & `set-state-in-effect` compiler lints / unused vars in unchanged modules, `46` warnings), with `0` runtime errors in Vitest, Playwright, or Vite production build (`✓ built in 13.96s`).
