# Workshop AI — Cinematic 3D Knowledge Archive Design System

**Branch:** `design/workshop-ai-cinematic-archive`  
**Previous Checkpoints:** [`e63a482`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/CORE_INTEGRITY_REPORT.md) (Ember Spatial Reconstruction) · `952ac65` (Motion Engine) · `c081980` (Ember 3D Edition)  
**Craft Attribution:** Unslop quiet-chrome and anti-slop craft principles adapted from [Damir Sokolovsky (`@heydamir`) — CC BY 4.0](https://github.com/heydamir/unslop).  

---

## 1. Visual Philosophy & Dual-Register System

Workshop AI adapts the **Ethan Vale black spatial archive** language strictly to authentic educational workflows without touching any protected RAG, citation, quiz, flashcard, database, or authentication internals:

1. **Bright Sunlit Alabaster Knowledge Explorer Register** ([`archive.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/archive.css) & [`KnowledgeExplorer.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/archive/KnowledgeExplorer.jsx)):
   - Full-viewport luminous daylight alabaster & sunlit amber studio ground (`#FAF4EC` -> `radial-gradient(#FFFFFF -> #FFF7ED -> #FFE6CB -> #F9D8B5)`) across Splash, Procedural Film Intro, Interactive 3D Fibonacci Explorer, Flat-Grid Archive (`#archive-grid`), and Frosted Ivory FLIP Lightbox (`#archive-lit`).
   - Bright porcelain-and-apricot full-screen clip-path navigation drawer (`#archive-menu`, base `#FFF6EB` -> `#FDE5CA`) with crisp deep charcoal `#161514` Playfair Display titles hovering `#EA580C`.
   - Warm white architectural 3D cards (`#FFFFFF` / `#FFF7ED` / `#FFEAD5`) with warm peach atmospheric depth haze (`rgba(253, 241, 226, var(--d))`), paired with deep espresso `#161514` ink and vibrant `#F97316`/`#EA580C` Ember Orange accents.
   - [`LoginView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/LoginView.jsx) retains the obsidian `#000000`/`#050505`/`#0B0B0B` editorial split stage with interactive 9-card CSS 3D Fibonacci mini-archive (`theme: 'dark'`).
2. **Functional Study Workspace Register** ([`tokens.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/tokens.css)):
   - **Accessible Light Reading Theme (Default for Functional Workspaces):** `#F8F6F2` warm canvas, `#FFFFFF` card surfaces, `#161514` ink, `#686460` secondary copy, and `#E6E2DC` hairlines for high-legibility note reading, citations, quizzes, and mind maps.
   - **Archive Dark Theme (`[data-theme="dark"]`):** `#000000` canvas, `#050505` shell, `#0B0B0B` cards, `#F4F2EF` primary ink, `#8C8783` muted ink, preserving identical structural layout and zero flicker.

---

## 2. Color Tokens (Exact Measured Values)

| Token / Role | Archive & Dark Value | Light Study Mode Value | Verified Usage |
| :--- | :--- | :--- | :--- |
| Ground Canvas (`--archive-bg` / `#archive-stage` vs Dark Study `--canvas`) | Bright Explorer `#FAF4EC` (`rgb(250, 244, 236)`) + `#FFF7ED`/`#FFE6CB` radial · Dark Mode `#000000` | `#F8F6F2` | Explorer stage/grid/splash/intro vs Login & Dark Study shell |
| Menu & Elevated Rail (`#archive-menu` / Dark `--surface-warm`) | Bright Explorer `#FFF6EB` (`rgb(255, 246, 235)`) -> `#FDE5CA` · Dark Mode `#050505` | `#F4F2EF` | `#archive-menu`, Graphite rail, Spotlight banner |
| Card / Auth Surface | Explorer `#FFFFFF`/`#FFF7ED` plates · Login `.login-auth-panel` `#0B0B0B` | `#FFFFFF` | Fibonacci cards, `.login-auth-panel`, study cards |
| Primary Ink | Explorer `#161514` (`rgb(22, 21, 20)`) · Dark Mode `#F4F2EF` | `#161514` (`rgb(22, 21, 20)`) | Display titles, primary body text |
| Muted Ink (`--archive-dim` / `--text-secondary`) | `#8C8783` | `#686460` | Labels, metadata, colophon, muted placeholders |
| Primary Accent (`--brand-orange` / `--primary`) | `#F97316` (`rgb(249, 115, 22)`) | `#F97316` | Active indicators, Login Sign-In CTA (`#050505` ink), active chart bar |
| Accent Support (`--brand-amber` / `--brand-peach`) | `#FFB86B` / `#FFF0E5` | `#FFB86B` / `#FFF0E5` | Orbital highlights, SVG motif rings, hover accents |

---

## 3. Typography Stack & Hierarchies

Loaded self-hosted via [`main.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/main.jsx) and measured live via `document.fonts`:

- **Display Serif (`--serif`):** `'Playfair Display'` (`400`, `400-italic`, `500`), falling back to `'Times New Roman'`, `'Noto Serif Telugu'`, `'Noto Serif Devanagari'`, `serif`.
  - Applied strictly at editorial display scale (`font-weight: 400`, letter-spacing `-0.015em`): Explorer centered headline (`"Knowledge In Every Dimension."`), Splash wordmark, Login hero (`"Your knowledge. Your universe."`), `#archive-menu` navigation items, Lightbox title, and functional workspace `<h1>` titles (`Workshop Overview`).
- **Interface & Body Sans (`--sans`):** `'Inter'` (`300`, `400`, `500`), system fallback chain.
  - Explorer bio notes and caption metadata use light weight (`300`); body text and navigation links use (`400`); buttons and primary controls use medium weight (`500`).
- **Monospace Telemetry (`--font-mono`):** `'JetBrains Mono'` (`400`) with `tabular-nums` for metrics, latency badges, passage counters, and hash digests.

---

## 4. Visual Asset Architecture (`educationalAssets.js`)

[`educationalAssets.js`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/archive/educationalAssets.js) generates clean, self-contained geometric SVG artwork (`3:2` aspect ratio, `viewBox="0 0 520 360"`, dark charcoal `#0B0B0B` / `#121212` plates with crisp `#F4F2EF` and `#F97316` / `#FFB86B` strokes) for all motifs (`collection`, `notebook`, `computer`, `quiz`, `flashcards`, `mindmap`, `sculpture`, `timeline`, `waveform`, `diagrams`, `analytics`, `evidence`, `research`, `progress`, `portrait`). Zero baked SVG text labels or unverified external images exist; card titles/subtitles/notes live exclusively inside the accessible FLIP lightbox metadata grid (`#archive-lit-title`, `#archive-lit-where`, `#archive-lit-note`).

---

## 5. Before -> After Visual Comparison

| Screen | Before (`e63a482`) | After (`design/workshop-ai-cinematic-archive`) |
| :--- | :--- | :--- |
| **Login** | White right auth column + orange 3D vortex canvas ([`01_before_login_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/archive_before/01_before_login_1366.png)) | Full obsidian `#000000`/`#0B0B0B` split chamber with Playfair Display `"Your knowledge. Your universe."`, interactive 9-card CSS 3D Fibonacci mini-archive, and high-contrast `#F97316` Sign-In button ([`01_after_login_black_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/archive_after/01_after_login_black_1366.png)) |
| **Overview (Light)** | Unsettled heading fade without explorer access ([`02_before_overview_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/archive_before/02_before_overview_1366.png)) | Crisp Playfair Display `"Workshop Overview"`, clean `"3D Knowledge Explorer"` action, 4 telemetry cards, zero assistant panels or eyebrow badges ([`02_after_overview_light_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/archive_after/02_after_overview_light_1366.png)) |
| **3D Explorer** | Not present | Bright sunlit alabaster & warm peach gallery (`#FAF4EC` -> `#FFE6CB`), 21-card Fibonacci sphere with atmospheric depth haze, dark `#161514` Playfair headline (`"Knowledge In Every Dimension."`), flat-grid toggle, frosted ivory FLIP Lightbox with `Open Workshop Overview`, and `#FFF6EB` bright mask menu ([`05_after_explorer_sphere_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/archive_after/05_after_explorer_sphere_1366.png)) |
