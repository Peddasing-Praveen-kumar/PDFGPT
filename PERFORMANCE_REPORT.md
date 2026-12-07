# Performance & Bundle Report — Workshop AI Ember 3D Edition (`design/workshop-ai-ember-3d`)

## 1. Vite Production Bundle Split (`vite build`)

Executed on `vite v6.4.6` after final edits (`3329` modules transformed in **`25.11s`**, exit `0`):
- **Core Entry & Styles:**
  - `dist/assets/index-j5rQAo25.js`: **`538.60 kB`** (`167.88 kB` gzip) — preserves lazy chunk architecture (`1,008.64 kB` pre-split baseline).
  - `dist/assets/index-bzSkMP4y.css`: **`162.37 kB`** (`30.12 kB` gzip).
  - Self-hosted Variable WOFF2 Fonts: `space-grotesk-latin-wght-normal` (`22.29 kB`), `geist-latin-wght-normal` (`29.40 kB`), `jetbrains-mono-latin-400-normal` (`21.17 kB`).
- **Lazy Code-Split 3D & View Chunks (`React.lazy`):**
  - `SpatialCanvasWrapper`: **`847.79 kB`** (`228.42 kB` gzip) — Three.js / React Three Fiber runtime loaded ONLY when non-Essential scenes render (`AI Chat` initial bundle stays WebGL-free).
  - `SceneMaterials`: `1.28 kB` (`0.64 kB` gzip)
  - `ThreeHeroScene` (`KnowledgeSculpture`): `2.50 kB` (`1.15 kB` gzip)
  - `ThreeLoginScene` (`EmberLoginScene`): `2.97 kB` (`1.36 kB` gzip)
  - `EmberIntelligenceOrb` / `ThreeIntelligenceOrb`: `6.66 kB` (`2.47 kB` gzip)
  - `ThreeMindMapScene`: `45.18 kB` (`14.39 kB` gzip)
  - `CartesianChart` (`recharts`): `397.41 kB` (`113.43 kB` gzip)
  - `MindMapView`: `248.62 kB` (`85.18 kB` gzip) + `15.14 kB` CSS
  - `EmberButton`: `4.33 kB` (`1.76 kB` gzip)
  - `LearningStudioView`: `3.92 kB` (`1.65 kB` gzip)

---

## 2. GPU & Laptop Efficiency Guardrails

- **Instanced Geometry & Zero Heavy Postprocessing:** `EmberLoginScene` renders 34 sculpted copper-amber blades using a single `InstancedMesh` draw call; `EmberIntelligenceOrb` batches up to `72` (`36`/`56` in Balanced/Cinematic) orbital satellites in one `InstancedMesh` draw call and skips real-time multi-pass refraction targets.
- **Automatic Frame Suspension (`SpatialCanvasWrapper.jsx`, `MotionPreferences.jsx`):** Uses `IntersectionObserver` + `document.visibilityState` to switch R3F `frameloop` to `'demand'` when offscreen or hidden, clamps `dpr` (`1` to `1.75`/`2`), and unmounts WebGL canvases cleanly in `Essential` mode, `--disable-webgl`, or `prefers-reduced-motion: reduce`.
- **Compositor-Thread Intro:** Upgraded `CinematicIntro` to pure CSS `@keyframes` so WebGL shader compilation never stalls or drops intro transitions.
