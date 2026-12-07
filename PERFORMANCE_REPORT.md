# Performance Report — Workshop AI 7.0 (`design/workshop-ai-v7-spatial`)

## 1. Zero-Bloat 3D Strategy & Production Bundle Split (`vite build`)

Executed on `vite v6.4.6` (`15.23s`, `2747` modules transformed, zero CSS minify warnings):
- **Core Entry Bundle:**
  - `dist/assets/index-BIVIGSZD.js`: **`507.05 kB`** (`158.78 kB` gzip)
  - `dist/assets/index-COvyFBR2.css`: **`92.93 kB`** (`17.16 kB` gzip)
- **Self-Hosted Font Payload:** Latin `.woff2` files for `Outfit` (`600`/`700`), `Plus Jakarta Sans` (`400`/`500`/`600`/`700`), and `JetBrains Mono` (`400`).
- **Lazy Code-Split Chunks (`React.lazy`):**
  - `LoginView`: `7.43 kB` (`2.70 kB` gzip)
  - `SpatialLab3DScene` (interactive 3D lab projection + SVG fallback): `6.46 kB` (`2.79 kB` gzip)
  - `FlashcardsView`: `6.36 kB` (`2.38 kB` gzip)
  - `KnowledgeCube`: `2.88 kB` (`1.26 kB` gzip)
  - `SpatialCard`: `1.56 kB` (`0.71 kB` gzip)
  - `FloatingDocument`: `1.31 kB` (`0.49 kB` gzip)
  - `ProgressRing`: `1.26 kB` (`0.68 kB` gzip)
  - `OverviewDashboard`: `19.10 kB` (`5.58 kB` gzip)
  - `MindMapView`: `245.13 kB` (`83.79 kB` gzip) + `15.14 kB` CSS
  - `BarChart` (`recharts`): `423.93 kB` (`121.21 kB` gzip)

Notice initial AI Chat loading pays **zero heavy Three.js/WebGL bundle cost** (`LoginView` & `SpatialLab3DScene` load only on demand).

---

## 2. UI Runtime & Animation Efficiency

- **Pointer-Tilt Without React Re-Renders (`SpatialCard.jsx`):** Uses `requestAnimationFrame` updating CSS variables (`--tilt-rx`, `--tilt-ry`, `--glare-x`, `--glare-y`) directly on DOM elements only on `(hover: hover) and (pointer: fine)` viewports; zero React state updates per mouse move.
- **Animation Lifecycle Pruning:** `KnowledgeCube.jsx`, `AIOrb.jsx`, and `SpatialLab3DScene.jsx` pause CSS/RAF loops via `IntersectionObserver` (when offscreen), `document.visibilityState` (`visibilitychange`), `Essential` graphics quality mode, or `prefers-reduced-motion: reduce`. `SpatialLab3DScene.jsx` cancels pending `requestAnimationFrame` cleanly on unmount.
- **Chat Evidence DOM Scalability (`SourcePanel.jsx`):** Retains `PASSAGES_PAGE_SIZE = 25` windowing (`200 -> 25` initial passage nodes on `CN Lab Manual (1) (2).pdf`).
- *(Honest scope note: GPU/compositor FPS frame profiling was not separately instrumented in Chrome Perfetto; smoothness was maintained via `transform`/`opacity`-only transitions and measured React build/DOM checks.)*

---

## 3. Protected Backend Metrics

Core RAG runtime files (`parser.py`, `vector_store.py`, `retrieval.py`, `llm.py`) remain byte-for-byte unchanged (`CORE_PROTECTION_REPORT.md`), preserving measured v6.0 indexing (`582.53 ms`), 54-case Hybrid+Rerank latency (`p50 = 10.61 ms`, `p95 = 13.96 ms`), and `~625.3 MB` Python process footprint.
