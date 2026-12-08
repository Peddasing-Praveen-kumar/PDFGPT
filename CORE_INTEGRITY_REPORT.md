# Core Integrity & Protection Report — Workshop AI UILORA PAPER GLASS MAX

**Baseline Reference Commit:** `49eb51f` (and original core lock baseline `5bb90a5`)  
**Active Branch:** `design/workshop-ai-uilora-paper-glass-max`  
**Audit Date:** 2026-12-08

---

## 1. Zero Protected Core Diff Verification

Executed both:
- `git diff --name-only 49eb51f -- backend/ frontend/src/api.js frontend/src/__tests__/ vercel.json render.yaml`
- `git diff --name-only 5bb90a5 -- backend/ frontend/src/api.js frontend/src/__tests__/ vercel.json render.yaml`
- **Command Exit Status:** `0`
- **Modified / Added / Deleted Protected Files:** **0 files** (empty diff output across both baselines)

---

## 2. Verified SHA-256 Baseline Hashes (12-char Prefix, Freshly Verified)

| Prefix SHA-256 | Protected Path |
| :--- | :--- |
| `56CB68DEA747` | `backend/app/__init__.py` |
| `ADE7DA79C421` | `backend/app/auth.py` |
| `4A7930080E2A` | `backend/app/config.py` |
| `0259DA2563BD` | `backend/app/evaluation.py` |
| `11C81ADB1D3D` | `backend/app/generation_studio.py` |
| `7434DD8E166F` | `backend/app/llm.py` |
| `CD5F7A13959A` | `backend/app/main.py` |
| `059370BA6665` | `backend/app/models.py` |
| `E21FCF83323A` | `backend/app/omega_studio.py` |
| `7B863E48259B` | `backend/app/parser.py` |
| `0BCD475847A7` | `backend/app/provider.py` |
| `DC082970F294` | `backend/app/research.py` |
| `42DAC5B448FA` | `backend/app/retrieval.py` |
| `91CD45BE1153` | `backend/app/security.py` |
| `CDE8094F3725` | `backend/app/storage.py` |
| `6A8AE1BF5CB9` | `backend/app/studio.py` |
| `4328A228D642` | `backend/app/vector_store.py` |
| `865E6888F2CA` | `frontend/src/api.js` |
| `9F63607EC51D` | `render.yaml` |
| `3B374B2C1765` | `vercel.json` |

---

## 3. Preserved Functional Contracts & Database Hygiene

- All FastAPI endpoints, Argon2id authentication, SQLite schemas, hybrid FAISS + BM25 + RRF retrieval, SM-2 flashcard scheduling, custom studio quantities (`1–50` quizzes, `1–100` flashcards, `5–30` mind map nodes), voice synthesis/recognition, and isolated `/explorer` (`KnowledgeExplorer` under `body.archive-active`) remain completely untouched.
- Removed the leftover synthetic E2E upload `temp_uilora_notes.txt` (`doc_id = 4bf4381f0cb9`) from `backend/data/workshop_ai.db` (`DELETED_ROWS: 1`), preserving all seeded documents cleanly.
- **Note on Locked Pre-Existing Unit Test:** [`frontend/src/__tests__/WorkshopAI.test.jsx:668`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/__tests__/WorkshopAI.test.jsx#L668) asserts a removed `Summarize key takeaways` Overview Quick-Ask pill removed earlier prior to `49eb51f` to maintain the zero-assistant Overview requirement; left unmodified per Core Lock (`41/42` pass, `11/12` files pass).
- **Rollback Command:** Run `git checkout 49eb51f` (pre-Uilora Paper Glass commit) or `git checkout 5bb90a5`.
