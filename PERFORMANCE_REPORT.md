# Performance & Bundle Report — WorkshopNotes AI OMEGA V6.0 (`feat/workshop-ai-omega-v6`)

## 1. Vite Production Bundle Split (`vite build`)

Executed on `vite v6.4.6` (`3325` modules transformed in **`26.52s`**, exit `0`):
- **Core Entry & Styles:**
  - `dist/assets/index-6i7inNwK.js`: **`535.16 kB`** (`167.53 kB` gzip) — slimmed down from `1,008.64 kB` (`303.54 kB` gzip) by lazy-loading `VisualExplanationRenderer` (`21.18 kB` / `6.36 kB` gzip) and isolating Recharts curve rendering into `MathCurveChart.jsx` (`22.18 kB` / `7.07 kB` gzip) + `CartesianChart` (`397.41 kB` / `113.43 kB` gzip).
  - `dist/assets/index-a8xms75g.css`: **`130.76 kB`** (`24.44 kB` gzip)
  - Self-hosted Latin fonts (`.woff2`): `Outfit` (`600`, `700`), `Plus Jakarta Sans` (`400`, `500`, `600`, `700`), `JetBrains Mono` (`400`).
- **Lazy Route, Diagram & 3D Code-Split Chunks (`React.lazy`):**
  - `SpatialCanvasWrapper`: **`847.79 kB`** (`228.42 kB` gzip) — contains Three.js / React Three Fiber runtime loaded ONLY when WebGL-capable non-Essential scenes mount.
  - `CartesianChart` (`recharts`): **`397.41 kB`** (`113.43 kB` gzip)
  - `MindMapView`: `248.58 kB` (`85.15 kB` gzip) + `15.14 kB` CSS
  - `AnalyticsView`: `28.19 kB` (`9.16 kB` gzip)
  - `BarChart` (`recharts`): `27.68 kB` (`9.46 kB` gzip)
  - `TutorNotesView`: `25.16 kB` (`6.84 kB` gzip)
  - `OverviewDashboard`: `23.03 kB` (`6.82 kB` gzip)
  - `MathCurveChart`: `22.18 kB` (`7.07 kB` gzip)
  - `VisualExplanationRenderer`: `21.18 kB` (`6.36 kB` gzip)
  - `VoiceTutorView`: `16.17 kB` (`5.38 kB` gzip)
  - `FlashcardsView`: `13.99 kB` (`4.94 kB` gzip)
  - `LessonPlayer`: `11.39 kB` (`4.03 kB` gzip)
  - `ThreeIntelligenceOrb`: `6.63 kB` (`2.49 kB` gzip)
  - `ThreeMindMapScene`: `45.32 kB` (`14.43 kB` gzip)

---

## 2. 3D Shader, Audio & Adaptive Frame Pacing Architecture

- **OMEGA GPU Quality Tiers (`MotionPreferences.jsx`):** Supports `auto`, `low`, `medium`, `high`, `ultra` alongside backward-compatible `essential`, `balanced`, and `immersive`. Runs a `450ms` / `32`-frame startup `requestAnimationFrame` pacing probe; when `auto` detects low FPS (`< 28 FPS`, e.g., software SwiftShader), it scales `maxDpr` to `1` and caps orb instanced satellites to `16` (`36`/`56`/`72` on faster GPUs) rather than abruptly breaking WebGL.
- **Lighter GLSL Orb Geometry (`ThreeIntelligenceOrb.jsx`):** Uses `<sphereGeometry args={[0.66, 48, 48]} />` custom Fresnel + wave displacement `ShaderMaterial` + additive `BackSide` halo + single `InstancedMesh` draw call (`ParticleCount <= 72`). Automatically throttles animation when offscreen (`IntersectionObserver`), tab hidden (`visibilitychange`), `PAUSED`, `Essential`/`LOW` mode, or OS `prefers-reduced-motion: reduce`.
- **Audio & Canvas Teardown (`speechController.js`, `VoiceTutorView.jsx`):** `useAudioLevelAnalyser` strictly cancels `requestAnimationFrame`, disconnects `MediaStreamAudioSourceNode`, and calls `AudioContext.close()` on stop and unmount. Microphone `MediaStream` tracks stop immediately on cancel or clip completion.
- **Flicker-Free Overview & Synchronous Counters (`AnimatedCounter.jsx`, `App.jsx`):** Workspace-keyed monotonic `analyticsCache` + synchronous initial render (`AnimatedCounter` renders exact target on mount) guarantees `0` intermediate `—`/`00` flicker when switching tabs.

---

## 3. Protected Backend Metrics

All 12 core RAG/security/persistence backend modules remain byte-for-byte unchanged against `65dca51` (verified SHA-256 parity in `PROJECT_STATE.md`), preserving existing indexing speed, Hybrid + Rerank retrieval latency, and `Passages Page Size = 25` DOM pagination in `SourcePanel.jsx`.
