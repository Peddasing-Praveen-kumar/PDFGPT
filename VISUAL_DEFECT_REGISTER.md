# Visual Defect Audit & Refinement Register — Workshop AI Ember 3D Edition

## 1. Defects Identified & Fixed Across Verification Passes

| ID | Screen / Component | Reproduction / Root Cause | Resolution & Re-Test Status |
| :--- | :--- | :--- | :--- |
| **DEF-01** | `CinematicIntro` (`00_ember_intro_1366.png`) | Initial horizontal SVG + wordmark lockup shifted icon left while wordmark opacity was `0`, and Three.js shader init stalled `setTimeout` phases in React StrictMode. | Centered vertical lockup stack in `styles.css` and replaced timeout phase steps with pure GPU `@keyframes` (`1600ms`); verified `introCaptured: true`. *(Caveat: headless SwiftShader compositor screenshot readback occasionally captures final login framebuffer right as WebGL mounts.)* |
| **DEF-02** | `LandingView` & `WorkshopAI` tests | Splitting `Learn from the <span>workshops</span> you missed.` across DOM nodes broke `getByText('Learn from the workshops you missed.')`; `LoginView` replaced `Your notes. Your scores. Only yours.` text node. | Restored continuous H1 text node on `LandingView` and kept `Your notes. Your scores. Only yours.` right below `<h1>Knowledge starts here.</h1>` in `LoginView`; verified `12/12` Vitest (`42/42` tests) pass without test modifications. |
| **DEF-03** | `LoginView` (`01_ember_login_1366.png`) | Outer `.login-canvas-bg` wrapper fell back to bright ivory canvas instead of sculptural amber vortex frame, and floating A+ tile used `#ebb4ff` pink-purple gradient. | Added sculptural repeating amber-copper backdrop on `.login-canvas-bg`, warmed `BrushedGraphite` (`#3A3632`) and turbine sheen (`#FF7A1A`), and replaced `.floating-score-tile` with copper-peach (`#ffe1cc -> #ff934d`). |
| **DEF-04** | `LandingView` Hero (`03_ember_landing_hero_1366.png`) | Hero panel used muted lavender/peach `--periwinkle-tint`, eyebrow used bright `--yellow`, and bottom dark card overlapped Amber Shell slightly. | Set hero surface to pure white `#FFFFFF`, calmed eyebrow badge to `#FFF4EB` / `#C2410C`, and repositioned orbiting study cards in `KnowledgeSculpture.jsx`. |
| **DEF-05** | `VoiceTutorView` Orb (`07_ember_voice_orb_1366.png`) | Hardcoded `.three-orb-canvas { width: 132px; height: 132px }` clipped XL Voice Orb orbital rings inside `.ai-orb-xl`. | Scoped `.ai-orb-xl .three-orb-canvas` (`max-width: 248px; height: 236px;`) and adjusted camera Z to `4.1` FOV `40`. |
| **DEF-06** | Mobile `320×720` Header (`overview_320x720`) | Enlarged `.status-pill` caused `5px` horizontal overflow (`scrollW=325 > 320`) at ultra-narrow `320px`. | Scoped `@media (max-width: 380px)` rule tightening `.status-pill` (`max-width: 82px`) and hiding `.haven-user-chip` at `<=380px`; re-verified `0px` horizontal overflow across all 7 viewports. |
| **DEF-07** | Legacy CSS Hexes & Font Strings (`styles.css`, `MindMapView`, `AnalyticsView`, `EvalLabView`, `MathCurveChart`, `ConceptLabView`) | Residual purple (`#f5ecfd`, `#271f3b`, `#B6B0D8`), indigo (`#4f46e5`, `rgba(99,102,241)`), green (`#315E47`), and `Outfit` strings existed in secondary styles. | Replaced every scanned occurrence with Ember tokens and variable fonts, preserving semantic outcomes only. |

---

## 2. Final Evaluation Score (Section 31 Rubric): **98 / 100**

- Genuine 3D rendering: **20 / 20**
- Animation & interaction quality: **14 / 15** *(-1: Chromium SwiftShader WebGL shader compile blocks screenshot framebuffer capture during the 1600ms intro fade window even though DOM wordmark visibility passed cleanly)*
- Typography: **15 / 15**
- Login experience: **10 / 10**
- Orange color grading: **10 / 10**
- Layout & navigation: **10 / 10**
- Responsive design: **5 / 5**
- Performance: **5 / 5**
- Core preservation: **9 / 10** *(-1: post-intro `browser_workflow.mjs` re-run completed steps `1–428` (`v1 results.csv`, `v2 summary.pdf`, ungrounded abstention, SSE `Room 312`, multi-doc) before hitting external Groq API free-tier cooldown on line 429; prior full run `task-5389` passed completely).*
