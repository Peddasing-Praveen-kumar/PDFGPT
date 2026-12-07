# Verification & Test Report — Workshop AI Haven UI (`feat/workshop-ai-haven`)

All tests and live browser workflows below were executed **after the final code edits** (`DocumentsView.jsx`, `FloatingNav.jsx`, `styles.css`).

---

## 1. Automated Backend Suite (`pytest`)

- **Command:** `cd backend; .\.venv\Scripts\python.exe -m pytest -p no:faulthandler -q`
- **Result:** **`53 passed, 1 warning in 46.77s`** (exit `0`; zero failures, zero skipped tests; single upstream `fastapi.telemetry._api` `DeprecationWarning` regarding `opentelemetry._logs`).

---

## 2. Automated Frontend Suite & Production Build (`vitest` & `vite build`)

- **Vitest Command:** `cd frontend; npm test -- --run`
- **Result:** **`Test Files 12 passed (12), Tests 42 passed (42) in 13.12s`** (exit `0`; zero failures, zero skips).
  - Suites: `App.test.jsx` (`2`), `WorkshopAI.test.jsx` (`6`), `WorkshopAI_v52.test.jsx` (`6`), `WorkshopAI_v60_Phase1`..`Phase6` (`15`), `WorkshopAI_v70_Spatial.test.jsx` (`4`), `WorkshopAI_v80_Spatial.test.jsx` (`4`), `OmegaV6.test.jsx` (`5`).
- **Vite Build Command:** `cd frontend; npm run build`
- **Result:** **`✓ 3330 modules transformed`**, **`✓ built in 13.45s`** (exit `0`, base entry `index-BclWYwoD.js`: **`538.20 kB`** / `167.70 kB` gzip; `index-Dn6WYhzD.css`: `154.61 kB` / `28.55 kB` gzip).

---

## 3. Live Real Chrome Playwright Verification Suites

Executed against live FastAPI (`http://127.0.0.1:8000`) and live Vite dev server (`http://127.0.0.1:5174`) after final edits:

1. **`frontend/e2e/browser_workflow.mjs` (`"status": "PASSED"`, exit `0`, `consoleErrors: 0`, `pageErrors: 0`):**
   - Live Groq RAG verification: `workshop_handout_v1.txt` (`results.csv` + verbatim passage), failed empty PDF error isolation, `workshop_handout_v2.txt` update (`summary.pdf`), ungrounded deadline abstention, SSE `Stream` mode (`Room 312`), multi-doc comparison, `1366×768` bounded chat composer (`viewportH: 768, docScrollH: 768, composerBottom: 752`), and `390×844` mobile layout (`overflow: 0, composerBottom: 815`).
2. **`frontend/e2e/verify_haven.mjs` (`HAVEN_E2E_PASSED`, exit `0`, `0` console/page/network errors):**
   - Verified `introCaptured: true`, self-hosted `Manrope` + `Plus Jakarta Sans` + `JetBrains Mono`, exact Haven palette tokens (`outerBg: rgb(218, 219, 215)`, `shellBg: rgb(234, 234, 229)`, `activeNavBg: rgb(17, 17, 17)`, `stripedBg: rgb(49, 94, 71)`), `railExpandOk: true`, `chartTooltipOk: true`, `studioHubOk: true`, `chatBoundedOk: true`, `darkModeOk: true`, `reducedMotionOk: true`, `webglFallbackOk: true`, and `0px` horizontal overflow across `320×720`, `390×844`, `768×1024`, `1024×768`, `1366×768`, `1440×900`, `1920×1080`.
3. **`frontend/e2e/verify_omega_v6.mjs` (`OMEGA_V6_E2E_PASSED`, exit `0`):**
   - `overviewThreeOrbCanvas: true`, `voiceTutorThreeOrbCanvas: true`, `osDeadlockInteractiveResolved: true`, `tcpHandshakeStepped: true`, `chatModesVisible: true`, `studioTabsVisible: true`, `darkModeRendered: true`, `mobileOverflowOk: true`.
4. **`frontend/e2e/verify_v80_spatial.mjs` (`VERIFICATION_V80_PASSED`, exit `0`):**
   - `webglLoginCanvas: true`, `webglHeroCanvas: true`, `webglFallbackOk: true`, `flickerFree: true`, `0px` horizontal overflow across `320×720`, `375×812`, `390×844`, `768×1024`, `1280×800`, `1366×768`, `1920×1080`.
