# Deployment Guide — PDFGPT

Production architecture uses a decoupled **Render** Python/FastAPI backend (`render.yaml`) and **Vercel** Vite/React frontend (`vercel.json`).

---

## 1. Backend Deployment (Render — `render.yaml`)

1. **Create a Render Web Service** from this repository (Render automatically detects `render.yaml`).
2. **Prevent `HTTP 502` / OOM Crashes:**
   - The backend loads PyTorch + `sentence-transformers/all-MiniLM-L6-v2` + FAISS, which can exceed 512 MB RSS under upload/indexing spikes if using CUDA PyTorch or multiple workers.
   - `render.yaml` pre-installs **CPU-only PyTorch**, pre-caches `all-MiniLM-L6-v2` at build time, runs **`--workers 1`**, sets `SKIP_EMBEDDER_WARMUP=1`, `TOKENIZERS_PARALLELISM=false`, and `OMP_NUM_THREADS=1`.
   - Recommend **at least Starter / 512 MB–1 GB+ RAM** (use 1 GB+ for sustained concurrent PDF uploads so Cold Start / embedding bursts never trigger OOM `502 Bad Gateway`).
3. **Mount a Persistent Disk** (e.g. `/var/data`) and set:
   - `SQLITE_DB_PATH=/var/data/workshop_ai.db` (configured in `render.yaml`)
   - `AUTH_APPLY_RESET_MIGRATION=true` (enables the additive `auth_password_reset_tokens` migration safely on startup)
4. **Set Environment Variables on Render:**
   - **Required:**
     - `GROQ_API_KEY`: Your Groq API secret key
     - `GROQ_MODEL`: `openai/gpt-oss-20b` (default)
     - `ALLOWED_ORIGINS`: Exact production frontend origin, e.g. `https://your-app.vercel.app` (no trailing slash)
     - `APP_PUBLIC_ORIGIN`: Exact production frontend origin, e.g. `https://your-app.vercel.app`
   - **Cross-Origin Auth Cookies (already in `render.yaml`):**
     - `AUTH_REQUIRED=true`
     - `AUTH_ALLOW_DEMO_LOGIN=false`
     - `AUTH_COOKIE_SECURE=true`
     - `AUTH_COOKIE_SAMESITE=none`
   - **SMTP for Forgot Password / Reset Password:**
     - `SMTP_HOST`: e.g. `smtp.gmail.com` (or Resend / SendGrid / Brevo SMTP host)
     - `SMTP_PORT`: `587`
     - `SMTP_USER`: SMTP username (or Gmail address)
     - `SMTP_PASS`: SMTP password or App Password (never commit to Git)
     - `SMTP_FROM`: Sender address, e.g. `PDFGPT <noreply@yourdomain.com>`
     - `SMTP_SECURITY`: `starttls` (`587`) or `ssl` (`465`)

---

## 2. Frontend Deployment (Vercel — `vercel.json`)

1. Import the GitHub repository in **Vercel** (`vercel.json` is pre-configured for `frontend/` build + `frontend/dist` output + SPA fallback rewrite).
2. Add **Environment Variable** in Vercel Project Settings:
   - `VITE_API_BASE_URL` = `https://your-backend-service.onrender.com` (exact Render URL, **no trailing slash**).
   - Without `VITE_API_BASE_URL`, browser requests to `/api/*` hit Vercel's static SPA host instead of your FastAPI server.
3. Deploy / Redeploy after setting `VITE_API_BASE_URL` (Vite bakes `VITE_*` variables into the bundle at build time).

---

## 3. Post-Deploy End-to-End Verification

1. Check `GET https://your-backend-service.onrender.com/api/health` returns `200 OK` with `"status": "ok"`.
2. Open your Vercel URL: register/login, upload a PDF or TXT via **Upload** or **Paste Notes**, and ask a question in **AI Chat** with citations.
3. Test **Forgot password?** on the Sign In page after configuring `SMTP_*` and `APP_PUBLIC_ORIGIN` on Render.
4. Confirm zero secret leakage: `GROQ_API_KEY` and `SMTP_PASS` live strictly on the Render backend (`frontend/dist` contains zero secrets).
