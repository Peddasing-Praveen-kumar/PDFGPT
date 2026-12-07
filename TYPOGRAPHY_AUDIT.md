# Typography Audit — Workshop AI Ember Edition

## 1. Local WOFF2 Asset Hosting (`frontend/src/main.jsx`)

Replaced prior decorative/mixed fonts with licensed locally hosted packages (eliminating external Google Fonts CDN latency and unnecessary weights):
- **`@fontsource-variable/space-grotesk/wght.css`** (`5.3.1`) — variable weights `300..700` for Display headlines, Login title, Brand wordmark, Section titles, Large tabular KPIs (`dist/assets/space-grotesk-latin-wght-normal-BhU9QXUp.woff2`, `22.29 kB`).
- **`@fontsource-variable/geist/wght.css`** (`5.3.1`) — variable weights `100..900` for Navigation, Body text, AI chat answers (`line-height: 1.65`), Buttons, Forms, Document cards (`dist/assets/geist-latin-wght-normal-BgDaEnEv.woff2`, `29.40 kB`).
- **`@fontsource/jetbrains-mono/latin-400.css`** (`5.3.0`) — single-weight monospace for code blocks, model IDs, API diagnostics, and numeric metadata (`dist/assets/jetbrains-mono-latin-400-normal-V6pRDFza.woff2`, `21.17 kB`).

---

## 2. Scale & Indic Fallbacks (`frontend/src/styles/tokens.css`)

- **Fluid Scale Tokens:**
  - `--text-hero`: `clamp(2.625rem, 4.5vw, 4.5rem)` (`42px–72px`)
  - `--text-login`: `clamp(2.125rem, 3.2vw, 3.125rem)` (`34px–50px`)
  - `--text-page`: `clamp(1.625rem, 2vw, 2.1875rem)` (`26px–35px`)
  - `--text-stat`: `clamp(2rem, 2.4vw, 2.75rem)` (`32px–44px`, `tabular-nums`)
  - `--text-body`: `0.96875rem` (`15.5px`–`16px` in prose)
- **Regional Script Fallbacks Preserved:** `'Noto Sans Telugu'`, `'Noto Sans Devanagari'`, `'Nirmala UI'` across display and interface stacks.

---

## 3. Live Chromium Font Verification (`EMBER_DESIGN_AUDIT`)

Verified directly in headless Chromium at `1366×768` via `document.fonts`:
- **Loaded Font Faces:** `Space Grotesk Variable (loaded)`, `Geist Variable (loaded)`, `JetBrains Mono (loaded)`.
- **Computed `h1` Stack:** `"Space Grotesk Variable", "Space Grotesk", "Geist Variable", Geist, ...` (`spaceGroteskLoaded: true`).
- **Computed `body` Stack:** `"Geist Variable", Geist, "Noto Sans Telugu", "Noto Sans Devanagari", "Nirmala UI", ...` (`geistLoaded: true`, `jetbrainsLoaded: true`).
- **Zero Legacy `'Outfit'` / `'Plus Jakarta'` Declarations:** Cleared remaining `'Outfit'` and `'Plus Jakarta Sans'` font rules across `.md-heading`, `.diag-value`, `MindMapView.jsx`, and `SpatialLab3DScene.jsx`.
