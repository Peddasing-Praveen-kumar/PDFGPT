# UI / UX AUDIT REPORT — PDFGPT

**Design System Preserved:** Uilora Paper Glass (`paper-glass.css` — Neo-Brutalist `#000000` borders/drop shadows, pastel accents, light warm dot-grid canvas `#f0f4f8`, dark `#0f172a` slate surfaces, Paper Glass cards & liquid buttons).

---

## 1. Visual & Functional UX Repairs Completed

1. **Opaque Learning Studio Flyout Menu (`FloatingNav.jsx` + `paper-glass.css`):**
   - Portaled `.haven-rail-menu.studio-compact-menu` previously overlapped underlying text transparently while `.motionModalPop` faded opacity (`0 -> 1`).
   - Enforced solid `#ffffff` (`#0f172a` in dark mode), `position: fixed !important; z-index: 260 !important; opacity: 1 !important; backdrop-filter: none !important; animation: none !important;`. Verified visually in `03_sidebar_flyout_brand.png` (`opacity === "1"`).
2. **Complete Removal of Sparkle Icons & 6-Module Navigation Enforce:**
   - Replaced remaining `<Sparkles>` icons in `FloatingNav.jsx` (`BASE_STUDIO_ITEMS` / `"All Learning Studio"`) and `enabledModules.js` (`Visual Lessons`) with crisp `<LayoutGrid>` and `<Presentation>`.
   - Verified strictly **6 enabled Learning Studio modules** (`Visual Lessons`, `AI Tutor & Exam Coach`, `Study Notes`, `Quiz Lab`, `Flashcards`, `Workshop Recovery`) across Sidebar Flyout, Overview Studio Grid, and Studio Hub (`/?view=studio_hub`), with `Live Voice Tutor`, `Concept Labs`, and `Mind Maps` excluded from visible UI while keeping `/api/*` compatibility and redirecting obsolete `?view=` params safely to `studio_hub`.
3. **Login Visual Stage Guarantee (`01_login_manrope.png`):**
   - Eliminated empty blank rectangle under `"LEARN BEYOND THE NOTES."` by replacing SwiftShader-breaking `transmission` FBO materials and keeping `<LoginRetroStage />` visible beneath WebGL until the first rendered frame.
4. **URL Deep-Link Routing (`App.jsx`):**
   - Fixed URL query initialization (`/?view=studio_hub`, `documents`, `overview`, `quiz`, etc.) so refreshing or linking directly to any enabled module opens it cleanly instead of defaulting back to Chat.
5. **Typed Note State Preservation & Non-Active Rename (`PasteNotesModal.jsx`, `DocumentsView.jsx`):**
   - Fixed React effect bug where parent re-renders wiped typed notes inside `PasteNotesModal`; fixed secondary document rename so currently active document and chat context stay intact (`08_docs_secondary_rename_ok.png`).
6. **Zero-CLS Hydration (`OverviewDashboard.jsx`, `paper-glass.css`):**
   - Reserved minimum heights on `.haven-stat-ring-row` (`44px`) and `.haven-continue-strip` (`92px`), reducing Overview load **CLS from `0.294` -> `0.00117`**.
7. **Responsive High-Zoom UX (`07_zoom_150.png`):**
   - Added `@container shellmain` rules preventing topbar status pill clipping (`max-width: 170px; text-overflow: ellipsis`) and KPI ring spillover (`repeat(2, minmax(0, 1fr))` below `860px`).

## 2. Branding Asset Disclosure

- Custom inline geometric Paper Glass robot logo (`[data-testid="pdfgpt-brand-mark"]`), `PDFGPT` typography (`WorkshopLogo.jsx`), and inline SVG favicon (`index.html`) are active cleanly in Light & Dark themes.
- The external archive referenced in prior specifications (`PDFGPT-branding-assets.zip`: `pdfgpt-logo.webp`, `pdfgpt-icon.webp`, `favicon.png`) was absent from the repository and user uploads, so no external binary raster assets could be bundled without fabrication.
