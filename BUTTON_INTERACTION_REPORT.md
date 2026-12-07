# Button Interaction & Micro-Feedback Report

**Component Layer:** [`EmberButton.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/EmberButton.jsx), [`MotionEngine.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/motion/MotionEngine.jsx), [`styles.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles.css)  
**Verified Status:** Passed Vitest (`12/12` suites, `42/42` tests) + Playwright single-click interactive verification (`verify_motion.mjs`, `verify_ember.mjs`).

---

## 1. Unified Physical Response Curves

- **Active Compression (`.ember-btn:active:not(:disabled)`, `.motion-btn:active:not(:disabled)`):** Compresses cleanly to `translateY(1px) scale(0.955)` over `130ms` (`--motion-micro`).
- **Overshoot Release (`.ember-btn`, `.motion-btn`, `.quiz-option-item`):** Springs back smoothly over `210ms` using `var(--ease-overshoot)` (`cubic-bezier(0.34, 1.56, 0.64, 1)`).
- **Variant Normalization & Defect Fix:** Critic Pass 1 identified that `<MotionButton variant="graphite" />` inside [`LoginView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/LoginView.jsx) rendered without `.btn-graphite ember-graphite` dark contrast because `EmberButtonBase` expects the utility pair. `BUTTON_VARIANT_ALIASES` inside [`MotionEngine.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/motion/MotionEngine.jsx) now maps `'graphite'`, `'ember-primary'`, `'glass'`, `'ghost'`, and `'destructive'` cleanly, verified in Chromium (`getComputedStyle(el).backgroundColor === 'rgb(17, 17, 16)'`).

---

## 2. SVG State Morphs & Click Safety

| Control | Interactive Effect | Zero Blocking Guarantee |
| :--- | :--- | :--- |
| Login Sign-In CTA (`login-submit-btn`) | Solid `#111110` fill, hover lift (`-2px`), `LightSweep`, `MotionIcon` lock/loader swap | Native `<button type="submit">` handles Enter & single click |
| Chat Composer (`ask-button`, `composer-stop-btn`, `mic-button`, `listen-btn`) | `MotionIcon` morph between `Send`/`Square`, `Mic`/`MicOff`, `Volume2`/`VolumeX`, `Copy`/`Check` | Pointer ripple & sheen layers strictly `pointer-events: none` |
| Generation Stepper (`GenerationConfig.jsx`) | `.gen-step-btn.motion-btn` tactile press + `key={quantity.value}` `.gen-num-bump` | Keyboard/number input and steppers share exact synchronous bounds |
| Quiz Options & SRS Deck Controls | `.quiz-option-item.motion-btn` + `.srs-buttons .motion-btn` (`Again`/`Hard`/`Good`/`Easy`) | Rapid double-clicks and keyboard (`Space`) never debounced or dropped |
| Flashcard 3D Toggle (`flashcard-3d-button`) | `440ms` hinged `rotateY(180deg)` flip (`cubic-bezier(0.28, 1.32, 0.48, 1)`) | `.flipped` + `aria-pressed` toggle synchronously on every click |

---

## 3. Reduced Motion & Essential Mode

Under `html[data-graphics='essential']` or `@media (prefers-reduced-motion: reduce)`, `.ember-btn`, `.motion-btn`, `.ember-btn-sheen`, `.ember-btn-ripple`, `.motion-icon-glyph`, `.gen-num-bump`, and `.flashcard-3d-inner` transitions are disabled or downgraded to instant flat switches cleanly.
