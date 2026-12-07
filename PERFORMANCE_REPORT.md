# Performance & Bundle Report — Workshop AI Ember Motion Engine

**Branch:** `feat/ember-motion-engine`  
**Methodology:** Zero duplicate animation dependencies installed (uses pinned `framer-motion@^15.0.1`, native GPU `@keyframes` / CSS transitions, SVG `pathLength`, and lazy Three.js R3F).

---

## 1. Post-Final-Edit Vite Build Metrics (`vite v6.4.6`)

Executed after final CSS & component edits (`task-5805`, `3330` modules transformed in **`15.42s`**, exit `0`):

- **Entry Bundle & Global CSS:**
  - `dist/assets/index-DtQyFWol.js`: **`556.00 kB`** (`174.24 kB` gzip) — lazy-loaded views keep Three.js & Recharts split cleanly (`MotionEngine` adds ~17.4 kB minified / ~6.3 kB gzip vs Ember `c081980` `538.60 kB` baseline).
  - `dist/assets/index-opj8YOHN.css`: **`173.29 kB`** (`32.21 kB` gzip).
  - Self-hosted Variable WOFF2 Fonts: `space-grotesk-latin-wght-normal` (`22.29 kB`), `geist-latin-wght-normal` (`29.40 kB`), `jetbrains-mono-latin-400-normal` (`21.17 kB`).
- **Lazy-Loaded 3D & Studio View Chunks:**
  - `SpatialCanvasWrapper`: `847.79 kB` (`228.42 kB` gzip) — omitted completely on initial load if `Essential` mode is active.
  - `CartesianChart` (`recharts`): `397.41 kB` (`113.43 kB` gzip)
  - `MindMapView`: `248.74 kB` (`85.22 kB` gzip) + `15.14 kB` CSS
  - `ThreeMindMapScene`: `45.45 kB` (`14.48 kB` gzip)
  - `ThreeIntelligenceOrb`: `6.77 kB` (`2.50 kB` gzip)
  - `ThreeLoginScene`: `3.59 kB` (`1.62 kB` gzip)
  - `ThreeHeroScene`: `2.50 kB` (`1.15 kB` gzip)
  - `LoginView`: `9.01 kB` (`3.28 kB` gzip)
  - `OverviewDashboard`: `19.87 kB` (`5.91 kB` gzip)
  - `QuizLabView`: `15.23 kB` (`5.53 kB` gzip)
  - `FlashcardsView`: `14.17 kB` (`5.00 kB` gzip)
  - `RecoveryView`: `15.33 kB` (`5.21 kB` gzip)

---

## 2. Runtime Compositor & Accessibility Efficiency

- **GPU-Only Properties:** All continuous CSS motion uses compositor `transform`, `opacity`, `clip-path`, and SVG `stroke-dashoffset`.
- **Bounded Particle Limits:** Max `40` `<points>` glints in `EmberLoginScene`, max `72` satellites in `EmberIntelligenceOrb`, and `12` short-lived (`580ms`) DOM sparks inside `ParticleBurst` on genuine completions only.
- **No ReactFlow Transform Clash:** `08_motion_mindmap_1366.png` verification caught `.react-flow__node` inline coordinate `translate(x, y)` collision during Critic Pass 3 and scoped keyframe transforms exclusively to `.react-flow__node > div`, keeping pan/zoom geometry exact at `60fps`.
- **Chat Protection:** `AI Chat` initial flow remains WebGL-free with bounded composer height (`752px <= 768px` on `1366×768`).
