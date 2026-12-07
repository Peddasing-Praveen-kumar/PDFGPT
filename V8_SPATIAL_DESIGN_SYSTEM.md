# Workshop AI 8.0 — Spatial Design System

**Identity:** `WORKSHOP AI 8.0 — SPATIAL LEARNING OPERATING SYSTEM`  
**Brand Wordmark:** `workshop.` · **Tagline:** *"Miss a workshop, not the knowledge."*  
**Design Methodology Attribution:** Informed by **Damir Sokolovsky** (`@heydamir`, Unslop — CC BY 4.0) paired cleanly with purposeful React Three Fiber 3D depth.

---

## 1. Three-Layer Spatial Architecture

- **Layer A — 3D Environmental Layer (`frontend/src/components/spatial/three/`):** Lazy-loaded React Three Fiber / Three.js scenes (`ThreeHeroScene`, `ThreeLoginScene`, `ThreeIntelligenceOrb`, `ThreeMindMapScene`) gated by WebGL capability probing (`webglCapability.js`), `WebGLErrorBoundary`, DPR caps (`[1, 1.75]`), and `IntersectionObserver` pausing.
- **Layer B — Spatial Interface Layer (`tokens.css`, `styles.css`, `MotionPreferences.jsx`):** Porcelain & glass surfaces (`backdrop-filter: blur(14px)`), crisp 4-level shadow hierarchy (`depth-level-0`..`4`), subtle fine-pointer card tilt (`SpatialCard`), and zero-noise corner lighting.
- **Layer C — Semantic Functional Application:** Document-grounded Hybrid RAG chat, source citations, SM-2 flashcards, mixed assessment quiz lab, custom generation controls, and interactive concept labs — all 100% functional even with WebGL disabled or in `Essential` static mode.

---

## 2. Color Grading & Dark Mode (`frontend/src/styles/tokens.css`)

| Role | Light Token | Hex | Dark Token Override | Hex |
|---|---|---|---|---|
| Outer Canvas | `--canvas-bg` / `--canvas-blue` | `#F8F9FC` / `#EEF1FB` | `--canvas-bg` | `#0B0D17` |
| Porcelain Surface | `--surface` / `--surface-subtle` | `#FFFFFF` / `#F4F6FB` | `--surface` / `--surface-subtle` | `#131626` / `#1B1F34` |
| Primary Ink & Body | `--text` / `--text-secondary` | `#161827` / `#50566D` | `--text` / `--text-secondary` | `#F2F4FB` / `#C1C7DE` |
| Borders | `--border` | `#E0E4EE` | `--border` | `rgba(218, 213, 252, 0.12)` |
| Sapphire Accent | `--sapphire` (`--electric-blue`) | `#5374F4` | `--sapphire` | `#6E8DFF` |
| Spatial Support Accents | `--periwinkle` / `--lavender` / `--yellow` / `--peach-soft` / `--mint` / `--glacier` | `#A5B8FF` / `#DAD5FC` / `#F3C65D` / `#FFD2BA` / `#BCE5D7` / `#DCEEFF` | Calibrated translucent / dark tints keeping `--on-accent: #161827` on pastel fills | Verified AA contrast |

---

## 3. Material Language

- **Ceramic:** Soft architectural matte Porcelain (`--mat-ceramic-bg`, crisp `1px` hairline rim `--mat-ceramic-border`, top bevel highlight `--mat-ceramic-highlight`) used for shells, dashboard cards, and Three.js knowledge prism facets.
- **Holographic Glass:** Subtle translucent navigation bar (`--mat-glass-bg`) and Three.js physical transmission spheres (`transmission: 0.25–0.32`, `clearcoat: 0.9–1.0`) for hero & AI Orb cores.
- **Brushed Metallic:** Sapphire-tinted borders (`--mat-metallic-edge`) and Three.js low-roughness torus rings (`metalness: 0.55–0.72`, `roughness: 0.22`).
- **Paper:** Opaque crisp reading surfaces (`--mat-paper-bg`), stacked `FloatingDocumentStack`, and dual-sided ceramic flashcard faces (`backface-visibility: hidden`).

---

## 4. Typography & Spacing Scale

- **Families:** `Outfit` (display & KPIs, tabular-nums enabled), `Plus Jakarta Sans` (UI & readable body copy), `JetBrains Mono` (code, passage IDs, metrics).
- **Fluid Scale:** `--text-hero: clamp(2.125rem, 4.35vw, 4.25rem)`, `--text-greeting: clamp(1.5rem, 2.25vw, 2.1875rem)`, `--text-stat: clamp(1.9rem, 2.4vw, 2.5rem)`, `--text-body: 1rem`.
- **Spacing:** 8px rhythm (`4px` to `64px` custom variables `--space-1`..`--space-16`).
