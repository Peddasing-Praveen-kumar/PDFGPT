# Ember Cinematic Motion Design System

**Project:** Workshop AI — Ember Cinematic Motion Engine  
**Branch:** `feat/ember-motion-engine` (branched from `c081980`)  
**Design Attribution:** Built with Haven composition & spacing discipline paired with Unslop (`heydamir/unslop`) layout and motion hierarchy rules by **Damir Sokolovsky (`@heydamir`)** under **CC BY 4.0**.  

---

## 1. Philosophy & Architecture

The Ember Cinematic Motion Engine operates strictly as a decoupled presentation layer inside [`MotionEngine.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/motion/MotionEngine.jsx), [`tokens.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/tokens.css), and [`styles.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles.css). Zero backend endpoints, database schemas, RAG retrieval functions, or prompt generators were altered.

- **Palette Anchor:** Ember Orange (`#FF6B00`), Burnt Orange (`#C2410C`), Amber (`#FFB347`), Peach (`#FFE1CC`), Ivory (`#FAF8F4`), Porcelain (`#FFFFFF`), Graphite (`#242321`), Deep Charcoal (`#111110`).
- **Typography Anchor:** `Space Grotesk Variable` (display), `Geist Variable` (UI/prose), `JetBrains Mono` (code/tabular metrics).

---

## 2. Motion Duration & Easing Tokens ([`tokens.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/tokens.css))

| Token | Value | Purpose |
| :--- | :--- | :--- |
| `--motion-micro` | `130ms` | Button active compression (`scale(0.955)`), instant control border/color states |
| `--motion-quick` | `210ms` | Hover lift, overshoot spring release, icon state morph (`MotionIcon`), numeric step bump |
| `--motion-standard` | `290ms` | Controlled view transitions (`MotionPage variant="slide"`), card hovers |
| `--motion-panel` | `360ms` | Pop-in cards (`MotionCard`), linear progress fills, counter updates |
| `--motion-cinematic` | `680ms` | Post-auth `LiquidTransition` + dashboard `zoom-through` spatial settle |
| `--ease-entrance` | `cubic-bezier(0.16, 1, 0.3, 1)` | Decisive deceleration for panels, masks, SVG stroke draw |
| `--ease-overshoot` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Tactile spring overshoot on buttons, modal pop-ins, option chips |

---

## 3. Centralized Exported Primitives ([`MotionEngine.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/motion/MotionEngine.jsx))

| Primitive | Role | Reduced Motion / `Essential` Behavior |
| :--- | :--- | :--- |
| `MotionProvider` | Root context + Framer Motion `<MotionConfig reducedMotion="user">` | Forces reduced motion globally |
| `MotionButton` | Unifies `EmberButtonBase`, `MotionIcon`, variant aliases, overshoot hover/press | Static instant state switch |
| `MotionCard` | Wraps `SpatialCard` with initial pop-in (`0.94 -> 1`), `hasAnimatedRef` guard | Immediate full opacity, zero tilt |
| `MotionPage` | Route transition wrapper (`slide`, `zoom-through`, `fade`) | Static wrapper `motion-page--static` |
| `MotionModal` | Dialog & popover `0.94 -> 1` spring pop-in (`React.forwardRef`) | Static dialog frame |
| `MotionNumber` | Delegates to [`AnimatedCounter.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/AnimatedCounter.jsx) (with `prefix`/`className` support) | Renders exact value immediately |
| `MotionText` | `'mask'`, `'stagger'`, `'typewriter'` (bounded decorative preview only) | Renders complete text immediately |
| `MotionIcon` | Crossfade/scale-rotate state morph (`Send`/`Stop`, `Mic`/`MicOff`, `Copy`/`Check`) | Static icon container |
| `MotionNavIndicator` | Sliding `layoutId` spring active indicator on rail & Studio tabs | Returns `null`; CSS active styles handle highlight |
| `MotionProgress` | GPU `scaleX` linear progress track | Instant `scaleX` width update |
| `AnimatedLine` | SVG `pathLength="1"` `stroke-dashoffset` draw animation | Full stroke drawn immediately |
| `LiquidTransition` | Non-blocking (`pointer-events: none`) post-auth radial Ember/Ivory zoom wipe | Skips immediately & triggers `onComplete` |
| `ParticleBurst` | Bounded 12-spark (`<= 580ms`) radial burst on genuine Quiz/Roadmap completion | Disabled completely |
| `LightSweep` | Single diagonal sheen (`pointer-events: none`) on mount or hover | Disabled completely |
| `SpatialScene` | WebGL capability + React ErrorBoundary guard for 3D scenes | Renders CSS 3D/2D spatial fallback |
| `ReducedMotionFallback` | Declarative switcher rendering accessible `fallback` under reduced motion | Renders static `fallback` |

---

## 4. Chatbot & ReactFlow Transform Guardrails

1. **Zero Chatbot Streaming/Layout Interference:** Prose markdown and streamed tokens (`streamingDraft`) render immediately without typewriter queuing, parallax cards, or ambient background particles. Composer bottom verified at `752px` (`<= 768px`) in Chromium `1366x768`.
2. **ReactFlow Coordinate Safety:** ReactFlow positions nodes using inline `transform: translate(x, y)`. Pop-in keyframe transforms are scoped strictly to `.mindmap-canvas .react-flow__node > div` so node world positions are never collapsed to `(0, 0)`.

---

## 5. Rollback Procedure

```powershell
git checkout c081980
```
