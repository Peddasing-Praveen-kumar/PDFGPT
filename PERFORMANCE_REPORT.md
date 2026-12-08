# Performance & Bundle Report — Workshop AI Cinematic 3D Knowledge Archive

**Branch:** `design/workshop-ai-cinematic-archive`  
**Build Tooling:** `vite v6.4.6` production bundle (`npm run build`)

---

## 1. Post-Final-Edit Production Bundle Metrics

Executed after all UI and Critic Pass 2 fixes (`3347 modules transformed` in **`32.19s`**, exit `0`):

| Asset / Chunk | Minified Size | Gzip Size | Notes |
| :--- | :---: | :---: | :--- |
| `dist/assets/index-CjS4S1DZ.js` | `556.32 kB` | `174.20 kB` | Core React application + navigation + theme controller |
| `dist/assets/index-p9KQPLYQ.css` | `208.70 kB` | `37.97 kB` | Combines `tokens.css`, `styles.css`, `reconstruction.css`, and `archive.css` |
| `dist/assets/KnowledgeExplorer-BktWgj_F.js` | **`26.42 kB`** | **`8.89 kB`** | Lazy-loaded pure CSS 3D Fibonacci Explorer (zero Three.js download required) |
| `dist/assets/educationalAssets-Cmb0HzZL.js` | `17.78 kB` | `5.53 kB` | Inline procedural educational SVG artwork registry |
| `dist/assets/OverviewDashboard-CE9cwkuc.js` | `17.39 kB` | `4.86 kB` | Clean decluttered dashboard without WebGL/assistant weight |
| `dist/assets/LoginView-Gd5fAHcf.js` | `9.59 kB` | `3.54 kB` | Includes interactive CSS 3D Fibonacci mini-archive (zero Three.js mount) |
| `dist/assets/ThreeHeroScene-DSqb_QxZ.js` | `5.00 kB` | `2.21 kB` | Lazy-loaded Landing 3D sculpture |
| `dist/assets/ThreeIntelligenceOrb-Bp8ISn7b.js` | `6.77 kB` | `2.50 kB` | Lazy-loaded Voice Tutor ambient orb only |
| `dist/assets/SpatialCanvasWrapper-BmPdkULl.js` | `847.79 kB` | `228.42 kB` | Lazy WebGL runtime; never loaded on Login, Overview, Chat, or Knowledge Explorer |
| `dist/assets/CartesianChart-DhUomPWB.js` | `397.41 kB` | `113.43 kB` | Lazy Recharts analytics chunk |
| `dist/assets/MindMapView-2eqlKCii.js` | `248.62 kB` | `85.18 kB` | Lazy ReactFlow chunk (`+15.14 kB` `MindMapView-CGuSgA2m.css`) |

### Self-Hosted Latin WOFF2 Font Payloads (`vite build`)
- `playfair-display-latin-400-normal-CFtfchNt.woff2`: `21.86 kB`
- `playfair-display-latin-400-italic-LeeEXsx5.woff2`: `21.88 kB`
- `playfair-display-latin-500-normal-DIxvyhka.woff2`: `23.05 kB`
- `inter-latin-400-normal-C38fXH4l.woff2`: `23.66 kB`
- `inter-latin-300-normal-BVlfKGgI.woff2`: `23.92 kB`
- `inter-latin-500-normal-Cerq10X2.woff2`: `24.27 kB`
- `jetbrains-mono-latin-400-normal-V6pRDFza.woff2`: `21.17 kB`

---

## 2. Runtime Optimizations & Memory Discipline

- **Pure CSS 3D Hardware Acceleration on Login & Knowledge Explorer:** Switching Login and Knowledge Explorer to CSS 3D perspective transforms eliminates WebGL shader compilation and Three.js `847.79 kB` bundle loading until entering Landing or Voice Tutor / Concept Lab views.
- **Asset Downscaling & StrictMode Safe `blob:` Cache (`useAssetPreloader.js`):** Responsive texture caps (`420px` <= `380px`, `520px` <= `640px`, `640px` <= `900px`, `760px` desktop) render to WebP `0.88` blobs stored in a ref map and revoked strictly on final component unmount.
- **Zero-Allocation `rAF` Camera Loop (`usePointerRotation.js`):** Caches per-card formatted `--d` and `opacity` strings to skip redundant DOM style writes and trigger zero React re-renders during sphere drag or inertia.
- **Scoped Lifecycle Cleanup:** Leaving Explorer cleans all `archive-*` body classes and restores `document.documentElement.style.overflow` cleanly (`rootOverflow: ""`).
