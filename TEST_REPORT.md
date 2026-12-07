# Verification & Test Report — Workshop AI 7.0 (`design/workshop-ai-v7-spatial`)

## 1. Automated Backend Regression + Security Suite (`pytest`)

Executed after final edits & DB cleanup (`OMP_NUM_THREADS=1`, `KMP_DUPLICATE_LIB_OK=TRUE`, `-s -p no:faulthandler -q`):
- **Result:** **`43 passed, 1 warning in 58.37s`** (exit `0`; single warning is upstream `fastapi.telemetry._api` `DeprecationWarning` regarding `opentelemetry._logs`).
- **Suites Passed (`12` test modules):**
  - Core & prior feature suites (`39` tests): `test_api.py`, `test_parser.py`, `test_vector_store.py`, `test_real_embeddings.py`, `test_llm_citations.py`, `test_workshop_ai_v3.py`, `test_workshop_ai_v52.py`, `test_phase1_provider_reliability.py`, `test_phase2_rag_accuracy.py`, `test_phase4_whisper_voice.py`, `test_phase5_studio_upgrades.py`, `test_phase6_public_research.py`.
  - **New v7.0 Auth & Isolation Suite (`backend/tests/test_phase7_auth_security.py`, `4` multi-scenario tests):**
    1. Argon2id `$argon2id$` hashing verification, timing-equalized rejection of wrong/arbitrary passwords (`401`), production lock on `/api/auth/demo` (`403 demo_disabled`).
    2. Production `AUTH_REQUIRED=true` fail-closed blocking (`401`) across private routes while Render `/api/health` stays `200 OK` with zero document leakage.
    3. Strict cross-student isolation (`403` across `/api/documents`, `/api/conversations`, `/api/quiz/attempts`, `/api/flashcards`, `/api/recovery`, `/api/analytics`) & protection of pre-existing unowned `ws_zldo5vp9` (`403` without explicit `/api/auth/claim-workspace`).
    4. `X-CSRF-Token` validation (`403 csrf_failed`), logout session revocation (`401`), expired session cleanup (`401 session_expired`), and brute-force rate limiting (`429 auth_rate_limited`).

---

## 2. Automated Frontend Suite & Production Build (`vitest` & `vite build`)

Executed after the final `styles.css` edit (`npm test -- --run` and `npm run build`):
- **Vitest Result:** **`Test Files 10 passed (10), Tests 33 passed (33) in 14.70s`** (exit `0`).
  - Existing regression files (`29` tests): `App.test.jsx` (`2`), `WorkshopAI.test.jsx` (`6`), `WorkshopAI_v52.test.jsx` (`6`), `WorkshopAI_v60_Phase1.test.jsx` (`2`), `WorkshopAI_v60_Phase2.test.jsx` (`4`), `WorkshopAI_v60_Phase3.test.jsx` (`3`), `WorkshopAI_v60_Phase4.test.jsx` (`2`), `WorkshopAI_v60_Phase5.test.jsx` (`3`), `WorkshopAI_v60_Phase6.test.jsx` (`1`).
  - **New v7.0 Spatial & Auth Suite (`frontend/src/__tests__/WorkshopAI_v70_Spatial.test.jsx`, `4` tests):** `LoginView` 3D cube + Show/Hide password + `401` notice + production demo hiding; 2-sided 3D Flashcards rapid clicks + `Space` flip + `Essential` flat fallback; Concept Lab WebGL-unavailable SVG fallback; end-to-end `App` Login -> Aarav Dashboard (`Revise Deadlock`) -> Graphics Quality `immersive` switch -> Sign Out.
- **Vite Build Result:** Built `2747` modules in **`15.23s`** with zero CSS syntax warnings.

---

## 3. Live Real-Chrome Playwright E2E Verification (`verify_v70_spatial.mjs`)

Executed against live Vite (`http://127.0.0.1:5173`) and live FastAPI (`http://127.0.0.1:8000`) (`Duration: 34s`, exit `0`):
- **Auth & Isolation Live Flow:** Registered `v7e2e_*` student in browser UI -> verified `newStudentGreeting: "Good morning, E2E Student."` and `newStudentDocCount: 0` (existing `ws_zldo5vp9`/`ws_rg434yr5` isolated), verified `topbarSingleRowDesktop: true`, switched `data-graphics="immersive"`, signed out -> wrong password rejected cleanly (`"Invalid email or password."`, generating the single expected `401` console log), signed back in cleanly.
- **Live Groq & Regression Checks:**
  - Uploaded `samples/workshop_handout_v1.txt` inside new authenticated workspace -> live `/api/chat` returned `results.csv` + verified citation (`v1LiveChatAnswerHasResultsCsv: true`).
  - `ws_zldo5vp9` (`WEEk-8(Linear-D4).pdf`): `"How are missing horsepower values removed?"` -> verified `df.dropna` + `horsepower` + citation (`week8DropnaVerified: true`).
- **3D Visual & Computed Style Verification:**
  - `cubeFaceCount: 6`, `fontsLoaded: { outfit: true, plusJakartaSans: true, jetBrainsMono: true }`.
  - Flashcards 3D front (`07`), mid-flip ~190ms (`08`), and back (`09`): `perspective: "1200px"`, `frontBackface: "hidden"`, `backBackface: "hidden"`, `backOpacity: "1"`, `backBg: "rgb(245, 236, 253)"`, zero text mirroring, `flashcardStillFlippedAfterEvenClicks: true`.
  - Concept Lab WebGL fallback verified (`conceptLabFallbackVisible: true`); reduced-motion media emulation verified (`reducedMotionAttr: "true"`).
- **7-Viewport Responsive Overflow Check (`0px` overflow across all viewports for both Login & Overview):**
  - `320×720`: Login `0px`, Overview `0px`
  - `390×844`: Login `0px`, Overview `0px`
  - `768×1024`: Login `0px`, Overview `0px`
  - `1024×768`: Login `0px`, Overview `0px`
  - `1366×768`: Login `0px`, Overview `0px`
  - `1440×900`: Login `0px`, Overview `0px`
  - `1920×1080`: Login `0px`, Overview `0px`
- Zero uncaught `pageErrors`, zero unexpected HTTP errors (`failedHttp: []`).

---

## 4. Protected Core Hash & DB Check

- `verify_core_hashes_and_clean_db.py`: confirmed **`16/18`** baseline core/config files bit-identical (`CORE_PROTECTION_REPORT.md`), purged only `v7e2e_*` synthetic rows, and preserved user documents (`WEEk-8(Linear-D4).pdf`, `CN Lab Manual (1) (2).pdf`) and active student records cleanly.
