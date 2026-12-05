# Chat with Your Workshop Notes

A full-stack RAG web application built for students who missed part of a workshop. Upload a text-based PDF or TXT handout (or paste notes), ask questions in your own words, and verify every answer against clickable verbatim citations from the active handout.

## Tech Stack

- **Frontend:** React.js (Vite) — deployable to **Vercel**
- **Backend:** Python (FastAPI + Uvicorn) — deployable to **Render**
- **Embeddings:** Hugging Face `sentence-transformers/all-MiniLM-L6-v2`
- **Vector Search:** FAISS (`faiss-cpu`, `IndexFlatIP` cosine similarity)
- **Answer Generation:** Groq API (configurable model ID, default `openai/gpt-oss-20b`)

## Project Structure

- `backend/` — FastAPI app, PDF/TXT passage parser, FAISS vector store, Groq client with strict citation verification, and `pytest` suite
- `frontend/` — React UI (desktop split view + mobile inline source cards under answers) and Vitest suite
- `samples/` — Clearly labeled demo handouts (`workshop_handout_v1.txt`, `workshop_handout_v2.txt`, `workshop_handout_v1.pdf`)
- `.env.example` & `backend/.env.example` — Environment templates with empty `GROQ_API_KEY=`
- `render.yaml` — Render deployment spec for the Python backend
- `vercel.json` & `frontend/vercel.json` — Vercel deployment configs for the React frontend

## Environment Setup (`GROQ_API_KEY`)

`GROQ_API_KEY` is read **only on the Python backend** (never in React).

1. Copy `.env.example` to `.env` in the project root (or `backend/.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Add your Groq API key inside `.env`:
   ```env
   GROQ_API_KEY=your_groq_api_key_here
   GROQ_MODEL=openai/gpt-oss-20b
   ```

## Local Development (Windows PowerShell)

### 1. Start the Python Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

*(If creating the environment from scratch: `python -m venv .venv`, activate it, and run `pip install -r requirements.txt`.)*

### 2. Start the React Frontend (in a second PowerShell window)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://127.0.0.1:8000` automatically.

## Running Automated Tests

**Backend (`pytest`):**
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

**Frontend (`vitest`):**
```powershell
cd frontend
npm test
```

## Deployment (Render + Vercel)

1. **Render (Python Backend):**
   - Connect this repository to Render using `render.yaml` (`rootDir: backend`).
   - Add `GROQ_API_KEY` in the Render dashboard environment variables.
   - Set `ALLOWED_ORIGINS` to your deployed Vercel frontend URL.
2. **Vercel (React Frontend):**
   - Import the repository in Vercel (`vercel.json` builds `frontend/` cleanly, or set Root Directory to `frontend`).
   - Add `VITE_API_BASE_URL` pointing to your Render backend URL (e.g., `https://workshop-notes-api.onrender.com`). Do **not** add `GROQ_API_KEY` to Vercel.
