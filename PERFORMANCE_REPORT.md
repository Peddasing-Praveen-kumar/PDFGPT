# Performance & Bundle Report — Workshop AI Haven UI (`feat/workshop-ai-haven`)

## 1. Vite Production Bundle Split (`vite build`)

Executed on `vite v6.4.6` after final edits (`3330` modules transformed in **`13.45s`**, exit `0`):
- **Core Entry & Styles:**
  - `dist/assets/index-BclWYwoD.js`: **`538.20 kB`** (`167.70 kB` gzip) — down from `1,008.64 kB` (`303.54 kB` gzip) historical monolithic baseline.
  - `dist/assets/index-Dn6WYhzD.css`: **`154.61 kB`** (`28.55 kB` gzip) — includes full Haven daylight & Forest-Graphite dark theme stylesheets.
  - Self-hosted Latin fonts (`.woff2` + `.woff`): `Manrope` (`400`, `500`, `600`, `700`), `Plus Jakarta Sans` (`400`, `500`, `600`, `700`), `JetBrains Mono` (`400`).
- **Lazy Route, Diagram & 3D Code-Split Chunks (`React.lazy`):**
  - `SpatialCanvasWrapper`: **`847.79 kB`** (`228.42 kB` gzip) — Three.js / React Three Fiber runtime loaded ONLY when WebGL-capable non-Essential scenes mount.
  - `CartesianChart` (`recharts`): **`397.41 kB`** (`113.43 kB` gzip)
  - `MindMapView`: `248.61 kB` (`85.19 kB` gzip) + `15.14 kB` CSS
  - `ThreeMindMapScene`: `45.32 kB` (`14.44 kB` gzip)
  - `AnalyticsView`: `28.20 kB` (`9.16 kB` gzip)
  - `BarChart` (`recharts`): `27.68 kB` (`9.46 kB` gzip)
  - `TutorNotesView`: `25.07 kB` (`6.83 kB` gzip)
  - `MathCurveChart`: `22.18 kB` (`7.08 kB` gzip)
  - `VisualExplanationRenderer`: `21.19 kB` (`6.37 kB` gzip)
  - `OverviewDashboard`: `20.70 kB` (`6.23 kB` gzip)
  - `VoiceTutorView`: `16.17 kB` (`5.38 kB` gzip)
  - `QuizLabView`: `14.92 kB` (`5.40 kB` gzip)
  - `RecoveryView`: `14.88 kB` (`4.99 kB` gzip)
  - `ConceptLabView`: `14.23 kB` (`5.06 kB` gzip)
  - `DocumentsView`: `14.21 kB` (`4.28 kB` gzip)
  - `FlashcardsView`: `14.02 kB` (`4.96 kB` gzip)
  - `LandingView`: `11.94 kB` (`3.61 kB` gzip)
  - `LessonPlayer`: `11.39 kB` (`4.04 kB` gzip)
  - `LoginView`: `8.53 kB` (`3.13 kB` gzip)
  - `ThreeIntelligenceOrb`: `6.63 kB` (`2.48 kB` gzip)
  - `LearningStudioView`: `3.92 kB` (`1.65 kB` gzip)

---

## 2. 3D Shader, Audio & Motion Architecture

- **Graphics & Reduced-Motion Controls (`MotionPreferences.jsx`):** Supports `auto`, `low`, `medium`, `high`, `ultra` alongside `essential`, `balanced`, and `immersive`. Honors OS `prefers-reduced-motion: reduce` and `Essential` mode by cleanly skipping WebGL canvases and switching to crisp vector/HTML fallbacks.
- **GLSL Intelligence Orb (`ThreeIntelligenceOrb.jsx`):** Renders Haven Forest (`#315E47`), Sage (`#99C8A4`), Cream (`#FAFBF8`), and Sand (`#DDD2A9`) shaders with `<sphereGeometry args={[0.66, 48, 48]} />` and single `InstancedMesh` satellite orbital rings; automatically pauses offscreen (`IntersectionObserver`) or when tab is hidden (`visibilitychange`).
- **One-Time Cinematic Intro (`CinematicIntro.jsx`):** Uses CSS compositor transforms/opacities (`pointer-events: none`, auto-unmounts after `1420ms` once per `sessionStorage`).
- **Protected Backend Parity:** All 18 backend & deploy files remain bit-for-bit identical against `d7b83bb` (verified SHA-256 parity in `PROJECT_STATE.md`).
