# Performance & Bundle Report — Workshop AI Premium 3D Reconstruction

**Branch:** `design/workshop-ai-premium-reconstruction`  
**Build Tooling:** `vite v6.4.6` production bundle (`npm run build`)

---

## 1. Post-Final-Edit Bundle Metrics

Executed after final component and CSS edits (`3331 modules transformed` in **`9.94s`**, exit `0`):

| Asset / Chunk | Minified Size | Gzip Size | Notes |
| :--- | :---: | :---: | :--- |
| `dist/assets/index-D5LOdbQq.js` | `556.18 kB` | `174.28 kB` | Shared React + Motion shell |
| `dist/assets/index-Cjk6Fa4Y.css` | `174.35 kB` | `32.11 kB` | Includes `tokens.css`, `styles.css`, and `reconstruction.css` |
| `dist/assets/OverviewDashboard-uVoFbs7b.js` | **`17.16 kB`** | **`4.81 kB`** | **Reduced from `19.87 kB` (`5.91 kB` gzip)** after Overview AI Assistant removal |
| `dist/assets/LoginView-DXwb2nrr.js` | `8.86 kB` | `3.25 kB` | Calm login split panel |
| `dist/assets/ThreeLoginScene-ByCjHPyc.js` | `3.59 kB` | `1.62 kB` | Lazy-loaded 3D login sculpture (`40` max glints, `1` instanced turbine draw call) |
| `dist/assets/ThreeHeroScene-dF2SIVo3.js` | `2.50 kB` | `1.16 kB` | Lazy-loaded landing 3D hero sculpture |
| `dist/assets/ThreeIntelligenceOrb-hlGm_Kyi.js` | `6.77 kB` | `2.50 kB` | Lazy-loaded exclusively inside Voice Tutor room (zero mount cost on Overview) |
| `dist/assets/SpatialCanvasWrapper-ByFujqK4.js` | `847.79 kB` | `228.42 kB` | Lazy WebGL runtime; skipped in `Essential` mode & `prefers-reduced-motion` |
| `dist/assets/CartesianChart-CdzEntKp.js` | `397.41 kB` | `113.43 kB` | Lazy Recharts module |
| `dist/assets/MindMapView-3sNhAl2k.js` | `248.62 kB` | `85.18 kB` | Lazy ReactFlow module (`+15.14 kB` CSS) |

Self-hosted WOFF2 subsets loaded cleanly:
- `geist-latin-wght-normal` (`29.40 kB`), `space-grotesk-latin-wght-normal` (`22.29 kB`), `jetbrains-mono-latin-400-normal` (`21.17 kB`).

---

## 2. Runtime Performance & WebGL Restraint

- **Zero Overview WebGL Overhead:** Removing the AI Assistant & `AIOrb` from Overview cut the Overview initial render down to `0` `<canvas>` contexts (`overviewCanvasCount: 0`), freeing GPU memory for dedicated studio rooms (`Voice Tutor`, `Landing`, `Concept Labs`).
- **Compositor-Only Transitions:** Continuous CSS motion uses GPU-composited `transform`, `opacity`, `clip-path`, and SVG `stroke-dashoffset`.
- **Chatbot Performance Protection:** `AI Chat` keeps WebGL unmounted, disables staggered chat text delays, and bounds the composer (`bottom: 752px <= 768px` viewport height on `1366×768`).
