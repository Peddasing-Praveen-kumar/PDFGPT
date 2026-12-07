# Workshop AI 8.0 — Performance & Bundle Architecture Report

**Measured Tool:** `vite build` (`vite v6.4.6`, executed post final frontend edit)

---

## 1. Production Bundle Metrics

| Chunk / Asset | Raw Size | Gzip Size | Load Strategy |
|---|---|---|---|
| `dist/index.html` | `0.96 kB` | `0.56 kB` | Document root |
| Initial CSS (`index-DbjWqYgW.css`) | `101.17 kB` | `18.67 kB` | Critical UI styles + tokens |
| Initial App JS (`index-xtgJLwLi.js`) | **`513.39 kB`** | **`160.71 kB`** | Core Chat & App shell (zero Three.js bytes!) |
| Lazy R3F Three.js Vendor (`SpatialCanvasWrapper-R8N3zYnC.js`) | `847.75 kB` | `228.39 kB` | Loaded ONLY dynamically when 3D scene mounts |
| Lazy `ThreeHeroScene` / `ThreeLoginScene` / `ThreeIntelligenceOrb` | `2.04–2.24 kB` each | `0.96–1.08 kB` | Deferred `React.lazy` chunks |
| Lazy `ThreeMindMapScene` | `45.26 kB` | `14.40 kB` | Loaded only when user enables `3D Orbit` in Mind Maps |
| Lazy `GenerationConfig` | `6.32 kB` | `2.24 kB` | Loaded across Studio generation views |
| Lazy `FlashcardsView` / `QuizLabView` / `OverviewDashboard` | `12.66–19.55 kB` | `4.52–5.71 kB` | Per-route code split |

**Delta vs Baseline:** Main initial app bundle stayed at `513.39 kB` (`+6.34 kB` raw / `+1.93 kB` gzip vs `507.05 kB` baseline), ensuring the entire `~848 kB` Three.js + React Three Fiber payload never blocks initial Chat rendering.

---

## 2. Runtime GPU & CPU Guards

- **Zero-Three WebGL Prober (`webglCapability.js`):** Checks `webgl2`/`webgl` cleanly without bundling `@react-three/fiber` and skips JSDOM overhead automatically.
- **DPR Scaling:** `<Canvas dpr={[1, maxDpr]}>` caps at `1.4` (`Balanced`) and `1.75` (`Immersive`).
- **Frame Throttling & Lifecycle:** `IntersectionObserver` switches `frameloop` from `"always"` to `"demand"` when scrolled offscreen or tab hidden; `useFrame` clamps delta (`Math.min(delta, 0.05)`) cleanly.
- **Essential & Reduced Motion:** `Essential` mode unmounts WebGL canvases completely and freezes CSS animations.
