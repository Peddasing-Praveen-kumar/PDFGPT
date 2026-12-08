# Browser & Test Verification Report — Workshop AI UILORA PAPER GLASS MAX

**Branch:** `design/workshop-ai-uilora-paper-glass-max`  
**Live Dev Endpoints:** `http://127.0.0.1:5174` (Vite HMR + `@tailwindcss/vite`) + `http://127.0.0.1:8000` (FastAPI)

---

## 1. Automated Verification Results (Post-Final-Edit Runs)

| Suite | Command | Final Observed Result | Scope & Exact Details |
| :--- | :--- | :--- | :--- |
| Backend Pytest | `cd backend; .\.venv\Scripts\python.exe -m pytest -p no:faulthandler -q` (`BypassSandbox: true`) | **53 passed**, 1 OpenTelemetry deprecation warning (`Exit 0`, `95.28s`) | All 13 backend test files passed; run outside Windows sandbox due to native `faiss` `_swigfaiss` DLL initialization ACL restriction inside sandbox |
| Frontend Build | `cd frontend; npm run build` | **Exit 0**, `3363` modules in `14.58s` | `index-Bm3UWFnk.css` (`321.30 kB` / `57.79 kB` gzip), `index-B5KIRZ8s.js` (`607.52 kB` / `190.85 kB` gzip); `Fredoka` (`400–700`) and `Gochi Hand` (`400`) `.woff`/`.woff2` bundled locally |
| Frontend Unit & Integration (Vitest) | `cd frontend; npm test -- --run` (isolated run) | **41 passed / 1 failed** (`11 / 12` test files passed, `18.69s`) | Only failing case: [`WorkshopAI.test.jsx:668`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/__tests__/WorkshopAI.test.jsx#L668) asserting the legacy Overview quick-ask `Summarize key takeaways` pill removed prior to `49eb51f`; test file unmodified per Core Lock. Harmless sandbox `EPERM` notice for `C:\Users\pedda\package.json` printed at startup |
| Uilora Paper Glass Playwright E2E | `cd frontend; node e2e/verify_uilora_paper_glass.mjs` | **Exit 0** (`1m43s`) | `0` console errors, `0` page errors, `0` HTTP >= 500 responses; verified `Fredoka` (`400/600/700`) & `Gochi Hand` loaded, `HybridCard` (`3px solid`, `3px 3px 0px`, `blur(24px)`), draggable `Sticker` (`dragged: true`), `.pg-environment.bg-dots` + blue/pink blobs, active `DoodleButton` (`rgb(0,0,0)` / `rgb(250,204,21)`), Live Toolbar Search (`siblingJumpPx: 0`), Studio Hub (`10` cards), Flashcards banner collapse (`242 -> 237`), MindMap (`nodeCount: 8`), Visual Lesson (`transportVisible: true`), Quiz submission, live Chat Q&A (`chatLatencyMs: 2925`, `multiTurnAnswered: true`, `renderedTables: 1`, `openai/gpt-oss-120b` switched cleanly via Model Popover while `openai/gpt-oss-20b` cooled from upstream `429`), SourcePanel (`expandedWidth: 356`, `compactSlideOverWidth: 370`, `zeroOverlapWithChat: true`, `citationActive: true`), Analytics (`barCountBefore: 3`, `areaCountAfter: 2`, `pieSlices: 1`), Dark Mode (`rgb(15, 23, 42)`), `Essential` mode (`toolbarBackdrop: "none"`), `--disable-webgl` + `reducedMotion: reduce`, mobile drawer Escape close (`visibleInViewport: true`, `closedOnEscape: true`), `/explorer` isolation (`hasArchiveActive: true`) |
| Knowledge Explorer Route E2E | `cd frontend; node e2e/verify_cinematic_archive.mjs` | **Exit 0 (`ARCHIVE_E2E_PASSED`, `1m3s`)** | 21-card Fibonacci sphere, `#FAF4EC` warm gallery, `dx: 0, dy: 0`, `11/11` viewports zero overflow, `reducedMotionOk: true` |
| Omega V6 Studio E2E | `cd frontend; node e2e/verify_omega_v6.mjs` | **Exit 0 (`OMEGA_V6_E2E_PASSED`, `32s`)** | `overviewOrbRemoved: true`, `voiceTutorThreeOrbCanvas: true`, `osDeadlockInteractiveResolved: true`, `tcpHandshakeStepped: true`, `chatModesVisible: true`, `studioTabsVisible: true`, `darkModeRendered: true`, `mobileOverflowOk: true` |

---

## 2. Responsive Zero-Overflow Matrix (`scrollWidth === clientWidth`)

Verified live after the final code edit across all 7 Uilora Paper Glass viewports (plus 4 extra viewports in `verify_cinematic_archive.mjs`):
- `320x720` -> `scrollWidth: 320, clientWidth: 320`
- `390x844` -> `scrollWidth: 390, clientWidth: 390`
- `768x1024` -> `scrollWidth: 768, clientWidth: 768` (`compactSlideOverWidth: 370`)
- `1024x768` -> `scrollWidth: 1024, clientWidth: 1024`
- `1366x768` -> `scrollWidth: 1366, clientWidth: 1366`
- `1440x900` -> `scrollWidth: 1440, clientWidth: 1440`
- `1920x1080` -> `scrollWidth: 1920, clientWidth: 1920`

---

## 3. Recorded Video & Screenshot Artifacts

- Uilora Paper Glass Walkthrough (`.webm`): [`page@62bb40fffba58e534fc0873fcd82fef7.webm`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/recordings/uilora/page@62bb40fffba58e534fc0873fcd82fef7.webm)
- Knowledge Explorer Route Recording (`.webm`): [`page@5335cd71cb3cadd4be338830ce4bdb29.webm`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/recordings/cinematic_archive/page@5335cd71cb3cadd4be338830ce4bdb29.webm)
- After Screenshots (19 PNGs covering Login, Overview, Studio Hub, Flashcards, MindMap, Lessons, Quiz, Chat, Docs, Analytics, Dark Mode, Settings, `320px`, & `390px` Drawer): [`screenshots/uilora_after/`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/uilora_after/)
- Baseline Before Archive (`49eb51f`): [`screenshots/uilora_before/`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/uilora_before/)
