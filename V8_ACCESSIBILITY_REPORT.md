# Workshop AI 8.0 — Accessibility & Responsive Reflow Report

---

## 1. Accessibility Enhancements

- **Semantic Headings & Landmarks:** Preserved single-`<h1>` landmarks across Overview, Login, Documents, Chat (`visually-hidden` active view heading), Landing, and Studio views alongside explicit `<header>`, `<nav aria-label="Primary navigation">`, `<main>`, and `<aside>` structures.
- **Keyboard & Focus Discipline:**
  - Consistent `:focus-visible` Sapphire ring (`0 0 0 3px rgba(83, 116, 244, 0.38)`).
  - Full keyboard access across `FloatingNav` dropdown menus (`Escape` closes), mobile drawer toggle focus restoration, Flashcard deck navigation (`Space` flip, `ArrowLeft`/`ArrowRight` card switch, ignored safely when focus is inside `<input>`/`<textarea>`/`<select>`), Quiz navigator buttons, and `GenerationConfig` numeric stepper/slider inputs with `aria-invalid` + `role="alert"` error messages.
  - Screen-reader parity: compact topbar controls (`Paste Notes`, `Active model`, `Command Palette`, `Graphics quality`) retain descriptive `aria-label`s; active document indicator retains `.visually-hidden` `"Ready for questions"` readout for assistive technologies without cluttering compact laptop headers.
- **Reduced Motion & Graphics Essential Mode:** Respects OS `@media (prefers-reduced-motion: reduce)` and `Essential` graphics mode (`data-graphics="essential"` / `data-reduced-motion="true"`), disabling WebGL R3F loops, CSS cube rotations, card pointer tilt, and 3D Y-axis card flips cleanly (`flat-flip`).

---

## 2. Real Chrome 7-Viewport Reflow Sweep (`verify_v80_spatial.mjs`)

Tested after final CSS edits in headless Google Chrome across all 7 required viewports with strict `scrollWidth <= innerWidth` assertions and desktop single-row header checks:

| Viewport | Device Class | Overflow (`scrollW - innerW`) | Desktop Nav Row Integrity | Verified Screenshot |
|---|---|---|---|---|
| `320x720` | Small Mobile | `0 px` | Mobile Drawer | `vp_320x720_overview.png` |
| `375x812` | Mobile | `0 px` | Mobile Drawer | `vp_375x812_overview.png` |
| `390x844` | Modern Mobile | `0 px` | Mobile Drawer | `vp_390x844_overview.png` |
| `768x1024` | Tablet Portrait | `0 px` | Mobile Drawer (`<=1024px`) | `vp_768x1024_overview.png` |
| `1280x800` | Compact Laptop | `0 px` | Single crisp row (`workshop.` unclipped) | `vp_1280x800_overview.png` |
| `1366x768` | Student Laptop | `0 px` | Single crisp row (`status-pill` + 5 tabs + utility pills unclipped) | `vp_1366x768_overview.png` |
| `1920x1080` | Full Desktop | `0 px` | Single crisp row | `vp_1920x1080_overview.png` |

Additionally verified in `browser_workflow.mjs`: `200%` root scaling check, bounded `1366x768` AI Chat (`docScrollH === 768`), and `390x844` mobile Chat (`composerBottom <= 844`, `0px` overflow).
