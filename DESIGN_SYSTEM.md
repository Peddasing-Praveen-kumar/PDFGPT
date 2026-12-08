# Workshop AI — Ultimate Retro 3D Liquid Glass Design System

**Branch:** `design/workshop-ai-retro-liquid-glass` (based cleanly on commit `5bb90a5`)  
**Scope:** Application presentation layer (`body:not(.archive-active)`); `/explorer` (`Knowledge Explorer`) remains strictly isolated under `.archive-active`.  
**Attributions:**
- Unslop UI discipline (9-pass hierarchy, spacing, typography, visual restraint): Damir Sokolovsky (`@heydamir`, CC BY 4.0)
- `LiquidWaveButton` SVG wave geometry & sliding label reveal: SmookyDev ([`uiverse.io/SmookyDev/sharp-stingray-58`](https://uiverse.io/SmookyDev/sharp-stingray-58), MIT License)

---

## 1. Color Palette (`frontend/src/styles/tokens.css`)

| Role | CSS Custom Property | Light Mode Hex | Dark Mode Hex (`[data-theme='dark']`) |
| :--- | :--- | :--- | :--- |
| Primary Paper Ground | `--canvas` | `#F7E6CC` | `#091326` |
| Elevated Warm Paper | `--paper` | `#FFF7EB` | `#0F1E38` |
| Control / Card Surface | `--surface` | `#FFF9F1` | `#132544` |
| Deep Maritime Ink | `--navy` | `#102344` | `#FFF7EB` (text ink) |
| Deepest Navy Shadow / Horizon | `--navy-deep` | `#0B1932` | `#060D1B` |
| Ocean Wave Crest Accent | `--ocean-blue` | `#355D8C` | `#355D8C` |
| Sunset Display / Wave Accent | `--orange` | `#FF7918` | `#FF861F` |
| Primary Button Face | `--orange-bright` | `#FF861F` | `#FF861F` |
| Accessible Amber Ink | `--orange-dark` | `#C84A0A` | `#FFC27D` |
| Translucent Highlight Band | `--amber-glass` | `#FFC27D` | `rgba(255, 134, 31, 0.20)` |
| Warm Peach Tint | `--peach` | `#FFE3BF` | `#2E2017` |

- Semantic status greens (`#15803D`) and danger reds (`#B42318`) are reserved exclusively for real verification badges, alerts, and SM-2 correctness indicators. Zero purple/indigo/blue-violet marketing gradients exist anywhere in the active UI.

---

## 2. Typography Stack (`frontend/src/main.jsx`)

- **Condensed Display (`--font-display`):** `Anton` (`@fontsource/anton/latin-400.css`) — used on uppercase module headlines inside [`StudioEditorialBanner.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/StudioEditorialBanner.jsx) and `.retro-login-display` in [`LoginView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/LoginView.jsx). Rendered size verified at `54.64px` (Login) and responsive `clamp(2.5rem, 4.7vw, 4.65rem)` in module banners.
- **Principal UI & Editorial Sans (`--font-sans`):** `Manrope` (`400`, `500`, `600`, `700` via `@fontsource/manrope`) — crisp legibility across navigation, form inputs, descriptions, quiz options, and chat messages with regional fallbacks (`Noto Sans Telugu`, `Noto Sans Devanagari`, `Nirmala UI`).
- **Monospace Technical Metadata (`--font-mono`):** `JetBrains Mono` (`@fontsource/jetbrains-mono/latin-400.css`) — telemetry pills, keycaps (`⌘K`), CI/CD hashes, batch estimates, and CIDR subnetting outputs.
- **Knowledge Explorer Isolation:** `Playfair Display` + `Inter` remain strictly scoped to `/explorer` (`body.archive-active`).

---

## 3. Liquid Glass Material Specification ([`LiquidGlass.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/LiquidGlass.jsx))

- **Translucent Warm Glass Surface (`.retro-glass`):**
  - `background: linear-gradient(145deg, rgba(255, 251, 245, 0.82), rgba(255, 243, 224, 0.58))`
  - `backdrop-filter: blur(18px) saturate(155%)` (verified `blur(18px) saturate(1.55)` on toolbar/login pane and `blur(22px) saturate(1.65)` on `CommandPalette` and `PasteNotesModal`)
  - Specular highlight inner ring + soft `#102344` contact drop shadow
  - Non-interactive glare layer (`pointer-events: none` on `.retro-glass-glare`)
- **Graceful Degradation:**
  - `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` falls back cleanly to solid `#FFF9F1` paper.
  - `[data-graphics='essential']` disables `backdrop-filter: blur(...)` (`none` verified in Playwright) and stops CSS float animations.

---

## 4. Reusable Retro Component Architecture

| Component | Source | Purpose |
| :--- | :--- | :--- |
| `LiquidWaveButton` | [`LiquidWaveButton.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/LiquidWaveButton.jsx) | Uiverse `sharp-stingray-58` adaptation with `useId()` unique SVG wave gradient IDs and accessible screen-reader labels |
| `LiquidGlassSurface`, `LiquidGlassInput`, `LiquidGlassMenu`, `LiquidGlassDialog`, `GlassButton`, `GlassIconButton`, `StudioLearningLogo` | [`LiquidGlass.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/LiquidGlass.jsx) | Translucent StudioToolbar, Search trigger, Command Palette menu, Paste Notes dialog, secondary buttons, folded geometric chevron brand mark |
| `StudioEditorialBanner` | [`StudioEditorialBanner.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/StudioEditorialBanner.jsx) | 7-layer hero banner (paper ground, static subtle dot grain, striped sunset sun, dimensional illustration, Ocean Blue + Deep Navy SVG waves, two-tone `Anton` headline with screen-reader unified label, navy horizon subtitle band) + automatic `compact` collapse on generated outputs |
| `LayeredIllustration`, `RetroStripedSunset` | [`LayeredIllustration.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/retro/LayeredIllustration.jsx) | Dimensional extruded SVG/CSS artwork for `mindmap`, `lessons` (3 exploded isometric planes), `flashcards` (ruled stack + navy starburst), `quiz`, `recovery`, `tutor`, `notes`, `voice`, `labs` |
| `StudioSubNav` | [`StudioSubNav.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/bento/StudioSubNav.jsx) | Collapsible vertical left Learning Studio navigation card with Deep Navy active capsule and `#FF7918` notch |
