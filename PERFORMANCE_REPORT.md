# Performance & Bundle Report — WorkshopNotes AI OMEGA V6.0 (`feat/workshop-ai-omega-v6`)

## 1. Vite Production Bundle Split (`vite build`)

Executed on `vite v6.4.6` (`3324` modules transformed in **`29.52s`**, exit `0`):
- **Core Entry & Styles:**
  - `dist/assets/index-DHb0PNDY.js`: **`1,008.64 kB`** (`303.54 kB` gzip)
  - `dist/assets/index-DRGDzXru.css`: **`119.06 kB`** (`22.17 kB` gzip)
  - Self-hosted Latin fonts (`.woff2`): `Outfit` (`600`, `700`), `Plus Jakarta Sans` (`400`, `500`, `600`, `700`), `JetBrains Mono` (`400`).
- **Lazy Route & 3D Code-Split Chunks (`React.lazy`):**
  - `SpatialCanvasWrapper`: **`847.75 kB`** (`228.40 kB` gzip) — contains Three.js / React Three Fiber runtime loaded ONLY when WebGL-capable non-Essential scenes mount.
  - `MindMapView`: `248.52 kB` (`85.13 kB` gzip) + `15.14 kB` CSS
  - `BarChart` (`recharts`): `27.66 kB` (`9.45 kB` gzip)
  - `AnalyticsView`: `28.14 kB` (`9.17 kB` gzip)
  - `TutorNotesView`: `25.16 kB` (`6.84 kB` gzip)
  - `OverviewDashboard`: `21.94 kB` (`6.41 kB` gzip)
  - `VoiceTutorView`: `16.06 kB` (`5.32 kB` gzip)
  - `LessonPlayer`: `11.35 kB` (`4.01 kB` gzip)
  - `ThreeIntelligenceOrb`: `6.59 kB` (`2.48 kB` gzip)
  - `ThreeMindMapScene`: `45.28 kB` (`14.42 kB` gzip)

*(Optimization note: Core `index` bundle grew alongside eager `VisualExplanationRenderer` diagram/chart imports inside `ChatPanel`; a follow-up optimization can lazy-load `recharts` inside `VisualExplanationRenderer` when `visual_type === "math_graph"` to slim the base entry chunk.)*

---

## 2. 3D Shader, Audio & Adaptive Frame Pacing Architecture

- **OMEGA GPU Quality Tiers (`MotionPreferences.jsx`):** Supports `auto`, `low`, `medium`, `high`, `ultra` alongside backward-compatible `essential`, `balanced`, and `immersive`. Runs a `450ms` / `32`-frame startup `requestAnimationFrame` pacing probe; when `auto` detects low FPS (`< 28 FPS`, e.g., software SwiftShader), it scales `maxDpr` to `1` and caps orb instanced satellites to `16` (`36`/`56`/`72` on faster GPUs) rather than abruptly breaking WebGL.
- **Lighter GLSL Orb Geometry (`ThreeIntelligenceOrb.jsx`):** Uses `<sphereGeometry args={[0.66, 48, 48]} />` custom Fresnel + wave displacement `ShaderMaterial` + additive `BackSide` halo + single `InstancedMesh` draw call (`ParticleCount <= 72`). Automatically throttles animation when offscreen (`IntersectionObserver`), tab hidden (`visibilitychange`), `PAUSED`, `Essential`/`LOW` mode, or OS `prefers-reduced-motion: reduce`.
- **Audio & Canvas Teardown (`speechController.js`, `VoiceTutorView.jsx`):** `useAudioLevelAnalyser` strictly cancels `requestAnimationFrame`, disconnects `MediaStreamAudioSourceNode`, and calls `AudioContext.close()` on stop and unmount. Microphone `MediaStream` tracks stop immediately on cancel or clip completion.
- **Flicker-Free Overview & Synchronous Counters (`AnimatedCounter.jsx`, `App.jsx`):** Workspace-keyed monotonic `analyticsCache` + synchronous initial render (`AnimatedCounter` renders exact target on mount) guarantees `0` intermediate `—`/`00` flicker when switching tabs.

---

## 3. Protected Backend Metrics

All 12 core RAG/security/persistence backend modules remain byte-for-byte unchanged against `65dca51` (verified SHA-256 parity in `PROJECT_STATE.md`), preserving existing indexing speed, Hybrid + Rerank retrieval latency, and `Passages Page Size = 25` DOM pagination in `SourcePanel.jsx`.
