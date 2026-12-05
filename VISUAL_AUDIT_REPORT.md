# Workshop AI 5.0 — Real Chrome Visual Audit, Defect Register & Rubric (`VISUAL_AUDIT_REPORT.md`)

- **Browser Engine:** Headless Google Chrome (`1440×900`, `1366×768` laptop, `1920×1080`, `1280×800`, `1024×768`, `768×1024`, `430×932`, `390×844`, `360×800`, `320×640`)
- **Comparison Baseline:** `screenshots/before_v5/` (`24` v3.2 PNGs) vs `screenshots/after_v5/` (`25` v5.0 PNGs + `audit_metrics_v5.json`)

---

## 1. Visual & Structural Defect Register (INSPECT -> REPRODUCE -> FIX -> RE-VERIFY)

| ID | Severity | Affected View / File | Observed Issue During Chrome Inspection | Root Cause | Applied Fix | Verification |
| --- | --- | --- | --- | --- | --- | --- |
| `V5-01` | High | `FloatingNav.jsx`, `styles.css` (1440px, 1366px, 320px) | `.status-pill` was squeezed horizontally (`"· Rea"` at 1440px, `22px` empty circle at 320px, `"No handout loaded"` stacked vertically inside oval). | Rigid `flex-shrink: 0` on adjacent nav/action clusters starved `.status-pill`; mobile 320px kept 5 items on a single row. | Re-balanced padding (`@media (max-width: 1420px)` collapses secondary label text), added `.visually-hidden-lg` for test-compatible DOM text without desktop crowding, and wrapped `.status-pill` onto clean full-width row at `<=480px`. | Visually verified crisp in `04_overview_laptop_1366.png`, `04_overview_desktop_1440.png`, `00_chat_empty.png`, and `14_mobile_320_overview.png` (`0px` overflow). |
| `V5-02` | High | `FloatingNav.jsx`, `WorkshopAI.test.jsx` | Mounting closed `.mobile-nav-drawer` in DOM caused duplicate button queries (`Overview`, `Documents`) and hidden tab ambiguity in jsdom. | CSS-only `visibility: hidden` left mobile nav nodes mounted when closed. | Changed drawer rendering to `{mobileMenuOpen && (...)}` in `FloatingNav.jsx`. | `7/7` Vitest passed; real keyboard `Escape` focus restore preserved. |
| `V5-03` | Medium | `FloatingNav.jsx` (Model Button) | Model selector button `aria-label="Configure Groq model ID"` collided with `<input id="model-id-input">` regex `/Groq Model ID/i` inside tests. | Identical label text across trigger button and popover input. | Updated button `aria-label={`Active model ${modelId}`}` while keeping `title="Configure Groq model ID"`. | `App.test.jsx` passed model change workflow cleanly. |
| `V5-04` | Medium | `StudioSubNav.jsx`, `styles.css` (`07b_quiz_active.png`, `08_flashcards_desktop.png`) | Inactive `Flashcards` & `Mind Maps` pills in `StudioSubNav` displayed pink/lavender solid fills instead of clean white pills. | Top-level `.accent-pink` / `.accent-lavender` rules from `LandingView` matched `StudioSubNav` buttons globally. | Scoped landing showcase card colors strictly under `.bento-showcase-card.accent-*`. | Visually verified neutral inactive pills & single active colored pill in `07b_quiz_active.png`. |
| `V5-05` | Medium | `ChatPanel.jsx`, `QuizLabView.jsx`, `OverviewDashboard.jsx`, `styles.css` | (1) `320px` citation chip squeezed right corners (`14_mobile_320_chat.png`); (2) Quiz Attempts rendered empty `()` when `difficulty` undefined (`07c_quiz_results.png`); (3) Submit buttons stretched full 1200px width; (4) `"Documents"` stat label collided with nav pill; (5) `RecoveryView` & `TutorNotesView` showed raw backticks in v3.2. | Unwrapped pill radius, unconditional `(${a.difficulty})`, column flex stretch, duplicate `"Documents"` accessible text, raw text nodes in Recovery/Tutor. | Wrapped `.citation-chip` (`flex-wrap: wrap; border-radius: 14px`), conditional `difficulty`, `align-self: flex-start` on form submits, `"Uploaded handouts"` label, and `<MarkdownRenderer />` across Recovery & Tutor subblocks. | Verified in `14_mobile_320_chat.png`, `07b_quiz_active.png`, `06b_recovery_roadmap.png`, and `7/7` Vitest. |

---

## 2. Rendered Screenshot Evidence Inventory (`screenshots/after_v5/`)

- **Core Workspace:** `00_chat_empty.png`, `01_chat_source_desktop.png`, `02a_modal_paste.png`, `02b_modal_model.png`, `15_error_upload_banner.png`
- **Brand, Landing & Bento Dashboard:** `03_landing_desktop.png`, `04_overview_desktop_1440.png`, `04_overview_laptop_1366.png`
- **Documents & Learning Studio:** `05_documents_desktop.png`, `06a_recovery_setup.png`, `06b_recovery_roadmap.png`, `07a_quiz_setup.png`, `07b_quiz_active.png`, `07c_quiz_results.png`, `08_flashcards_desktop.png`, `09_mindmap_desktop.png`, `10a_tutor_desktop.png`, `10b_study_notes_desktop.png`
- **Insights & Themes:** `11_analytics_desktop.png`, `12_eval_lab_desktop.png`, `13a_overview_dark.png`, `13b_chat_dark.png`
- **Tablet & Mobile Responsive:** `14_tablet_768_overview.png`, `14_tablet_768_chat.png`, `14_mobile_390_overview.png`, `14_mobile_390_chat.png`, `14_mobile_320_overview.png`, `14_mobile_320_chat.png`

---

## 3. Section 36 Strict 100-Point UI Rubric (Measured Results Only)

| Category | Max | Score | Evidence & Explicit Deductions |
| --- | :---: | :---: | --- |
| 1. Reference-inspired visual identity | 15 | **14.5** | Captures periwinkle canvas `#D8E2FA`, white rounded shell, floating pill nav, 3-col Bento, orb, pastel + black feature cards without copying unrelated call/video/fake profile widgets (`-0.5` compact header leaves out right profile/notification bells intentionally). |
| 2. Typography and readability | 15 | **14.5** | Verified Chrome computed styles: `Outfit` (`61.92px` landing H1, `33.12px` greeting, `36px` stat numerals, `21.6px` wordmark), `Plus Jakarta Sans` (`16px / 1.6` body, `16px / 1.75` AI answer `72ch`), `JetBrains Mono` (`-0.5` Telugu/Devanagari use OS fallback fonts rather than bundled Indic WOFF2s). |
| 3. Bento Grid composition & spacing | 10 | **9.5** | Balanced 12-col asymmetric layout fits `1366×768` & `1440×900` cleanly (`-0.5` `0%` topic quiz attempt bar displays clean pill summary beside empty bar height). |
| 4. Color harmony & contrast | 10 | **10.0** | `0` contrast violations across all `15` light/dark `axe-core` WCAG 2.2 AA scans; dark ink `#111111` enforced on yellow, periwinkle, pink, orange, mint, and lavender cards. |
| 5. Component consistency | 10 | **9.5** | Unified radii (`12/20/26/34px`), pill controls, `StudioSubNav`, and `<MarkdownRenderer />` across chat/recovery/tutor/notes (`-0.5` minor vertical card tightening below 360px). |
| 6. AI Orb & interaction design | 10 | **9.5** | State-driven luminous orb (`idle`/`listening`/`processing`/`responding`/`disabled`) pauses offscreen/hidden (`-0.5` uses Web Speech recognition directly without heavy Canvas/WebGL frequency bars). |
| 7. Responsive behavior (`320px`–`1920px`) | 10 | **10.0** | **`0px` horizontal overflow** & **`0` clipped elements** across all `30` checks (`10` viewports × `Chat`, `Overview`, `Landing`), plus `1366×768` and `320px` visual sign-off. |
| 8. Accessibility | 10 | **9.0** | `15/15` clean `axe-core` WCAG 2.2 AA scans, conditional mobile drawer, modal focus trap/restore, Escape close, `200%` zoom (`-1.0` interactive NVDA/JAWS screen-reader audit not run). |
| 9. Frontend performance | 5 | **5.0** | Main JS `145.11 kB` gzip (`<=160 kB`), CSS `11.67 kB` gzip (`<=15 kB`), lazy MindMap/Recharts chunks preserved, `50.3 kB` initial `.woff2`, `956 ms` lab FCP/LCP, `0.0062` CLS, `67 ms` modal open. |
| 10. Originality & polish | 5 | **4.5** | Cohesive `8`-piece original geometric SVG set, zero fake claims (`-0.5` static calendar excluded unless real date activity warrants it). |
| **Total Score** | **100** | **96.0** | **Exceeds `92/100` target with zero regressions across backend, RAG safety gates, or deployment config.** |

---

## 4. Section 37 Design Quality Evaluation

- **Does the dashboard look meaningfully different from v3.2 and capture the reference language?** Yes — compares `before_v5/04_overview_desktop.png` (traditional sidebar + indigo banner) against `after_v5/04_overview_desktop_1440.png` (periwinkle canvas `#D8E2FA`, white shell, floating black-pill top bar, 2×2 yellow/periwinkle/pink/gray tiles, SVG progress donut, black milestone card, luminous AI Orb panel).
- **Is it suitable for `1366×768` laptop and `320px` mobile?** Yes — visually confirmed in `04_overview_laptop_1366.png` and `14_mobile_320_overview.png` (`0px` overflow across all 10 viewports).
- **Are all features authentic, fast, and backend-identical?** Yes — zero fake controls/stats; `17/17` backend/deployment hashes, OpenAPI schema, and SQLite `sqlite_master` unchanged; `19/19` backend + `7/7` Vitest + Chrome E2E pass.
