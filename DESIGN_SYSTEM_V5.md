# Workshop AI 5.0 — Creative Bento Design System (`DESIGN_SYSTEM_V5.md`)

**Source of Truth:** `frontend/src/styles/tokens.css`, `frontend/src/styles.css`, and `frontend/src/components/bento/`

---

## 1. Color System & Semantic Tokens

### Light Theme Foundations
| Token | Value | Usage |
| --- | --- | --- |
| `--canvas-blue` | `#D8E2FA` | Outer periwinkle shell backdrop |
| `--surface` | `#FFFFFF` | Rounded white main shell & elevated cards |
| `--surface-subtle` | `#F3F3F3` | Floating pill bar, neutral inputs, gray stat card |
| `--ink-black` / `--cta-bg` | `#080808` | Primary buttons (`#FFFFFF` text), active nav pills, milestone card |
| `--text` | `#111111` | High-contrast body ink (`18.8:1` on white) |
| `--text-secondary` | `#4B5563` | Supporting descriptions (`7.56:1` on white) |
| `--text-muted` | `#5B606C` | Captions & kickers (WCAG AA on white & subtle gray) |
| `--border` | `#E5E7EB` | Clean card & divider strokes |

### Feature Identity Accents (Paired with `--on-accent: #111111`)
| Feature Module | Token(s) | Hex Values | Paired Text Ink |
| --- | --- | --- | --- |
| AI Chat & Assistant Orb | `--periwinkle` / `--periwinkle-tint` | `#97B5FA` / `#EEF3FE` | `#111111` |
| Workshop Recovery & Study Notes | `--yellow` / `--peach-soft` | `#EFBE50` / `#FDE7C8` | `#111111` |
| Smart Quiz Lab | `--orange` | `#F78D2D` | `#111111` |
| Flashcards | `--pink` | `#E995F5` | `#111111` |
| Mind Maps | `--lavender` / `--periwinkle` | `#E8DDFB` / `#97B5FA` | `#111111` |
| AI Tutor | `--mint` | `#C7EBD7` | `#111111` |
| RAG Evaluation Lab | White / Neutral / Info Blue | `#FFFFFF` / `#F3F3F3` / `#1D4ED8` | `#111111` / `#FFFFFF` |

> **Contrast Rule:** Light pastel and vivid yellow/pink/orange surfaces strictly forbid white foreground labels (`#FFFFFF` fails `<3:1`); all creative accent cards use `--on-accent: #111111` (`>=7.8:1`).

### Semantic Dark Theme (`[data-theme='dark']`)
- Canvas `#0B0F1A`, Main Shell `#121722`, Elevated Surface `#171D2B`, Subtle Gray `#1C2231`, Primary Ink `#F9FAFB`, Primary CTA `#F9FAFB` fill with `#080808` text (`>18:1` contrast).

---

## 2. Spacing, Radii & Elevation Scale

- **Spacing Scale (`4px` grid):** `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-5` (`20px`), `--space-6` (`24px`), `--space-8` (`32px`), `--space-10` (`40px`), `--space-12` (`48px`), `--space-16` (`64px`).
- **Border Radii:** Controls `--radius-control` (`12px`), Cards `--radius-md` (`20px`), Feature Bento `--radius-lg` (`26px`), Desktop Shell `--radius-shell` (`34px`, collapses cleanly to `0` on `<=767px` mobile), Navigation pills `--radius-pill` (`9999px`).

---

## 3. Original Brand Identity & SVG Illustration System

- **Brand Mark (`WorkshopLogo.jsx`):** Minimal geometric `#080808` rounded icon joining periwinkle `#97B5FA` and golden `#EFBE50` knowledge nodes to an orchid neural spark `#E995F5`, paired with `Outfit` bold wordmark **`workshop.`**. Optimized inline SVG favicon lives in `frontend/index.html`.
- **Illustrations (`Illustrations.jsx`, all `aria-hidden="true"`):** `DocsToKnowledgeIllustration`, `ConnectedNetworkIllustration`, `RecoveryJourneyIllustration`, `QuizTrophyIllustration`, `FlashcardDeckIllustration`, `OpenNotebookIllustration`, `EmptyLibraryIllustration`, `MilestoneStarIllustration`.

---

## 4. Signature AI Orb (`AIOrb.jsx`) & Motion Timing

- **Implementation:** Lightweight CSS transforms/opacity + SVG radial gradients + smooth white elliptical ribbons (zero WebGL/Three.js).
- **States:** `idle` (ambient breath), `listening` (active Web Speech pulse), `processing` (rotational glide), `responding` (active stream drift), `error`, `disabled`.
- **Resource Protection:** Pauses via `IntersectionObserver`, `document.visibilityState` listener, and `@media (prefers-reduced-motion: reduce)`.
- **Micro-interaction Durations:** Button/Pill hover `150ms`, card hover `175ms`, route fade/card transitions `220ms` (`cubic-bezier(0.22, 1, 0.36, 1)`).
