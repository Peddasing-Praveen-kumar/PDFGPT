# Workshop AI 8.0 — Security & Core Protection Verification Report

---

## 1. Protected Core Hash Verification (`baseline_hashes_v8.json`)

Every non-UI backend RAG module, embedding store, security sanitizer, parser, auth subsystem, deployment manifest, and existing SQLite persistence layer was hashed before edits (`baseline_hashes_v8.json`) and re-verified after all Workshop AI 8.0 implementation changes:

| Protected File | Hash Match vs Baseline | Modification Status |
|---|---|---|
| `backend/app/auth.py` | **MATCH (`True`)** | Untouched (Argon2id auth & workspace ownership preserved) |
| `backend/app/config.py` | **MATCH (`True`)** | Untouched |
| `backend/app/evaluation.py` | **MATCH (`True`)** | Untouched (`54`-case benchmark intact) |
| `backend/app/llm.py` | **MATCH (`True`)** | Untouched (Groq client & citation verification intact) |
| `backend/app/parser.py` | **MATCH (`True`)** | Untouched |
| `backend/app/provider.py` | **MATCH (`True`)** | Untouched |
| `backend/app/research.py` | **MATCH (`True`)** | Untouched |
| `backend/app/retrieval.py` | **MATCH (`True`)** | Untouched |
| `backend/app/security.py` | **MATCH (`True`)** | Untouched |
| `backend/app/storage.py` | **MATCH (`True`)** | Untouched (`quiz_store`, `flashcards`, `documents`, `users` tables intact) |
| `backend/app/studio.py` | **MATCH (`True`)** | Untouched (default studio signatures preserved) |
| `backend/app/vector_store.py` | **MATCH (`True`)** | Untouched |
| `backend/requirements.txt` | **MATCH (`True`)** | Untouched |
| `vercel.json`, `render.yaml` | **MATCH (`True`)** | Untouched |

Only [`backend/app/models.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/models.py) and [`backend/app/main.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/main.py) were extended backward-compatibly alongside additive module [`backend/app/generation_studio.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/generation_studio.py).

---

## 2. Database & Session Isolation Integrity

- **Backup Saved:** Out-of-tree pre-upgrade SQLite backup preserved in conversation scratch storage (`workshop_ai_v70_backup.db`).
- **Existing Student & Local Workspaces Preserved:** User accounts (`24501a05h5@pvpsit.ac.in`, `24510a05h9@pvpsit.ac.in`, demo `aarav@student.edu`, `meera@student.edu`) and pre-existing document workspaces (`ws_zldo5vp9`, `ws_rg434yr5`) remain completely intact cleanly cleaned of synthetic Playwright E2E rows (`ws_e2e_%`).
- **Exam Mode Key Security:** `QuizGenerateResponse` transmits `QuizPublicQuestion` objects only; `correct_answer`, `correct_answers`, and `explanation` remain server-side in SQLite `quiz_store` until `POST /api/quiz/submit`.
- **Job Authorization:** Progressive `GenerationJobManager` jobs verify `X-Workspace-Id` scope on `GET /api/generation/jobs/{id}` and `POST /api/generation/jobs/{id}/cancel`, returning `404` across workspace boundaries.
