# Baseline Audit Report — Workshop AI 6.0 (`feat/workshop-ai-v6.0`)

> **Checkpoint:** Branched cleanly at `feat/workshop-ai-v6.0` off `fix/workshop-ai-v5.2` (`e448466`). Database backup saved out-of-tree at `scratch/backups/workshop_ai_v52_backup.db`.

---

## 1. Environment, Processes & Dependency Baseline

### Backend (`backend/requirements.txt`, Python virtualenv `.venv`)
- FastAPI (`>=0.115.0`), Uvicorn (`>=0.30.0`), python-multipart (`>=0.0.9`), python-dotenv (`>=1.0.1`), pypdf (`>=5.0.0`), faiss-cpu (`>=1.9.0`), sentence-transformers (`>=3.0.0`), httpx (`>=0.27.0`), pydantic (`>=2.7.0`), pytest (`>=8.0.0`).
- **Environment Variable Precedence (`config.py`):**
  - Pre-existing process `GROQ_API_KEY`: `False`
  - Root `.env`: present (`key_len: 56`, `gsk_` prefix valid); `backend/.env`: absent. `load_dotenv(..., override=False)` resolves credentials server-side cleanly without frontend exposure.
- **Process Memory:** Uvicorn process `579.2 MB` working set idle (`~705.0 MB` post-eval benchmark load).

### Frontend (`frontend/package.json`)
- React `19.0.0`, Vite `6.3.5` (runtime `6.4.6`), Framer Motion `15.0.1`, Lucide React `0.511.0`, Recharts `3.11.3`, `@xyflow/react` `13.0.3`, `@fontsource/outfit`, `@fontsource/plus-jakarta-sans`, `@fontsource/jetbrains-mono`.
- **Bundle Baseline (`vite build` in `13.65s`, exit `0`):**
  - Main JS `479.50 kB` (`150.82 kB` gzip), Main CSS `69.48 kB` (`12.88 kB` gzip)
  - Lazy chunks: `BarChart` `423.93 kB` (`121.21 kB` gzip), `MindMapView` `242.67 kB` (`82.98 kB` gzip), `AnalyticsView` `26.46 kB`, `EvalLabView` `23.08 kB`, `OverviewDashboard` `16.59 kB`.

---

## 2. Live Groq Model Verification (`/v1/models` HTTP `200 OK`)
Verified directly against the local backend credential (zero credentials logged):
- **Confirmed Available Account Models (`11` total):** `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `openai/gpt-oss-safeguard-20b`, `whisper-large-v3-turbo`, `whisper-large-v3`, `qwen/qwen3.8-27b`, `allam-2-7b`, `meta-llama/llama-prompt-guard-2-86m`, `meta-llama/llama-prompt-guard-2-22m`, `canopylabs/orpheus-v1-english`, `canopylabs/orpheus-arabic-saudi`.
- **Direct Completion Probes (`max_tokens=8`):**
  - `openai/gpt-oss-20b` (Default): HTTP `200 OK`, `538.7 ms`, `x-ratelimit-remaining-requests: 999`, `x-ratelimit-remaining-tokens: 7919` (`8,000 TPM` free-tier cap).
  - `openai/gpt-oss-120b`: HTTP `200 OK`, `578.4 ms`, `x-ratelimit-remaining-requests: 999`, `x-ratelimit-remaining-tokens: 7919`.

---

## 3. Existing SQLite Database & Routes Inventory
- **SQLite Schema Version:** `1` (`25` objects: tables `schema_version`, `documents`, `embedding_cache`, `conversations`, `messages`, `recovery_sessions`, `quiz_store`, `quiz_attempts`, `flashcards`, `study_events` + indexes).
- **Existing Persisted User Workspaces (Protected):**
  - `ws_rg434yr5`: `'CN Lab Manual (1) (2).pdf'` (`pdf`, `54` pages, **`200` passages**, `is_active: 1`)
  - `ws_zldo5vp9`: `'WEEk-8(Linear-D4).pdf'` (`pdf`, `3` pages, **`11` passages**, `is_active: 1`, mandatory `df = df.dropna(subset=['horsepower'])` regression case)
- **FastAPI Endpoints (`26` total):**
  `/api/health`, `/api/document`, `/api/documents`, `/api/documents/{doc_id}`, `/api/documents/{doc_id}/activate`, `/api/upload`, `/api/upload-text`, `/api/chat`, `/api/chat/stream`, `/api/conversations`, `/api/conversations/{conv_id}`, `/api/messages/{msg_id}/feedback`, `/api/recovery`, `/api/recovery/{session_id}/progress`, `/api/quiz/generate`, `/api/quiz/submit`, `/api/quiz/attempts`, `/api/tutor`, `/api/flashcards/generate`, `/api/flashcards`, `/api/flashcards/{card_id}/review`, `/api/mindmap`, `/api/study-notes`, `/api/analytics`, `/api/eval/dataset`, `/api/eval/run`.
- **Frontend UI Routes (`activeView` state):** `landing`, `overview`, `documents`, `chat`, `recovery`, `quiz`, `flashcards`, `mindmap`, `studio` (`tutor` | `notes`), `analytics`, `eval`.

---

## 4. Baseline Tests & Live Browser Measurements (`1366×768`)
- **Backend Pytest:** `27 passed, 1 warning in 29.64s` (exit `0`).
- **Frontend Vitest:** `13 passed, 1 failed` (`WorkshopAI.test.jsx` test 5 hit 5000ms timeout under concurrent pytest CPU load).
- **Live Chrome Audit (`ws_rg434yr5` at `1366×768`):**
  - Console errors: `0`, Page errors: `0`, HTTP `>=400` responses: `0`.
  - Loaded fonts: `Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`.
  - AI Chat: `docScrollH = 768px`, `composerBottom = 747px` (layout bound from v5.2 preserved), **however** `.indexed-passage-item` rendered **`200`** nodes synchronously in the Source Panel DOM (`03_chat_200passages_1366.png`).
  - Overview (`01_overview_1366.png`): **`14`** rounded Bento cards, **100% PDF format donut** displayed on 1-document workspace, `studio-mini-bento` tiles start at `y = 612px` (clipped at bottom of `768px` viewport), greeting headline `"Good morning, learner."`, `11` topbar nav controls, duplicate AI Orb compared to Chat empty state.
  - Documents (`02_documents_1366.png`): `1` card stretched to `1268px` width leaving large blank lower half of viewport without detail/preview drawer.
  - Landing (`04_landing_1366.png`): Golden `"✨ workshop. · Knowledge without limits."` pill above headline, `"Make knowledge your superpower."` copy, 4 feature pills below 3 CTA buttons, flow diagram pushed near fold.
