# Design System Specification — Workshop AI 6.0

Source of truth: [`frontend/src/styles/tokens.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/tokens.css) and [`frontend/src/styles.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles.css).

---

## 1. Color Architecture (Light & Dark Modes)

### Light Theme Foundations
- `--canvas-blue: #eef1f7` — Soft periwinkle-tinted neutral workspace canvas
- `--surface: #ffffff` / `--surface-subtle: #f5f6fa` — Bento cards and inset wells
- `--ink-black: #0f1115` / `--text: #171717` / `--text-secondary: #525866` / `--text-muted: #687082`
- Hairline borders: `--border: rgba(17, 17, 17, 0.09)`, `--border-strong: rgba(17, 17, 17, 0.16)`

### Creative Bento Accent Tokens
Paired with `--on-accent: #111111` to maintain readable contrast on pastel fills:
- `--periwinkle: #97b5fa` (`--periwinkle-tint: #eef3fe`)
- `--yellow: #efbe50` (`--peach-soft: #fde7c8`)
- `--pink: #e995f5`
- `--orange: #f78d2d`
- `--mint: #c7ebd7`
- `--lavender: #e8ddfb`

### Semantic Status Palette
- **Verified / Grounded:** `--verified: #166534`, `--verified-bg: #dcfce7`, `--verified-border: #86efac`
- **Warning / Inferred:** `--warning-text: #92400e`, `--warning-bg: #fef3c7`, `--warning-border: #fcd34d`
- **Error / Refusal:** `--error-text: #b91c1c`, `--error-bg: #fef2f2`, `--error-border: #fecaca`
- **Info / External Reference:** `--info-text: #1d4ed8`, `--info-bg: #eff6ff`, `--info-border: #bfdbfe`

---

## 2. Typography Stack & Fluid Scale

Self-hosted font packages prevent external CDN latency and ensure deterministic offline/production metrics:
- **Display / Headings:** `--font-display`, `--font-heading` (`Outfit`, `Plus Jakarta Sans`, OS Indic fallbacks `Noto Sans Telugu`, `Noto Sans Devanagari`, `Nirmala UI`)
- **Body / UI:** `--font-sans` (`Plus Jakarta Sans` + OS Indic fallbacks)
- **Code / Telemetry:** `--font-mono` (`JetBrains Mono`)

Scale tokens:
- `--text-hero: clamp(2.125rem, 4.3vw, 4.125rem)`
- `--text-greeting: clamp(1.625rem, 2.3vw, 2.25rem)`
- `--text-page: clamp(1.75rem, 2vw, 2.125rem)`
- `--text-section: clamp(1.25rem, 1.5vw, 1.5rem)`
- `--text-card: clamp(1.0625rem, 1.25vw, 1.25rem)`
- `--text-stat: clamp(2rem, 2.5vw, 2.625rem)`
- `--text-body: 1rem`, `--text-nav: 0.875rem`, `--text-cite: 0.8125rem`, `--text-meta: 0.78rem`, `--text-code: 0.84375rem`

Rules:
- Zero `text-transform: uppercase` forced styling across chrome labels.
- `.mono-num` sets `font-variant-numeric: tabular-nums` for latencies, passage counts, metrics, and subnet masks.

---

## 3. Spacing, Radii & Navigation Components

- **4px Grid Tokens:** `--space-1: 4px` through `--space-16: 64px`.
- **Control & Surface Radii:** `--radius-control: 12px`, `--radius-sm: 10px`, Bento shell framing (`--radius-shell`).
- **Floating Pill Navigation (`FloatingNav.jsx`):** Desktop top nav consolidates `Overview`, `Documents`, `AI Chat`, `Learning Studio` menu (including `Concept Labs`), and `Insights` menu (`Analytics`, `RAG Eval Lab`, `API Diagnostics`, `Research & Glossary`), switching cleanly to `.mobile-nav-drawer` at `<= 1024px`.
- **Master-Detail & Command Center:** `.docs-split.has-inspector` two-column library inspector (`DocumentsView.jsx`) and modal `CommandPalette.jsx` (`Ctrl/Cmd+K`).
- **8-State AI Orb (`AIOrb.jsx` + `styles.css`):** Distinct visual states for `idle`, `recording`, `transcribing`, `retrieving`, `generating`, `verifying`, `speaking`, and `error` (plus legacy aliases), automatically honoring `@media (prefers-reduced-motion: reduce)`.
