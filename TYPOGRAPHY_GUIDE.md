# Workshop AI 5.0 — Typography & Design Token Guide

Workshop AI 5.0 bundles self-hosted Latin WOFF2 packages (`@fontsource`) paired with centralized semantic design tokens in `frontend/src/styles/tokens.css`, guaranteeing deterministic cross-device rendering with zero third-party CDN calls.

---

## 1. Typography Architecture

| Role | Font Family | Bundled Latin Weights | CSS Variable | Multilingual & System Fallbacks |
| --- | --- | --- | --- | --- |
| Display / Wordmark / Headings / KPIs | `Outfit` | `600`, `700` | `--font-display`, `--font-heading` | `'Plus Jakarta Sans'`, `'Noto Sans Telugu'`, `'Noto Sans Devanagari'`, `'Nirmala UI'`, system-ui |
| Body / UI / Nav / Buttons / AI Answers / Citations | `Plus Jakarta Sans` | `400`, `500`, `600`, `700` | `--font-sans` (+ `font-family: inherit` on form controls) | `'Noto Sans Telugu'`, `'Noto Sans Devanagari'`, `'Nirmala UI'`, system-ui |
| Monospace Code / Metrics / IDs | `JetBrains Mono` | `400` | `--font-mono` | `ui-monospace`, `SFMono-Regular`, `Menlo`, `Consolas`, monospace |

---

## 2. Measured Chrome Computed Type Scale (`audit_metrics_v5.json`)

| Element / Selector | Font Family Applied | Computed Size | Weight | Line Height | Additional Properties |
| --- | --- | --- | :---: | --- | --- |
| Brand Wordmark (`.workshop-wordmark`) | `Outfit` | `21.6px` | `700` | `1.0` | Geometric lowercase `workshop.` mark |
| Landing Hero H1 (`.landing-hero-title`) | `Outfit` | `61.92px` (`clamp(2.125rem, 4.3vw, 4.125rem)`) | `700` | `68.112px` (`1.10`) | Tight `-0.02em` tracking |
| Dashboard Greeting (`.overview-greeting-title`) | `Outfit` | `33.12px` (`clamp(1.625rem, 2.3vw, 2.25rem)`) | `600` | `1.15` | Adapts down cleanly to `26px` on phones |
| Bento Stat Numerals (`.stat-tile-value`) | `Outfit` | `36px` (`clamp(2rem, 2.5vw, 2.625rem)`) | `700` | `1.05` | `font-variant-numeric: tabular-nums` |
| Page Titles (`h2`) | `Outfit` | `28–34px` (`clamp(1.75rem, 2vw, 2.125rem)`) | `600` | `1.2` | Consistent across Documents/Studio/Insights |
| Body Copy | `Plus Jakarta Sans` | `16px` | `400` | `25.6px` (`1.60`) | `#111111` light / `#F9FAFB` dark |
| AI Answer Prose (`.assistant-text`) | `Plus Jakarta Sans` | `16px` | `400` | `28px` (`1.75`) | `max-width: 72ch`, dynamic `lang` attribute |
| Citation Chips (`.citation-chip`) | `Plus Jakarta Sans` | `13px` | `600` | `17.55px` (`1.35`) | Wraps gracefully down to `320px` |

---

## 3. Production `.woff2` Payload & Offline Fallback Resilience

- **Configured Imports (`frontend/src/main.jsx`):** `7` lean Latin subset files (`font-display: swap`).
- **Initial Route Transferred `.woff2` Budget (`vite preview` @ `127.0.0.1:4174`):** Only **`4` Latin `.woff2` files totaling `50,308 B`** (~`49.1 KiB`):
  - `plus-jakarta-sans-latin-400-normal.woff2`: `11,816 B`
  - `outfit-latin-700-normal.woff2`: `14,060 B`
  - `plus-jakarta-sans-latin-600-normal.woff2`: `12,188 B`
  - `plus-jakarta-sans-latin-700-normal.woff2`: `12,244 B`
- **On-Demand Weights:** `outfit-latin-600` (`14,140 B`), `plus-jakarta-sans-latin-500` (`12,310 B`), and `jetbrains-mono-latin-400` (`21,168 B`) load only on routes using weight 500/600 or monospace code spans (`6` total loaded across full audit tour).
- **Offline / Blocked `.woff2` Verification:** Tested in Chrome with `**/*.woff2` aborted (`audit_metrics_v5.json` -> `fallbackAudit`): **`horizontalOverflowPx: 0`**, zero broken icons, readable system sans fallback.
