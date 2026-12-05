# Workshop AI — Intelligent Learning & Knowledge Recovery System

> **"Miss a workshop, not the knowledge."**

Workshop AI transforms uploaded workshop handouts (text-based PDF or TXT, or pasted notes) into a verified AI learning workspace powered by Hybrid RAG (FAISS + BM25 Reciprocal Rank Fusion), clickable verbatim source citations, Missed Workshop Recovery plans, Smart Quizzes, Spaced-Repetition Flashcards, Interactive Mind Maps, Learning Analytics, and a live RAG Evaluation Lab.

---

## Core Tech Stack

- **Frontend:** React.js 19 + Vite (`frontend/`), deployed on **Vercel** (`vercel.json`)
- **UI Visualizations:** `@xyflow/react` (Mind Maps), `recharts` (Analytics & RAG Eval Lab), `framer-motion` (transitions), `lucide-react`
- **Backend:** Python 3.14 + FastAPI + Uvicorn (`backend/`), deployed on **Render** (`render.yaml`)
- **Embeddings:** Hugging Face `sentence-transformers/all-MiniLM-L6-v2`
- **Vector Search + Hybrid Retrieval:** FAISS (`faiss-cpu`) + Pure-Python BM25Okapi + Reciprocal Rank Fusion (`rrf_k=60`) + Zero-RAM Lexical Reranker
- **Answer Generation:** Groq API (configurable model ID, default `openai/gpt-oss-20b`)
- **Local Persistence:** SQLite (`sqlite3`, raw `float32` embedding cache keyed by SHA-256 content hash + model ID, no `pickle`)

---

## Security & Environment Setup

1. Copy `.env.example` to `.env` in the repository root (or `backend/.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Set `GROQ_API_KEY` **only on the backend** inside `.env` (never expose it to React or commit `.env` to Git):
   ```env
   GROQ_API_KEY=your_groq_api_key_here
   GROQ_MODEL=openai/gpt-oss-20b
   ```
   *(If a key was ever pasted into logs or chat history, rotate it in the Groq Console before public deployment.)*

---

## Local Development (Windows PowerShell)

### Terminal 1 — Start Python Backend (`http://127.0.0.1:8000`)

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Terminal 2 — Start React Frontend (`http://127.0.0.1:5173`)

```powershell
cd frontend
npm run dev
```

Open `http://127.0.0.1:5173` in your browser. Vite automatically proxies `/api/*` to `http://127.0.0.1:8000`.

---

## Automated Tests & Production Build

**Backend (`19` tests covering parser, FAISS, BM25 hybrid retrieval, security, SQLite persistence & cascade delete, Learning Studio hardening, SSE JSON fallback, and real `all-MiniLM-L6-v2` RAG benchmarks):**
```powershell
cd backend
.\.venv\Scripts\python.exe run_tests.py -v
```

*(Note: Use `python run_tests.py -v` on Windows Python 3.14 so `faiss` initializes before pytest plugins.)*

**Frontend (`6` Vitest UI, accessibility & XSS safety tests & Vite production build):**
```powershell
cd frontend
npm test
npm run build
```

---

## Audit, Changelog, Testing & Performance Documentation

- [Audit Report](AUDIT_REPORT.md) — 10-pass review findings, fixes, security posture, and residual limitations
- [Changelog](CHANGELOG.md) — v3.1 stabilization and UI/UX fixes summary
- [Test Report](TEST_REPORT.md) — automated pytest, Vitest, Vite build, and live Groq E2E verification
- [Performance Report](PERFORMANCE_REPORT.md) — measured indexing cache speedups, RAG benchmark metrics, and bundle sizes

---

## Sample Demo Handouts & Competition Workflow

Sample handouts live in `samples/`:
- `samples/workshop_handout_v1.txt` (Version 1: `"Submit results.csv after Lab 2."`)
- `samples/workshop_handout_v2.txt` (Version 2: `"Submit summary.pdf after Lab 2."`)
- `samples/workshop_handout_v1.pdf` (2-page text-based PDF)

1. Upload `workshop_handout_v1.txt` -> ask `"Which file do I hand in after the second exercise?"` -> verifies `results.csv` with clickable verbatim citation (`Section 2 · Paragraph 3`).
2. Replace with `workshop_handout_v2.txt` -> repeat identical question -> changes to `summary.pdf` citing Version 2.
3. Ask follow-up `"When is it due?"` -> resolves `"it"` from conversation context and abstains plainly (`"The uploaded notes do not specify a deadline..."`).
4. Open **Documents** to select both `v1` and `v2` and ask a multi-document comparison question (detects `conflicting` evidence across handouts).
5. Launch **Recovery** (`15-minute crash course`) for a grounded catch-up plan, test knowledge in **Quiz Lab**, review **Flashcards**, inspect **Mind Maps**, and open **RAG Eval Lab** to execute live Recall@K & MRR benchmarks.

---

## Deployment Notes & Limitations (Vercel + Render)

- **Vercel (Frontend):** Configured via `vercel.json` / `frontend/vercel.json`. Set `VITE_API_BASE_URL` to your Render backend URL. Never add `GROQ_API_KEY` to Vercel.
- **Render (Backend):** Configured via `render.yaml` (`LIGHTWEIGHT_MODE=true`, `ENABLE_CROSS_ENCODER=false`). Update `ALLOWED_ORIGINS` to include your deployed Vercel frontend URL.
  - **Memory caveat:** Measured local process RSS with PyTorch + `sentence-transformers/all-MiniLM-L6-v2` + `faiss-cpu` is ~611.8 MB on Windows. Render's 512 MB Free tier may hit memory limits under PyTorch; a Render Starter instance (1 GB+ RAM) or CPU-trimmed runtime is recommended for production hosting.
  - **Storage caveat:** Local `/tmp/workshop_ai.db` on Render is ephemeral across redeploys or restarts unless paired with a Render Persistent Disk (`SQLITE_DB_PATH=/var/data/workshop_ai.db`).
  - **Auth caveat:** `X-Workspace-Id` provides client workspace partitioning for demo convenience, not multi-user authentication. Add proper server-side auth before hosting sensitive shared data publicly.

---

## Rollback Instructions

A clean Git baseline checkpoint of v1.0 was created before Workshop AI 3.0 changes (`7241529`). To inspect or roll back to v1.0:
```powershell
git log --oneline
git checkout 7241529
```


---

## Workshop AI 3.2 — UI/UX, Typography, Accessibility & E2E Updates (`polish/v3.2`)

- **Real Chrome Browser E2E Verification (`frontend/e2e/browser_workflow.mjs`):**
  ```powershell
  cd frontend
  npm run test:browser
  ```
  Requires Playwright + Chrome installed (`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` when using system Chrome) and active backend (`127.0.0.1:8000`) + frontend (`127.0.0.1:5173`).
- **v3.2 Documentation Deliverables:**
  - [UI_AUDIT_REPORT.md](UI_AUDIT_REPORT.md) — BEFORE vs AFTER visual defect register, Chrome screenshot index, and scored UI rubric (`95.0 / 100`)
  - [TYPOGRAPHY_GUIDE.md](TYPOGRAPHY_GUIDE.md) — Self-hosted `@fontsource` Latin WOFF2 setup, fallback stack, measured Chrome type scale, and `tokens.css` architecture
  - [ACCESSIBILITY_REPORT.md](ACCESSIBILITY_REPORT.md) — `14/14` clean `@axe-core/playwright` WCAG 2.2 AA scans, contrast fixes, keyboard shortcuts, focus restoration, and reflow verification
  - [TEST_REPORT.md](TEST_REPORT.md) — Updated backend (`19/19`), Vitest (`6/6`), and real Chrome E2E results
  - [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) — Vite production gzip bundles (`142.09 kB` JS, `8.48 kB` CSS) and local Chrome lab metrics
  - [CHANGELOG.md](CHANGELOG.md) — `v3.2.0` release notes
- **Git Branch & Safe Rollback Points:**
  - Active v3.2 release branch: `polish/v3.2`
  - Roll back to v3.1 stabilized baseline: `git checkout stabilization/v3.1` (`ce72327`)
  - Roll back to v1.0 baseline: `git checkout 7241529`


---

## Workshop AI 5.0 — Creative Bento Intelligence (`design/workshop-ai-v5-creative-bento`)

- **Brand & Visual Identity:** `workshop.` (*"Miss a workshop, not the knowledge."* · *"Knowledge without limits."*) featuring a soft periwinkle `#D8E2FA` outer canvas, floating pill top navigation (`FloatingNav.jsx`), 3-column Creative Bento dashboard (`OverviewDashboard.jsx`), luminous state-driven SVG/CSS `AIOrb.jsx`, `Outfit` + `Plus Jakarta Sans` self-hosted typography, and original geometric SVG illustrations (`Illustrations.jsx`).
- **v5.0 Verification & Architecture Reports:**
  - [UI Redesign Report V5](UI_REDESIGN_REPORT_V5.md) — Executive summary, modified file list, and protected backend/OpenAPI/SQLite parity proof
  - [Design System V5](DESIGN_SYSTEM_V5.md) — Color palette, spacing/radii, SVG logo & illustration specs, and AI Orb state rules
  - [Visual Audit Report](VISUAL_AUDIT_REPORT.md) — Real Chrome `V5-01`–`V5-05` defect register, before/after screenshot inventory, and scored **96.0 / 100** rubric
  - [Typography Guide](TYPOGRAPHY_GUIDE.md) — `Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`, Chrome computed sizes, and `50,308 B` initial `.woff2` budget
  - [Accessibility Report](ACCESSIBILITY_REPORT.md) — `15/15` clean `axe-core` WCAG 2.2 AA scans, `30/30` viewport reflow sweep, modal focus trapping, and mobile drawer checks
  - [Test Report](TEST_REPORT.md) — `19/19` backend pytest, `7/7` Vitest, and real Chrome E2E core RAG verification
  - [Performance Report](PERFORMANCE_REPORT.md) — `145.11 kB` main JS gzip, `11.67 kB` CSS gzip, `4` initial `.woff2` (`50.3 kB`), and `vite preview` lab metrics (`956 ms` LCP, `0.0062` CLS)
- **Safe Git Rollback Points:**
  - v5.0 Creative Bento branch: `design/workshop-ai-v5-creative-bento`
  - v3.2 stabilized UI branch: `git checkout polish/v3.2` (`35a4eac`)
  - v3.1 backend+frontend branch: `git checkout stabilization/v3.1` (`ce72327`)
  - v1.0 baseline: `git checkout 7241529`
