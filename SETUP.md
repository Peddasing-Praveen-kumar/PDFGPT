# Local Development Setup — WorkshopNotes AI OMEGA V6.0

## Prerequisites

- **Python:** 3.11+ (tested on Python `3.14.6` in `backend/.venv`)
- **Node.js:** 20+ with `npm`
- **Groq API Key:** Obtain from [Groq Console](https://console.groq.com) (stored strictly in root or backend `.env`, never in `frontend/`).

---

## 1. Environment Configuration

```powershell
Copy-Item .env.example .env
```

Set `GROQ_API_KEY` inside `.env` (or `backend/.env`):
```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=openai/gpt-oss-20b
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

---

## 2. Backend Server (`http://127.0.0.1:8000`)

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

If setting up a fresh virtual environment:
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
```

---

## 3. Frontend Dev Server (`http://127.0.0.1:5173`)

```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

---

## 4. Running Automated Tests & Browser Checks

```powershell
# Backend Pytest (53 tests across baseline + OMEGA V6.0)
cd backend
.\.venv\Scripts\python.exe -m pytest -p no:faulthandler -q

# Frontend Vitest (42 tests across 12 files) & Production Build
cd frontend
npm test -- --run
npm run build

# Live Chromium Playwright E2E Checks (with backend + Vite running)
node e2e/verify_omega_v6.mjs
node e2e/verify_v80_spatial.mjs
node e2e/browser_workflow.mjs
```
