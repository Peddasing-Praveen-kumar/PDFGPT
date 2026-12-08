# ACCESSIBILITY REPORT — PDFGPT

## 1. Keyboard Navigation, Focus Management & Dialog Semantics

- **Flyout Menus (`FloatingNav.jsx`):** `Learning Studio` and `Insights` menus set `role="menu"`, menu items set `role="menuitem"`, arrow keys (`ArrowDown`, `ArrowUp`, `Home`, `End`) cycle cleanly across items, and `Escape` closes the menu while returning focus cleanly to the triggering button (verified in Vitest + Playwright).
- **Modal Dialogs (`PasteNotesModal.jsx`):** Uses `role="dialog"`, `aria-modal="true"`, `aria-labelledby="paste-modal-title"`, `Tab` / `Shift+Tab` focus trapping, `Escape` closing (disabled during upload), and restoration of opener focus on unmount.
- **Popovers (`ChatPanel.jsx`):** `EN · Balanced` options button opens `[role="dialog"][aria-label="Chat and RAG options"]`, supports `Escape` & outside-click close.
- **Forms & Labels:** All auth (`#login-email`, `#login-password`, `#login-name`, `#reset-confirm-password`) and modal controls (`#pasted-notes-title`, `#pasted-notes-body`) pair explicit `<label htmlFor="...">` bindings with `aria-label` attributes on icon-only controls (`Expand/Collapse navigation rail`, `Close modal`, `More actions for ...`).

## 2. Color Contrast, Surface Readability & Reduced Motion

- **Opaque High-Contrast Surfaces:** Eliminated translucent background bleed-through on `.haven-rail-menu.studio-compact-menu`, popovers, and dialogs (`#ffffff` in Light mode with `#000000` ink; `#0f172a` in Dark mode with `#f8fafc` ink).
- **Reduced Motion & Graphics Fallbacks:** `MotionPreferences.jsx` and `SpatialCanvasWrapper.jsx` honor `prefers-reduced-motion: reduce` and `[data-graphics="essential"]` settings by stopping continuous orbital animations and gracefully displaying 2D CSS/SVG fallbacks (`LoginRetroStage`, static Lab fallback).
- **Zoom & Viewport Accessibility:** Tested at `320px` width and `125%` / `150%` zoom (`@container shellmain`) with **0 px** horizontal overflow across all tested breakpoints.

## 3. Residual Accessibility Gaps

- Full automated `axe-core` WCAG 2.2 rule scan was not executed in CI; focus order and contrast improvements were verified via Playwright assertions, dark/light screenshots, and Vitest Testing Library queries (`getByRole` / `getByLabelText`).
