# Workshop AI — UILORA PAPER GLASS MAX Design System

**Branch:** `design/workshop-ai-uilora-paper-glass-max` (branched from `49eb51f`, Core Lock verified back to `5bb90a5`)  
**Scope:** Application presentation layer (`body:not(.archive-active)`); `/explorer` (`Knowledge Explorer`) remains strictly isolated under `.archive-active`.  
**Attributions & References:**
- Primary UI Reference: Adapted Uilora Paper Glass system (`PaperGlass.jsx` for React 19 + Vite + Tailwind CSS v4 without sample Treasury/Worker/Admin mock data)
- Unslop UI Methodology (typography/spacing/anti-slop discipline): Damir Sokolovsky (`@heydamir`, CC BY 4.0)
- `LiquidWaveButton` wave mechanics: SmookyDev ([`uiverse.io/SmookyDev/sharp-stingray-58`](https://uiverse.io/SmookyDev/sharp-stingray-58), MIT License)

---

## 1. Color Palette ([`frontend/src/styles/tokens.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/tokens.css))

| Role | Token / Value | Light Mode (`#F0F4F8` Paper) | Dark Mode (`[data-theme='dark']`) |
| :--- | :--- | :--- | :--- |
| Primary Dotted Canvas | `--pg-paper` / `.bg-dots` | `#F0F4F8` (`#CBD5E1` `2px` radial dots / `30px`) | `#0F172A` (`#1E293B` `2px` radial dots / `30px`) |
| Crisp Ink Outline & Shadows | `--ink-border` | `#000000` (`3px` solid, `3px–6px` offset shadow) | `rgba(248, 250, 252, 0.34)` / `#020617` shadow |
| Frosted HybridCard Surface | `--pg-glass` | `rgba(255, 255, 255, 0.65)` + `blur(24px)` | `rgba(15, 23, 42, 0.84)` + `blur(24px)` |
| Ambient Blur Blobs | `.pg-blob--blue` / `--pink` | `#60A5FA` (`0.24`), `#F472B6` (`0.22`) | Retained subtly at blur `100px` |
| Workshop AI Brand Accent | `--orange` / `#FF7918` | `#FF7918` (Black `#000000` ink on `#FF7918` CTA) | `#FF7918` (active pill & primary action fill) |
| Pastel Tints | Blue / Pink / Yellow | `#EFF6FF` / `#FDF2F8` / `#FEFCE8` + `#FACC15` | Dark Slate cards + `#FACC15` / `#FF7918` highlights |

---

## 2. Typography Stack ([`frontend/src/main.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/main.jsx))

- **Headings, Navigation, Cards, Forms & CTAs:** `Fredoka` (`@fontsource/fredoka/latin-{400,500,600,700}.css`) — loaded & verified in `document.fonts`.
- **Handwritten Annotations & Chart Ticks (`.font-sketch`):** `Gochi Hand` (`@fontsource/gochi-hand/latin-400.css`) — Overview subtitle underline, Recharts axis labels, and full editorial banner descriptions.
- **Long-Form AI Answers & Cited Quotes:** `Geist Variable` (`@fontsource-variable/geist/wght.css`, weights `100 900`) — crisp reading clarity inside `.msg-assistant`, `.indexed-passage-item`, and `.study-notes-content`.
- **Code Blocks & Keycaps:** `JetBrains Mono` (`@fontsource/jetbrains-mono/latin-400.css`).
- **Knowledge Explorer Isolation:** `Playfair Display` + `Inter` remain strictly scoped inside `body.archive-active` (`/explorer`).

---

## 3. Core Paper Glass Component Primitives ([`PaperGlass.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/ui/PaperGlass.jsx))

| Primitive | Behavior & Implementation | Degradation / Accessibility |
| :--- | :--- | :--- |
| `HybridCard` | Translucent frosted surface (`backdrop-blur-xl`), SVG `feTurbulence` paper grain overlay (`pointer-events-none`), `3px` black outline, hard shadow, spring reveal (`interactive={false}` on reading panels/forms) | `[data-graphics='essential']` drops blur (`none`) with solid `--paper`; respects `reducedMotion` |
| `Sticker` | Draggable Framer Motion pill (`dragConstraints: -10..10`, `whileDrag: scale 1.1`, rotated stamp accent) | `drag` disabled cleanly under `reducedMotion` and jsdom tests |
| `DoodleButton` | Navigation rail & Studio subnav pill; black fill + white `Fredoka` label + yellow `#FACC15` icon when active | Keyboard accessible, explicit `aria-current="page"` / `active` state |
| `TimeToggle` & `SketchDot` | `Bar`/`Area` Recharts chart mode switcher (`is-active` black/white contrast) + custom `SketchDot` highlighting peak vertices (`> 75%` max in `#FACC15`) | Paired with `.chart-sr-summary` text metrics below charts |
| `PaperGlassEnvironment` | Dotted `#F0F4F8` / `#0F172A` fixed backdrop + soft blue/pink/orange ambient blobs (`pointer-events: none`) | Pauses keyframes on `document.hidden`, `essential` mode, and `reducedMotion` |
