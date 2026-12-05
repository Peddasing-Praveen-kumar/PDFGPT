# Workshop AI 5.0 — Accessibility Report (WCAG 2.2 AA)

- **Target Standard:** WCAG 2.2 Level AA (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`)
- **Automated Engine:** `@axe-core/playwright` inside headless Google Chrome across Light & Dark themes
- **Automated Result:** **`0` violations across all `15` light & dark scans** (`chat_light`, `modal_paste_light`, `landing_light`, `recovery_light`, `quiz_light`, `flashcards_light`, `mindmap_light`, `tutor_light`, `study_notes_light`, `documents_light`, `analytics_light`, `eval_lab_light`, `overview_light`, `overview_dark`, `chat_dark`).

---

## 1. Accessibility Architecture & Fixes Implemented in v5.0

1. **Contrast on Creative Bento Palette:**
   - All pastel & bright surfaces (`#97B5FA` Periwinkle, `#EFBE50` Golden Yellow, `#E995F5` Orchid Pink, `#F78D2D` Orange, `#C7EBD7` Mint, `#E8DDFB` Lavender) enforce `--on-accent: #111111` ink (`>=7.8:1`–`14.5:1`), avoiding white-on-pastel failures.
   - Dark theme (`[data-theme='dark']`) uses `#121722` elevated shell + `#F9FAFB` ink, `#F9FAFB` CTA fill with `#080808` label (`>18:1`), achieving `0` contrast failures across `overview_dark` & `chat_dark`.
2. **Keyboard Navigation, Focus Trap & Restoration:**
   - `PasteNotesModal.jsx` traps `Tab`/`Shift+Tab` inside the active modal dialog, closes cleanly on `Escape` or backdrop click, and restores focus to the triggering control upon close.
   - `FloatingNav.jsx` dropdowns (`Learning Studio`, `Insights`, `Model ID`) close cleanly on `Escape` and outside pointer click; the mobile navigation drawer is **conditionally mounted (`{mobileMenuOpen && ...}`)** so closed drawers never emit offscreen DOM focus stops or duplicate landmark buttons.
   - `FlashcardsView.jsx` supports `ArrowLeft` / `ArrowRight` card stepping alongside Space/Enter flip controls without CSS-hiding active text.
3. **Non-Color State & Data Visualization Alternatives:**
   - Quiz options (`QuizLabView.jsx`), Recovery steps (`RecoveryView.jsx`: `Completed` / `Current step` / `Upcoming`), and Citation chips use borders, check icons, and explicit status badges in addition to fill color.
   - Charts (`OverviewDashboard.jsx` SVG Donut, `AnalyticsView.jsx`, `EvalLabView.jsx`) attach `role="img"` + contextual `aria-label` descriptions paired with visible pill/table summaries.
   - Mind Map (`MindMapView.jsx`) provides a keyboard-operable collapsible `<details>` Concept Outline (`outline-node-pill` buttons) directly beneath the React Flow canvas.
   - Decorative illustrations & AI Orb ambient rings carry `aria-hidden="true"`, while live status messages expose `role="status"` (`aria-live="polite"`).
   - Dynamic answers in `ChatPanel.jsx` and `TutorNotesView.jsx` apply HTML `lang={language}` attributes for English (`en`), Telugu (`te`), and Hindi (`hi`).
4. **Zoom, Reflow & Motion Protection:**
   - **Responsive Matrix:** Verified **`0px` horizontal overflow** and **`0` visible clipped nodes** across `10` viewports (`1920`, `1440`, `1366`, `1280`, `1024`, `768`, `430`, `390`, `360`, `320`) across Chat, Overview, and Landing (`30/30` clean).
   - Verified `200%` root font scaling and `320px` mobile citation reflow inside `frontend/e2e/browser_workflow.mjs`.
   - `AIOrb.jsx` and `App.jsx` honor `@media (prefers-reduced-motion: reduce)` and `<MotionConfig reducedMotion="user">`.

---

## 2. Explicit Scope Boundaries

- **Verified Automatically & Manually in Chrome:** `15/15` `axe-core` WCAG 2.2 AA scans, `30/30` viewport reflow checks, `200%` text scaling, keyboard dialog Escape/focus restoration, conditional mobile drawer mounting, and XSS-safe Markdown rendering (`MarkdownRenderer.jsx`).
- **Not Executed:** An interactive manual session using desktop screen-reader software (NVDA, JAWS, or VoiceOver) was not performed in this environment and remains recommended before competition presentation.
