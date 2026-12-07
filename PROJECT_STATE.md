# Project State — Workshop AI Haven Transformation

- **Git Branch:** `feat/workshop-ai-haven`
- **Base Checkpoint Commit:** `d7b83bb`

---

## Protected Core Backend & Config Integrity (Byte-Identical SHA-256 Parity)

All 18 protected backend modules & deployment manifests remain completely unmodified vs checkpoint `d7b83bb` (`0/18` hash mismatches, empty `git diff d7b83bb --stat -- backend/ vercel.json render.yaml`):

| File | Verified SHA-256 |
| :--- | :--- |
| `backend/app/auth.py` | `ade7da79c421c76e6b4b81823d46decb03cb432a7d180f9ffc2f9b077a3e9fb7` |
| `backend/app/config.py` | `4a7930080e2a9e3caa24cdaa0e532dcba9c854bfdd3c3a9afed3396e718c492d` |
| `backend/app/evaluation.py` | `0259da2563bd538d8c4ec965bf33acb6f69ffd6894da291644f38d24e74bd4a7` |
| `backend/app/llm.py` | `7434dd8e166f85828a18b9e4bd025323d42a8abbff1e4acf1d15806c600e263d` |
| `backend/app/main.py` | `cd5f7a13959a000211dca0d11c0a95334013950b23739f28914612b0b57c605b` |
| `backend/app/models.py` | `059370ba6665b22b911358ac099ca413b88a724d61f9bcd59dc548bca7eb3e7c` |
| `backend/app/omega_studio.py` | `e21fcf83323a4b6dccbdb4dfa0d8fba16e3a50156628d24ea969dcfd6018bff2` |
| `backend/app/parser.py` | `7b863e48259bb23dcedc392ec252a1c4da180d85a8f14aa06949c3507b77d615` |
| `backend/app/provider.py` | `0bcd475847a73e9dc6922400c7dbbbccf886a322e8c378e126cc946974f58786` |
| `backend/app/research.py` | `dc082970f294c30818cc7b3e920d87b5d59414d58f67a179bdc1e3e3ce5dc82a` |
| `backend/app/retrieval.py` | `42dac5b448fa423d7fec29cf3191519ee5682cd534d9911c2c3c596cd58b007f` |
| `backend/app/security.py` | `91cd45be1153b4172d3501e079947417ede122e97c864a4d841e4e666b1d6531` |
| `backend/app/storage.py` | `cde8094f3725f6e3109b22fd8576163bd417bf3af0f930d7067316cb21f9f066` |
| `backend/app/studio.py` | `6a8ae1bf5cb980ab74bcaf523ce64a199cf495cf455d9c53b46e29a36af98782` |
| `backend/app/vector_store.py` | `4328a228d642987ad2015654962aafb980b2294f12395e3401f0c108d20b39f5` |
| `backend/requirements.txt` | `74a48801b84a2f32a06e70db1235445f47c0d66fa2b35899a9efc38c94c8e213` |
| `vercel.json` | `3b374b2c1765dd0a73ddeb431b47c6c5c2ffa3696bde9baf8b5ec2ea60c4579f` |
| `render.yaml` | `9f63607ec51d7862a6c12690241d15ed58c6986a7ca3fd619c8331ca5bf25dda` |

---

## SQLite Persistence Preservation (`backend/data/workshop_ai.db`)

- Preserved registered student accounts verified directly in `auth_users`: `aarav@student.edu` (`Aarav`), `meera@student.edu` (`Meera`), `24501a05h5@pvpsit.ac.in` (`Praveen`), `24510a05h9@pvpsit.ac.in` (`Praveen`).
- Preserved real workspaces & uploaded documents (`ws_zldo5vp9`: `WEEk-8(Linear-D4).pdf`, `ws_rg434yr5`: `CN Lab Manual (1) (2).pdf`, `ws_u_b7b01e339b1d`: `CN Lab Manual (1) (2).pdf`, `ws_u_e85cc2565a42`: `CN Lab Manual (1).pdf`, `ws_ui_v51_1796475839549`, `verify_v3_run`).
- Synthetic E2E test rows (`ws_e2e%`) removed cleanly after Playwright runs (`documents: 6`, `conversations: 12`, `messages: 68`, `study_events: 34`).
