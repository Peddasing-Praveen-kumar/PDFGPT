# Spatial Design System — Workshop AI 7.0 (`design/workshop-ai-v7-spatial`)

> **Methodology Credit:** Spatial discipline and surface restraint combine purposeful 3D educational depth with **Damir Sokolovsky's Unslop** design methodology ([heydamir/unslop](https://github.com/heydamir/unslop), CC BY 4.0; notice in [`THIRD_PARTY_NOTICES.md`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/THIRD_PARTY_NOTICES.md)).

Source of truth: [`frontend/src/styles/tokens.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/tokens.css), [`frontend/src/styles.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles.css), and [`frontend/src/components/spatial/`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/MotionPreferences.jsx).

---

## 1. Color Grading & Lighting Tokens

- **Foundation (Light Mode):**
  - Ink `--ink-black` / `--text`: `#161525`
  - Canvas `--canvas-blue`: `#F2F1F8` · Soft lavender `--soft-lavender`: `#DCD7FA`
  - Surface `--surface`: `#FFFFFF` · Subtle inset `--surface-subtle`: `#F7F6FC`
  - Secondary text `--text-secondary`: `#515568`
  - Neutral border `--border`: `#E4E1ED` (`--border-hairline: rgba(22, 21, 37, 0.08)`)
- **Spatial Accents (paired strictly with dark `--on-accent: #161525` ink):**
  - Periwinkle `--periwinkle`: `#97A9FA` · Orchid `--orchid`: `#DA8EF2`
  - Golden amber `--yellow`: `#F3C65D` · Peach `--peach-soft`: `#FFD2BA`
  - Mint `--mint`: `#BCE5D7` · Electric blue `--electric-blue`: `#5478F4`
- **Dark Theme (`[data-theme='dark']`):** Deep obsidian slate canvas `--canvas-blue: #0D0E18`, elevated surface `--surface: #141624`, hairline border `rgba(220, 215, 250, 0.11)`, legible pale text `--text: #F4F3FB`, optional switchable toggle (never forced).

---

## 2. 4-Level Depth Hierarchy & CSS Custom Properties

- `Level 0` (`.depth-level-0`): Background environmental canvas (`#F2F1F8` + subtle lavender/peach light washes on Login stage).
- `Level 1` (`.depth-level-1`, `--shadow-depth-1`): Quiet flat reading surfaces (Chat responses, Evidence Source Panel, Study Notes, Quiz prompts — zero tilt).
- `Level 2` (`.depth-level-2`, `--shadow-depth-2`): Interactive Bento & `SpatialCard` surfaces (`OverviewDashboard`, `AnalyticsView`, `DocumentsView`).
- `Level 3` (`.depth-level-3`, `--shadow-depth-3`): Featured 3D objects (`KnowledgeCube`, `FloatingDocumentStack`, `FloatingScoreTile`, `#161525` Study Next card).
- `Level 4` (`.depth-level-4`, `--shadow-depth-4`): Dialogs, `CommandPalette`, modals.

Perspective, light & motion tokens in `tokens.css`:
`--spatial-perspective: 1100px`, `--tilt-max-deg: 4.5deg`, `--motion-press: 140ms`, `--motion-hover: 190ms`, `--motion-panel: 240ms`, `--motion-page: 210ms`, `--motion-flip: 420ms`.

---

## 3. Reusable Spatial Component Library (`frontend/src/components/spatial/`)

- [`SpatialCard.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/SpatialCard.jsx): Fine-pointer `requestAnimationFrame` CSS-var 3D tilt (`--tilt-rx`, `--tilt-ry`, `--glare-x`, `--glare-y`, zero React state churn).
- [`DepthSurface.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/DepthSurface.jsx): Exports `DepthSurface`, `SpatialButton`, `LayeredPanel`, and `LearningMilestone` (`RecoveryView` completed/current/upcoming spine).
- [`KnowledgeCube.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/KnowledgeCube.jsx): 6-face interactive CSS 3D cube (`PDF`, `AI`, `Q&A`, `Learn`, `Notes`, `Review`).
- [`FloatingDocument.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/FloatingDocument.jsx): Exports `FloatingDocumentStack`, `FloatingScoreTile` (`A+`), and `FloatingVerifiedPill`.
- [`ProgressRing.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/ProgressRing.jsx): Calibrated SVG ring with `tabular-nums` alignment (`OverviewDashboard`, `QuizLabView`).
- [`MotionPreferences.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/MotionPreferences.jsx): `MotionPreferencesProvider` managing `essential | balanced | immersive` graphics modes synced with OS `prefers-reduced-motion` and tab `visibilitychange`.
- [`IntelligenceOrb.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/IntelligenceOrb.jsx) & [`SpatialNavigation.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/SpatialNavigation.jsx) wrapping `AIOrb` and `FloatingNav`.
- [`SpatialLab3DScene.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/SpatialLab3DScene.jsx): Lazy-loaded interactive 3D projection viewport with automatic SVG fallback when WebGL is unavailable.

---

## 4. Typography & Browser Verification

Self-hosted font families verified loaded in live Chrome (`verify_v70_spatial.mjs`, `fontsLoaded`):
- `Outfit`: `true` (display & login headlines)
- `Plus Jakarta Sans`: `true` (16px reading copy, controls, navigation)
- `JetBrains Mono`: `true` (code blocks, CIDR telemetry, tabular numerals)
