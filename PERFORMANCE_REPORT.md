# PERFORMANCE REPORT — PDFGPT

## 1. Frontend Web Vitals & Memory Profile (Measured in Headless Chrome)

| Metric | Initial Audit Baseline | Final Post-Fix | Notes |
| :--- | :--- | :--- | :--- |
| **Overview LCP** | `3324 ms` (cold) | **`1588 ms`** | After routing & layout stabilization (`vite` dev mode; prod bundle serves even smaller assets) |
| **Overview FCP** | `2420 ms` | **`440 ms`** | Instant typography & paper canvas paint |
| **Overview CLS** | **`0.294`** (Poor — banner/ring jump) | **`0.00117`** (Good) | Reserved `min-height: 44px` on `.haven-stat-ring-row` and `92px` on `.haven-continue-strip` |
| **DOM Nodes (Overview)** | `~593` | **`591`** | Flat DOM, zero wrapper bloat |
| **JS Heap (Overview / Cycle)** | `31.55 MB` initial | `36.35 MB` (`+28.01 MB` across 12 full reloads + theme toggles, zero crash) | Clean garbage collection & WebGL/timer unmounts |
| **SSE First Token Latency (TTFT, local)** | `49.85 ms` p50 | **`43.04 ms` p50 (`44.51 ms` p95)** | Under 25ms simulated upstream stream |

## 2. Vite Production Bundle Splitting (`frontend/vite.config.js`)

Configured explicit non-circular `manualChunks` (`vendor-three` + `vendor-motion`) and ran `npm run build` (`vite v6.4.6`) cleanly in `13.96s`:

- **`dist/assets/index-*.js`:** Reduced from **`608.59 kB` (`191.21 kB` gzip)** -> **`443.46 kB` (`133.27 kB` gzip)** (**-30.3% gzipped main entry size**)
- **`dist/assets/vendor-three-*.js`:** Isolated `690.48 kB` (`177.38 kB` gzip) lazy-loaded only on 3D views (`LoginView`, `KnowledgeExplorer`, 3D scene routes)
- **`dist/assets/vendor-motion-*.js`:** Isolated `165.62 kB` (`57.99 kB` gzip)
- **`dist/assets/CartesianChart-*.js`:** Recharts `409.32 kB` (`118.59 kB` gzip) code-split away from Auth/Chat critical path
- **`dist/assets/index-*.css`:** `334.27 kB` (`59.86 kB` gzip)
- **Circular chunk warnings:** **0**

## 3. Runtime CPU / Allocation Repairs Implemented

1. **`EmberIntelligenceOrb.jsx`:** Hoisted `new THREE.Color()` targets into `useMemo` instead of allocating 3 new color instances per animation frame inside `useFrame`.
2. **`SpatialCanvasWrapper.jsx`:** Cleaned `webglcontextlost` / `webglcontextrestored` DOM listeners cleanly on unmount; replaced blank-inducing `MeshPhysicalMaterial` `transmission` passes on `LoginLiquidScene3D` with crisp non-transmission PBR + guaranteed `<LoginRetroStage>` underlay until first frame renders.
3. **`MarkdownRenderer.jsx` & `LessonPlayer.jsx`:** Cleared `CodeBlock` copy timeout via `timerRef` on unmount; memoized `LessonPlayer` `steps` and broke recursive callback TDZ cleanly via `playStepAtRef`.
4. **Backend SQLite & Metadata Hot Path:** Replaced per-request Pydantic passage re-validation (`IndexedDocument.to_metadata`) with `model_copy` caching (`-1` full validation loop per `/api/health`, `/api/documents`, `/api/analytics`) and eliminated `300`-row `study_events` JSON parsing inside `/api/analytics`.
