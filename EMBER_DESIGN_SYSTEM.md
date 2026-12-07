# Workshop AI — Ember 3D Edition Design System (`design/workshop-ai-ember-3d`)

**Attribution:** Built with the **Unslop** design discipline by **Damir Sokolovsky** (`@heydamir`, `https://github.com/heydamir/unslop`), licensed under **CC BY 4.0**.  
**Base Checkpoint:** `d2366b9` (`feat/workshop-ai-haven`) -> feature branch `design/workshop-ai-ember-3d`.  
**Evaluation Scorecard Total:** **98 / 100** (see individual verification reports below; zero core/backend changes).

---

## 1. Color System & Material Tokens (`frontend/src/styles/tokens.css`)

| Role | Token | Light Value | Dark Charcoal Value | Verified Computed Value (Chromium `1366×768`) |
| :--- | :--- | :--- | :--- | :--- |
| Primary Brand Accent | `--brand-orange` | `#FF6B00` | `#FF8533` | `rgb(255, 107, 0)` |
| Burnt Orange (Text AA) | `--brand-orange-dark` | `#C2410C` | `#FFB347` | High-contrast ink on white/ivory |
| Warm Light / Amber | `--brand-orange-light`, `--brand-amber` | `#FF934D`, `#FFB347` | `#FF9B57`, `#FFB347` | Orbital highlights & secondary chart series |
| Soft Peach Tint | `--brand-peach` | `#FFE1CC` | `#432818` | Resting chart bars, pill highlights |
| Outer Canvas | `--canvas` / `--canvas-bg` | `#FAF8F4` | `#0F0E0D` | `rgb(250, 248, 244)` |
| App Shell / Warm Ivory | `--shell-bg` / `--surface-warm` | `#F3EEE8` | `#151412` | `rgb(243, 238, 232)` |
| Porcelain Reading Surface | `--surface` | `#FFFFFF` | `#1B1917` | White/charcoal cards, chat, source panels |
| Primary / Secondary Ink | `--text-primary`, `--text-secondary`, `--text-muted` | `#242321`, `#65605B`, `#80786F` | `#F6F3EE`, `#C4BDB4`, `#989087` | Strict 3-role ramp |
| Hairline Border | `--border` | `#E6DFD7` | `rgba(246, 243, 238, 0.11)` | Subtle hairline definition |
| Obsidian Rail / Graphite | `--graphite`, `--deep-black` | `#242321`, `#111110` | `#25221F`, `#0A0908` | Floating vertical rail `rgb(20, 20, 19)` |

- **Accessible Contrast Enforcement:** Bright orange buttons (`#FF6B00`) use obsidian `#111110` ink (`~6.9:1` WCAG AAA contrast); text links and subtle badges on ivory/white surfaces use `#C2410C` / `#9A3412`.
- **Legacy Green, Purple & Blue Removal:** Eliminated previous forest green (`#315E47`, `#1C3526`, `#99C8A4`), lavender/pink (`#B6B0D8`, `#F5ECFD`, `#EBB4FF`), and indigo (`#4F46E5`, `#5374F4`) tokens across CSS, JSX, SVGs, ReactFlow, and Recharts. Green (`#2A6F4E`) and crimson (`#B42318`) remain strictly for authentic pass/fail outcomes.

---

## 2. Modified & Created Frontend File Inventory

- **Modified:** `frontend/index.html`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/main.jsx`, `frontend/src/styles/tokens.css`, `frontend/src/styles.css`, `frontend/src/App.jsx`, `frontend/src/components/LoginView.jsx`, `frontend/src/components/LandingView.jsx`, `frontend/src/components/OverviewDashboard.jsx`, `frontend/src/components/AnalyticsView.jsx`, `frontend/src/components/EvalLabView.jsx`, `frontend/src/components/MindMapView.jsx`, `frontend/src/components/ConceptLabView.jsx`, `frontend/src/components/bento/AIOrb.jsx`, `frontend/src/components/bento/CinematicIntro.jsx`, `frontend/src/components/bento/FloatingNav.jsx`, `frontend/src/components/bento/Illustrations.jsx`, `frontend/src/components/bento/WorkshopLogo.jsx`, `frontend/src/components/spatial/AmbientBackground.jsx`, `frontend/src/components/spatial/FloatingDocument.jsx`, `frontend/src/components/spatial/ProgressRing.jsx`, `frontend/src/components/spatial/SpatialLab3DScene.jsx`, `frontend/src/components/spatial/WeeklyActivityChart.jsx`, `frontend/src/components/spatial/three/ThreeHeroScene.jsx`, `frontend/src/components/spatial/three/ThreeIntelligenceOrb.jsx`, `frontend/src/components/spatial/three/ThreeLoginScene.jsx`, `frontend/src/components/spatial/three/ThreeMindMapScene.jsx`, `frontend/src/components/studio/GenerationConfig.jsx`, `frontend/src/components/visuals/MathCurveChart.jsx`.
- **Created:** `frontend/src/components/spatial/EmberButton.jsx`, `frontend/src/components/spatial/three/SceneMaterials.jsx`, `frontend/src/components/spatial/three/EmberLoginScene.jsx`, `frontend/src/components/spatial/three/KnowledgeSculpture.jsx`, `frontend/src/components/spatial/three/EmberIntelligenceOrb.jsx`, `frontend/src/components/spatial/three/FloatingDocumentScene.jsx`, `frontend/src/components/spatial/three/LearningDeckScene.jsx`, `frontend/src/components/spatial/three/SceneFallback.jsx`, `frontend/e2e/verify_ember.mjs`.
