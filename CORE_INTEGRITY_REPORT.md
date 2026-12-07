# Protected Core Integrity Report — Workshop AI Ember 3D Edition

**Checkpoint Commit:** `d2366b9` -> **Branch:** `design/workshop-ai-ember-3d`  
**Verification Command:** `git diff d2366b9 --stat -- backend/ vercel.json render.yaml frontend/src/api.js` (empty output) and SHA-256 comparison against `ember_baseline_manifest.json` (`TOTAL_CHECKED=21`, **`MISMATCHES=0`**).

---

## 1. Protected File Hash Verification Table (`0 / 21` Mismatches)

| File | Verified SHA-256 (Baseline == Current) | Status |
| :--- | :--- | :---: |
| `backend/app/__init__.py` | `56CB68DEA7474C409893362331EF42194A61339367B0E5E96B9B66B2641898DF` | Match |
| `backend/app/auth.py` | `ADE7DA79C421C76E6B4B81823D46DECB03CB432A7D180F9FFC2F9B077A3E9FB7` | Match |
| `backend/app/config.py` | `4A7930080E2A9E3CAA24CDAA0E532DCBA9C854BFDD3C3A9AFED3396E718C492D` | Match |
| `backend/app/evaluation.py` | `0259DA2563BD538D8C4EC965BF33ACB6F69FFD6894DA291644F38D24E74BD4A7` | Match |
| `backend/app/generation_studio.py` | `11C81ADB1D3D23BB963F8FB781201E1163877E22CE4537B5B5EB3055F37F9FA3` | Match |
| `backend/app/llm.py` | `7434DD8E166F85828A18B9E4BD025323D42A8ABBFF1E4ACF1D15806C600E263D` | Match |
| `backend/app/main.py` | `CD5F7A13959A000211DCA0D11C0A95334013950B23739F28914612B0B57C605B` | Match |
| `backend/app/models.py` | `059370BA6665B22B911358AC099CA413B88A724D61F9BCD59DC548BCA7EB3E7C` | Match |
| `backend/app/omega_studio.py` | `E21FCF83323A4B6DCCBDB4DFA0D8FBA16E3A50156628D24EA969DCFD6018BFF2` | Match |
| `backend/app/parser.py` | `7B863E48259BB23DCEDC392EC252A1C4DA180D85A8F14AA06949C3507B77D615` | Match |
| `backend/app/provider.py` | `0BCD475847A73E9DC6922400C7DBBBCCF886A322E8C378E126CC946974F58786` | Match |
| `backend/app/research.py` | `DC082970F294C30818CC7B3E920D87B5D59414D58F67A179BDC1E3E3CE5DC82A` | Match |
| `backend/app/retrieval.py` | `42DAC5B448FA423D7FEC29CF3191519EE5682CD534D9911C2C3C596CD58B007F` | Match |
| `backend/app/security.py` | `91CD45BE1153B4172D3501E079947417EDE122E97C864A4D841E4E666B1D6531` | Match |
| `backend/app/storage.py` | `CDE8094F3725F6E3109B22FD8576163BD417BF3AF0F930D7067316CB21F9F066` | Match |
| `backend/app/studio.py` | `6A8AE1BF5CB980AB74BCAF523CE64A199CF495CF455D9C53B46E29A36AF98782` | Match |
| `backend/app/vector_store.py` | `4328A228D642987AD2015654962AAFB980B2294F12395E3401F0C108D20B39F5` | Match |
| `backend/requirements.txt` | `74A48801B84A2F32A06E70DB1235445F47C0D66FA2B35899A9EFC38C94C8E213` | Match |
| `vercel.json` | `3B374B2C1765DD0A73DDEB431B47C6C5C2FFA3696BDE9BAF8B5EC2EA60C4579F` | Match |
| `render.yaml` | `9F63607EC51D7862A6C12690241D15ED58C6986A7CA3FD619C8331CA5BF25DDA` | Match |
| `frontend/src/api.js` | `865E6888F2CA7DEACB4DB7A21DA27D6E9B6527AF4DA6DD2C26A81DFB5463F4E3` | Match |

---

## 2. Database & Rollback Protection

- **Student Accounts Verified in SQLite (`backend/data/workshop_ai.db`):** `aarav@student.edu`, `meera@student.edu`, `24501a05h5@pvpsit.ac.in`, `24510a05h9@pvpsit.ac.in`.
- **Documents Preserved:** Existing handouts (`WEEk-8(Linear-D4).pdf`, `CN Lab Manual (1) (2).pdf`, `CN Lab Manual (1).pdf`, `workshop_handout_v1.txt`) preserved; synthetic `ws_e2e%` E2E test rows cleaned (`documents: 4`, `conversations: 6`, `messages: 40`, `study_events: 20`).
- **Safe Git Rollback:**
  ```bash
  git checkout d2366b9
  ```
