# Animation & Interaction Report — Workshop AI Ember Edition

## 1. Timed Non-Blocking Cinematic Intro (`CinematicIntro.jsx`)

Implemented as synchronized GPU `@keyframes` (`1600ms` total) inside `App()` above workspace views so main-thread shader setup never blocks interaction or drops phases:
- **0–256ms (`0–16%`):** Deep graphite `#111110` canvas & radial `#FF6B00` ambient light (`emberIntroGlow`) emerge.
- **256–656ms (`16–41%`):** Geometric aperture ring unfolds (`scale(0.7) rotate(-36deg)` -> `scale(1) rotate(0deg)`).
- **656–1008ms (`41–63%`):** Orange light beam sweeps across the emblem (`emberIntroBeam`).
- **928–1296ms (`58–81%`):** `Workshop AI · Ember 3D Edition` wordmark and tagline settle cleanly.
- **1296–1600ms (`81–100%`):** Spatial dissolve into workspace (`pointer-events: none` throughout, once per session via `workshop_ai_ember_intro_seen`, skipped automatically in Vitest, `prefers-reduced-motion: reduce`, and `Essential` mode).

---

## 2. Global Interactive Button System (`EmberButton.jsx`)

- Exports **`EmberPrimaryButton`**, **`GraphiteButton`**, **`GlassButton`**, **`GhostButton`**, **`IconButton`**, and **`DestructiveButton`**.
- **Feedback:** Hover elevation (`-2px`), smooth `#FF934D` material sheen sweep (`.ember-btn-sheen`), `3px` trailing arrow nudge, `:active` physical press (`translateY(1px) scale(0.97)`), and coordinate-anchored ripple burst (`.ember-btn-ripple` with `pointer-events: none`).
- **Preservation:** Native `button` semantics (`disabled`, `type="submit"`, single `onClick` execution, keyboard Enter/Space, zero overlay blocking). Verified single-click handling on Quiz stepper (`quizStepperOk: true`), Login submission, and Vitest click suites.

---

## 3. Spatial Cards, Custom Steppers & 3D Flashcards

- **`SpatialCard.jsx`:** Pointer-tracked CSS `perspective` tilt (`requestAnimationFrame` + CSS variables `--tilt-rx`, `--tilt-ry`, `--glare-x`, `--glare-y`) disabled automatically on coarse-pointer touch screens, forms, prose, and reduced-motion/Essential mode.
- **Custom Quiz Quantity Steppers (`GenerationConfig.jsx`):** Added animated `-` and `+` stepper buttons around large Space Grotesk tabular numeric input (`gen-exact-num`), keeping `1-50` Quiz and `1-100` Flashcard backend limits untouched.
- **3D Flashcard Flip (`FlashcardsView.jsx`):** Dual-sided `preserve-3d` `180deg` GPU flip (`420ms`) with `-webkit-backface-visibility: hidden` and non-animated `.flat-flip` Essential fallback (`flashcardFlipOk: true`, Vitest rapid-click & Space key tests passing).

---

## 4. Graphics Quality Switcher (`FloatingNav.jsx` + `MotionPreferences.jsx`)

- Supports **`Essential` (`Static`)**, **`Balanced` (`CSS 3D`)**, and **`Cinematic` (`Full 3D`, internal key `immersive`)**, verified live via Playwright (`graphicsSwitchOk: true`), plus automatic OS `prefers-reduced-motion: reduce` override (`reducedMotionOk: true`).
