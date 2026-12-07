# Core Protection & File Integrity Report — Workshop AI 7.0

## 1. Core Preservation Strategy

All retrieval, parsing, embedding, prompt engineering, LLM citation verification, deterministic scoring, SM-2 flashcard scheduling, SQLite core tables, and existing API routes were kept **strictly isolated** from frontend 3D spatial work and additive authentication.

---

## 2. SHA-256 File Integrity Audit (`design/workshop-ai-v7-spatial`)

Verified programmatically before edits vs post-verification across all `18` baseline inventory files (`scratch/verify_core_hashes_and_clean_db.py`):

| Protected File | Baseline SHA-256 | Current SHA-256 | Status |
|---|---|---|---|
| `backend/app/__init__.py` | `56CB68DEA7474C409893362331EF42194A61339367B0E5E96B9B66B2641898DF` | `56CB68DEA7474C409893362331EF42194A61339367B0E5E96B9B66B2641898DF` | **Unchanged** |
| `backend/app/config.py` | `4A7930080E2A9E3CAA24CDAA0E532DCBA9C854BFDD3C3A9AFED3396E718C492D` | `4A7930080E2A9E3CAA24CDAA0E532DCBA9C854BFDD3C3A9AFED3396E718C492D` | **Unchanged** |
| `backend/app/evaluation.py` | `0259DA2563BD538D8C4EC965BF33ACB6F69FFD6894DA291644F38D24E74BD4A7` | `0259DA2563BD538D8C4EC965BF33ACB6F69FFD6894DA291644F38D24E74BD4A7` | **Unchanged** |
| `backend/app/llm.py` | `7434DD8E166F85828A18B9E4BD025323D42A8ABBFF1E4ACF1D15806C600E263D` | `7434DD8E166F85828A18B9E4BD025323D42A8ABBFF1E4ACF1D15806C600E263D` | **Unchanged** |
| `backend/app/models.py` | `F81E7196E2D1902C502DA0322BE1BF0598E1F73DCD0A8613FFAE0F672C5F3549` | `F81E7196E2D1902C502DA0322BE1BF0598E1F73DCD0A8613FFAE0F672C5F3549` | **Unchanged** |
| `backend/app/parser.py` | `7B863E48259BB23DCEDC392EC252A1C4DA180D85A8F14AA06949C3507B77D615` | `7B863E48259BB23DCEDC392EC252A1C4DA180D85A8F14AA06949C3507B77D615` | **Unchanged** |
| `backend/app/provider.py` | `0BCD475847A73E9DC6922400C7DBBBCCF886A322E8C378E126CC946974F58786` | `0BCD475847A73E9DC6922400C7DBBBCCF886A322E8C378E126CC946974F58786` | **Unchanged** |
| `backend/app/research.py` | `DC082970F294C30818CC7B3E920D87B5D59414D58F67A179BDC1E3E3CE5DC82A` | `DC082970F294C30818CC7B3E920D87B5D59414D58F67A179BDC1E3E3CE5DC82A` | **Unchanged** |
| `backend/app/retrieval.py` | `42DAC5B448FA423D7FEC29CF3191519EE5682CD534D9911C2C3C596CD58B007F` | `42DAC5B448FA423D7FEC29CF3191519EE5682CD534D9911C2C3C596CD58B007F` | **Unchanged** |
| `backend/app/security.py` | `91CD45BE1153B4172D3501E079947417EDE122E97C864A4D841E4E666B1D6531` | `91CD45BE1153B4172D3501E079947417EDE122E97C864A4D841E4E666B1D6531` | **Unchanged** |
| `backend/app/storage.py` | `CDE8094F3725F6E3109B22FD8576163BD417BF3AF0F930D7067316CB21F9F066` | `CDE8094F3725F6E3109B22FD8576163BD417BF3AF0F930D7067316CB21F9F066` | **Unchanged** |
| `backend/app/studio.py` | `6A8AE1BF5CB980AB74BCAF523CE64A199CF495CF455D9C53B46E29A36AF98782` | `6A8AE1BF5CB980AB74BCAF523CE64A199CF495CF455D9C53B46E29A36AF98782` | **Unchanged** |
| `backend/app/vector_store.py` | `4328A228D642987AD2015654962AAFB980B2294F12395E3401F0C108D20B39F5` | `4328A228D642987AD2015654962AAFB980B2294F12395E3401F0C108D20B39F5` | **Unchanged** |
| `frontend/package.json` | `A16479E08036157FD9CC9517DD331D4E5E3B4062478F76B09E649DAA0F59B41E` | `A16479E08036157FD9CC9517DD331D4E5E3B4062478F76B09E649DAA0F59B41E` | **Unchanged** |
| `render.yaml` | `9F63607EC51D7862A6C12690241D15ED58C6986A7CA3FD619C8331CA5BF25DDA` | `9F63607EC51D7862A6C12690241D15ED58C6986A7CA3FD619C8331CA5BF25DDA` | **Unchanged** |
| `vercel.json` | `3B374B2C1765DD0A73DDEB431B47C6C5C2FFA3696BDE9BAF8B5EC2EA60C4579F` | `3B374B2C1765DD0A73DDEB431B47C6C5C2FFA3696BDE9BAF8B5EC2EA60C4579F` | **Unchanged** |

### Documented Additive Authentication Surface
- **New Standalone File:** [`backend/app/auth.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/auth.py) (Argon2id hashing, opaque sessions, CSRF verification, `auth_users`/`auth_sessions`/`workspace_owners` additive migration, rate limiting).
- **Modified (`backend/app/main.py` -> `3418EBCC...`):** Mounted `/api/auth/*` endpoints and workspace ownership middleware + soft `health.features` metadata without altering any RAG/Studio prompt, response schema, or retrieval flow.
- **Modified (`backend/requirements.txt` -> `74A48801...`):** Added `argon2-cffi>=23.1.0`.

---

## 3. Preserved User Data & Regression Gates Verified

- **SQLite User Records (`backend/data/workshop_ai.db`):** Preserved `ws_zldo5vp9` (`WEEk-8(Linear-D4).pdf`, `3` pages) and `ws_rg434yr5` (`CN Lab Manual (1) (2).pdf`, `54` pages) alongside newly registered local user accounts (`SCHEMA_VERSION` remained `2`; `AUTH_SCHEMA_VERSION = 1`).
- **Live Groq RAG Gates Verified in Real Chrome:**
  - `WEEk-8(Linear-D4).pdf` (`ws_zldo5vp9`): `"How are missing horsepower values removed?"` -> grounded answer containing `df.dropna` + `horsepower` + verified citation.
  - `workshop_handout_v1.txt`: `"Which file do I hand in after the second exercise?"` -> verified `results.csv` + citation inside fresh authenticated student session.
