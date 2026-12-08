# BROWSER COMPATIBILITY REPORT — PDFGPT

**Execution Environment:** Windows Playwright Runner (`playwright` via `frontend/node_modules`) against live Vite dev server (`127.0.0.1:5174`), live FastAPI (`127.0.0.1:8000`), and isolated recovery E2E harness (`127.0.0.1:8011`).

---

## 1. Engine Coverage Matrix

| Browser Engine | Channel / Binary Status | Overflow (`scrollWidth - clientWidth`) | Console / Page Errors | Verification Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Chromium (Google Chrome)** | Available & Tested (`channel: 'chrome'`) | **`0 px`** | **`0`** | Full UI, Typography, Flyout, Dark Mode, 9 Viewport/Zoom Matrix, Video Walkthrough, Isolated Register/Multi-Doc/Reset E2E (`4/4 Passed`) |
| **Chromium (Microsoft Edge)** | Available & Tested (`channel: 'msedge'`) | **`0 px`** | **`0`** | Clean boot, title verification (`"PDFGPT — Ask Your PDFs Anything."`), layout overflow & pageError check |
| **Firefox (Gecko)** | **Not Installed** in Playwright browser cache | `—` | `—` | Skipped honestly (`Executable doesn't exist at ...\firefox-1572\firefox\firefox.exe`) |
| **WebKit (Safari Engine)** | **Not Installed** in Playwright browser cache | `—` | `—` | Skipped honestly (`Executable doesn't exist at ...\webkit-2388\Playwright.exe`) |

## 2. Responsive Viewport & Zoom Matrix (Measured in Chrome)

| Viewport (`W x H`) | Zoom Level | Horizontal Overflow (`px`) | Status | Screenshot Evidence |
| :--- | :--- | :--- | :--- | :--- |
| `320 x 720` | `100%` | **`0 px`** | Pass | `05_mobile_320x720.png` |
| `390 x 844` | `100%` | **`0 px`** | Pass | `—` |
| `768 x 1024` | `100%` | **`0 px`** | Pass | `06_tablet_768x1024.png` |
| `1024 x 768` | `100%` | **`0 px`** | Pass | `—` |
| `1280 x 720` | `100%` | **`0 px`** | Pass | `08_docs_secondary_rename_ok.png`, `09_password_reset_success.png` |
| `1366 x 768` | `100%` | **`0 px`** | Pass | `—` |
| `1440 x 900` | `125%` | **`0 px`** | Pass | `—` |
| `1440 x 900` | `150%` | **`0 px`** | Pass | `07_zoom_150.png` (`@container shellmain` active) |
| `1920 x 1080` | `100%` | **`0 px`** | Pass | `—` |

## 3. Browser-Specific Rendering Fixes Verified

- **Headless WebGL `MeshPhysicalMaterial` Transmission Bug:** Chromium headless SwiftShader rendered `transmission={0.62}` FBOs as completely transparent pixels over a blank cream box on `LoginView`. Fixed in `StudioHeroScene3D.jsx` (translucent lacquer PBR) and `SpatialCanvasWrapper.jsx` (keeping `<LoginRetroStage />` layered underneath until `FirstFrameSignal` completes).
- **150% CSS Zoom Container Adaptation:** Standard `@media (max-width: ...)` queries still read `1440px` when `style.zoom` / browser page zoom is active. Added `@container shellmain` queries (`<= 980px` & `<= 860px`) in `paper-glass.css` so compact chat layouts & 2x2 KPI grids trigger accurately under high zoom.
