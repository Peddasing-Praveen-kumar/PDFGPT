# Deployment Guide — WorkshopNotes AI OMEGA V6.0

Existing Vercel (`vercel.json`) and Render (`render.yaml`) manifests remain untouched (`SHA-256` verified byte-identical).

---

## 1. Backend Deployment (Render — `render.yaml`)

- **Runtime:** Python 3 with `backend/requirements.txt` (`fastapi`, `uvicorn`, `faiss-cpu`, `sentence-transformers`, `pypdf`, `httpx`, `argon2-cffi`, `python-multipart`).
- **Required Environment Variables:**
  - `GROQ_API_KEY`: Private Groq API secret
  - `GROQ_MODEL`: Default `openai/gpt-oss-20b`
  - `LIGHTWEIGHT_MODE=true` & `ENABLE_CROSS_ENCODER=false`
  - `ALLOWED_ORIGINS`: Exact origin(s) of your Vercel frontend
  - **Production Auth Lock:** Set `AUTH_REQUIRED=true`, `AUTH_ALLOW_DEMO_LOGIN=false`, and `AUTH_COOKIE_SECURE=true`.
- **Storage & Memory:**
  - Set `SQLITE_DB_PATH` onto a mounted persistent disk (e.g., `/var/data/workshop_ai.db`) so documents, analytics, and `study_events` survive deploys.
  - Because PyTorch + `all-MiniLM-L6-v2` + FAISS consumes ~600+ MB RSS, provision at least a **1 GB RAM** tier (Render Starter or above).

---

## 2. Frontend Deployment (Vercel — `vercel.json` / `frontend/vercel.json`)

- **Build Command:** `npm run build` (`dist/` output directory)
- **API Routing:** Configure `VITE_API_BASE_URL` (or same-origin Vercel `/api/*` rewrite for cookie continuity with `SameSite=Lax` HttpOnly auth cookies) pointing to the Render backend URL.
- **Security Guarantee:** Zero API keys are embedded or bundled in `frontend/dist/`.

---

## 3. Post-Deploy Verification

1. Verify `GET /api/health` returns `200 OK` with `"status": "ok"`.
2. Open **API Diagnostics** in the Insights menu and click a probe to verify Groq connectivity.
3. Verify `AUTH_REQUIRED=true` blocks unauthenticated uploads (`401`) and `/api/auth/demo` returns `403 demo_disabled` when demo login is turned off.
