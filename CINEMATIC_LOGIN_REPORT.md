# Cinematic Intro, Login & Post-Auth Zoom-Through Report

**Verified Artifacts:**
- Peak Ember Intro Frame: [`00_motion_intro_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/motion_after/00_motion_intro_1366.png)
- Sculptural Login View: [`01_motion_login_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/motion_after/01_motion_login_1366.png)
- Auth Error Impact Shake: [`01b_motion_login_error_shake_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/motion_after/01b_motion_login_error_shake_1366.png)
- No-WebGL Fallback: [`14_motion_webgl_fallback_1366.png`](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/motion_after/14_motion_webgl_fallback_1366.png)

---

## 1. Initial App Intro ([`CinematicIntro.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/bento/CinematicIntro.jsx) & [`WorkshopLogo.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/bento/WorkshopLogo.jsx))

- Non-blocking (`pointer-events: none`) compositor-thread intro shell (`#111110` canvas with radial `#FF6B00` ambient halo).
- Outer calibrated circle and inner amber diamond feature `pathLength="1"` `.logo-draw-stroke` draw-in (`460ms`), while the dashed aperture ring settles smoothly via `.logo-aperture-draw` (`560ms`) alongside the single diagonal `ember-intro-beam` sweep and wordmark reveal.
- Automatically bypasses during automated unit tests (`import.meta?.env?.MODE === 'test'`), `Essential` graphics mode, and OS `prefers-reduced-motion: reduce`.

---

## 2. Sculptural Ember Login Sequence ([`LoginView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/LoginView.jsx) & [`EmberLoginScene.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/EmberLoginScene.jsx))

1. **Brand & Typography Reveal:** `WorkshopLogo` plays SVG stroke-draw + single `LightSweep` (`trigger="mount"`). `<h1>` wraps `"Knowledge starts here."` inside `MotionText variant="mask"` as a single unbroken text node alongside `"Your notes. Your scores. Only yours."` (verified by Vitest).
2. **Staggered Controls:** Form field groups (`--login-step: 0..4`) animate in sequentially (`420ms`, `110ms` stagger interval, settling cleanly within `< 900ms`).
3. **3D Sculpture + Bounded Embers:** `EmberLoginScene` renders the 34-blade radial Amber/Copper instanced vortex, translucent amber octahedral core, porcelain notebooks, and `24–40` additive warm ember micro-glints that gently accelerate (`speedMul = 2.6`) while submitting.
4. **Honest Error Impact Shake:** Submitting invalid credentials shows the backend Argon2id rejection inside `data-testid="login-error"` with `.motion-impact-shake` (`±3px` horizontal damped shake, `260ms`, disabled in reduced-motion and `Essential`). Never fakes login success.
5. **Post-Auth Zoom-Through ([`App.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/App.jsx)):** Strictly inside `handleAuthSuccess` when backend authentication resolves a valid user (`payload?.user`), `postAuthZoom` triggers `LiquidTransition` (radial `#FFB347`/`#FF6B00`->`#FAF8F4` non-blocking clip-path wipe, `680ms`) paired with `<MotionPage variant="zoom-through" />` into [`OverviewDashboard.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/OverviewDashboard.jsx).
