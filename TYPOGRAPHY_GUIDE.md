# Workshop AI 3.2 — Typography & Design Token Guide

Workshop AI 3.2 bundles self-hosted Latin WOFF2 web fonts via `@fontsource` alongside centralized CSS custom properties in `frontend/src/styles/tokens.css`, guaranteeing consistent cross-platform rendering with zero third-party network dependencies.

---

## 1. Font Stack Architecture

| Role | Primary Family | Bundled Weights | CSS Token / Usage | Fallback Stack |
| --- | --- | --- | --- | --- |
| Display / Headings / KPIs | `Plus Jakarta Sans` | `600`, `700` (Latin) | `--font-display` on `h1`–`h3`, `.kpi-value` | `'Noto Sans Telugu'`, `'Noto Sans Devanagari'`, `'Nirmala UI'`, system sans-serif |
| Body / Controls / Citations | `Inter` | `400`, `500`, `600`, `700` (Latin) | `--font-sans` on `body` + `button, input, select, textarea { font-family: inherit }` | `'Noto Sans Telugu'`, `'Noto Sans Devanagari'`, `'Nirmala UI'`, system sans-serif |
| Code / IDs / Telemetry | `JetBrains Mono` | `400` (Latin) | `--font-mono` on `<code>`, `<pre>`, passage IDs | `ui-monospace`, `SFMono-Regular`, `Consolas`, monospace |

### Key Regressions Resolved in v3.2
- **BEFORE:** `loadedFontsCount: 0` in Chrome audit; native `<button>` controls (`.brand-button h1`, `.citation-chip`) bypassed body CSS rules and defaulted to `Arial`.
- **AFTER:** Explicit `font-family: inherit` applied across form/button primitives and local `@fontsource` CSS imports placed ahead of `styles.css` in `frontend/src/main.jsx`.

---

## 2. Measured Type Scale & Reading Comfort (Real Chrome Computed Values)

Computed values observed in real headless Chrome against the built styles (`screenshots/after/audit_metrics.json`):

| Element / Selector | Font Family | Computed Size | Weight | Line Height | Ratio | Additional Layout Rules |
| --- | --- | --- | :---: | --- | :---: | --- |
| Landing Hero `h1` | `Plus Jakarta Sans` | `51.84px` (`--text-hero`) | `700` | `59.616px` | `1.15` | Tight display tracking for hero prominence |
| Overview `h2` (`Ready to learn?`) & Hero `h3` | `Plus Jakarta Sans` | `31.68px` | `700` | `38.016px` | `1.20` | Section anchor heading |
| KPI Numbers | `Plus Jakarta Sans` | `34.56px` | `700` | `39.744px` | `1.15` | `font-variant-numeric: tabular-nums` |
| Body Default | `Inter` | `16px` | `400` | `25.6px` | `1.60` | `#0F172A` on `#F8FAFC` (light theme) |
| AI Answer Prose (`.assistant-text`) | `Inter` | `16px` | `400` | `27.2px` | `1.70` | `max-width: 72ch`, explicit `lang={language}` |
| Citation Chips (`.citation-chip`) | `Inter` | `13px` | `500` / `600` | `17.55px` | `1.35` | Composite identity prevents multi-doc key collisions |

---

## 3. WOFF2 Payload Budget & Offline Fallback Behavior

- **Configured Imports (`frontend/src/main.jsx`):** `7` Latin subset CSS files (`inter` 400/500/600/700, `plus-jakarta-sans` 600/700, `jetbrains-mono` 400).
- **Initial Route Measured Network Payload (`vite preview` Chrome run):** `5` Latin `.woff2` files downloaded on initial paint totaling **`110,488 B`** (~`107.9 KiB`), zero unnecessary non-Latin subset downloads, zero preload bloat, and `@fontsource` default `font-display: swap`:
  - `plus-jakarta-sans-latin-700-normal.woff2`: `12,544 B`
  - `inter-latin-400-normal.woff2`: `23,964 B`
  - `inter-latin-500-normal.woff2`: `24,572 B`
  - `inter-latin-600-normal.woff2`: `24,752 B`
  - `inter-latin-700-normal.woff2`: `24,656 B`
- **Remaining Bundled Weights (`Plus Jakarta Sans 600`, `JetBrains Mono 400`):** Loaded cleanly on demand when subheadings or monospace blocks render.
- **Offline / Blocked `.woff2` Verification:** Tested in Chrome with all `*.woff2` requests blocked at the network layer; layout maintained **`0px` horizontal overflow** with clean readable system sans-serif fallback (`Noto Sans Telugu` / `Noto Sans Devanagari` / `Nirmala UI`).

---

## 4. Centralized Design Tokens (`frontend/src/styles/tokens.css`)

- **Light Palette:** `#F8FAFC` canvas, `#FFFFFF` elevated cards, `#0F172A` primary ink, `#475569` secondary ink, `#64748B` subtle ink (restricted to large/accent contexts where AA contrast holds), `#4F46E5` indigo primary (`#4338CA` hover), `#7C3AED` violet accent, `#0D9488` teal highlight, `#047857` verified emerald, `#92400E` amber warning, `#B91C1C` danger.
- **Dark Palette (`[data-theme='dark']`):** Tuned surface hierarchy paired with `--primary-ink: #a5b4fc` and accessible button foreground/background tokens verified at `0` `axe-core` contrast errors.
- **Scale Tokens:** `--space-1` through `--space-16`, responsive `rem`/`clamp` type scale, z-index layering, focus ring, radii, and elevation shadows.
