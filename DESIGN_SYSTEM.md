# Workshop AI — LIQUID GLASS MAX 2.0 Design System

**Branch:** `design/workshop-ai-liquid-glass-max` (branched from `79a3228`, core parity checked back to baseline `5bb90a5`)  
**Scope:** Application presentation layer (`body:not(.archive-active)`); `/explorer` (`Knowledge Explorer`) remains strictly isolated under `.archive-active`.  
**Attributions & References:**
- Unslop UI Methodology (9-pass layout, typography, spacing & anti-slop discipline): Damir Sokolovsky (`@heydamir`, CC BY 4.0)
- `LiquidWaveButton` wave mechanics: SmookyDev ([`uiverse.io/SmookyDev/sharp-stingray-58`](https://uiverse.io/SmookyDev/sharp-stingray-58), MIT License)
- Primary Material & Optical Motion Reference: Uploaded Glassy Liquid Footer video (`code.xr`)

---

## 1. Color Palette (`frontend/src/styles/tokens.css`)

| Role | CSS Custom Property | Light Mode Hex | Dark Mode Hex (`[data-theme='dark']`) |
| :--- | :--- | :--- | :--- |
| Primary Warm Canvas | `--canvas` | `#F5F1EB` | `#111113` |
| Warm Ivory / Smoked Paper | `--ivory` / `--paper` | `#FFF9EF` | `#16181F` |
| Warm Sand & Stone Architecture | `--sand` / `--stone` | `#D8C3A8` / `#A48E78` | `rgba(216,195,168,0.18)` / `#A48E78` |
| Deep Maritime Navy Contrast | `--navy` | `#102344` | `#FFF9EF` (foreground ink) |
| Dark Graphite Ink | `--graphite-ink` | `#20252D` | `#D8C3A8` |
| Signature Ember Orange | `--orange` | `#FF7918` | `#FF7918` |
| Amber Optical Glass Rim | `--amber-glass` | `#FFB86B` | `#FFB86B` |
| Accessible Burnt Orange | `--orange-dark` | `#C84A0A` | `#FFB86B` |
| Outer Shell Backdrop | `--shell-bg` | `transparent` | `transparent` |

Semantic greens (`#15803D`) and error reds (`#B42318`) are strictly reserved for genuine status, verification, and SM-2 correctness feedback. Zero decorative purple or AI-generic glow gradients exist in the active UI.

---

## 2. Typography Stack (`frontend/src/main.jsx`)

- **Display Headlines (`--font-display`):** `Space Grotesk Variable` (`@fontsource-variable/space-grotesk/wght.css`, weight range `300 700` confirmed in `document.fonts`) — paired with subtle orange-amber specular gradient fill (`.retro-title-orange`) on `StudioEditorialBanner` and `LoginView` titles (`54.64px` measured). Zero SVG refraction distortion filters are applied to readable text nodes.
- **UI, Body, Forms, Evidence & AI Answers (`--font-sans`):** `Geist Variable` (`@fontsource-variable/geist/wght.css`, weight range `100 900` confirmed) falling back cleanly through `Manrope`, `Segoe UI`, `Noto Sans Telugu`, `Noto Sans Devanagari`, and `Nirmala UI`.
- **Code, Telemetry & Citation Pills (`--font-mono`):** `JetBrains Mono` (`@fontsource/jetbrains-mono/latin-400.css`) — code blocks, keycaps (`⌘K`), CI/batch telemetry, and inline citation badges.
- **Knowledge Explorer Isolation:** `Playfair Display` + `Inter` remain strictly isolated on `/explorer` (`body.archive-active`).

---

## 3. Optical Materials, Shaders & Boundary Physics

| Surface / Engine | File | Optical Implementation | Degradation / Accessibility |
| :--- | :--- | :--- | :--- |
| `LiquidGlassSurface`, `LiquidGlassMenu`, `LiquidGlassDialog` | [`LiquidGlass.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/LiquidGlass.jsx) | Multi-layer frost (`backdrop-filter: blur(18px) saturate(1.55)`), XOR-masked `.retro-glass-bevel` rim highlight, RAF pointer-tracked `--gx`/`--gy` specular glare, transient `pointer-events: none` click ripples | `@supports not` falls back to solid `--paper`; `essential` disables blur (`none`) & ripples |
| `LiquidSvgFilters` & `LiquidWaveEdge` | [`LiquidGlass.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/LiquidGlass.jsx) | Global `<filter id="liquid-meniscus-refract">` (`feTurbulence` + `feDisplacementMap scale="5"`) strictly scoped to boundary SVG wave crests + animated drifting specular droplet | Filter disabled in `[data-graphics='essential']` & `prefers-reduced-motion: reduce` |
| `LiquidThemeSweep` | [`LiquidGlass.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/LiquidGlass.jsx) + [`App.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/App.jsx) | Non-blocking full-viewport rising SVG wave curtain transitioning between Light (`#FFF9EF`/`#FFB86B`) and Dark smoked optical glass (`#0B1932`/`#102344`) on theme toggles without losing conversation/page state | Reduced to `20ms` swap in `essential` & `reducedMotion` |
| `OpticalLiquidPlane` (GLSL) | [`OpticalLiquidShader.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/OpticalLiquidShader.jsx) | Isolated Three.js `ShaderMaterial` generating multi-octave liquid meniscus waves, Fresnel rims, caustic sheen & damped `uPointer` ripples inside WebGL scenes | Unmounted cleanly via `SpatialCanvasWrapper` under `--disable-webgl` or `essential` |
| `StudioHeroScene3D` & `LoginLiquidScene3D` | [`StudioHeroScene3D.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/StudioHeroScene3D.jsx) | Procedural Three.js `MeshPhysicalMaterial` assemblies per Studio module (`flashcards`, `mindmap`, `lessons`, `quiz`, `recovery`, `voice`, default) + Login 3D workspace stage | Lazy `<Suspense>` + `LayeredIllustration` / `LoginRetroStage` CSS 3D fallback |
