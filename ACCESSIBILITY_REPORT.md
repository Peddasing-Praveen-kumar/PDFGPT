# Workshop AI 3.2 — Accessibility Report (WCAG 2.2 AA)

- **Standard Targeted:** WCAG 2.2 Level AA (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`)
- **Automated Scanner:** `@axe-core/playwright` running inside real Google Chrome across both Light and Dark themes.
- **Result Summary:** **`0` remaining violations across all `14` scanned application views and modal/theme states.**

---

## 1. Automated `axe-core` Coverage (`14 / 14` Clean Scans)

| # | Scanned State | Theme | BEFORE Defects Observed | AFTER Violations |
| --- | --- | --- | --- | :---: |
| 1 | `chat_light` | Light | Contrast failures on `.status-meta` (`3.93:1`) & muted slate labels (`4.34:1`) | `0` |
| 2 | `modal_paste_light` | Light | Missing focus-restore target after close | `0` |
| 3 | `landing_light` | Light | Contrast checks on subtle text wells | `0` |
| 4 | `overview_light` | Light | `.brand-subtitle` / `.continue-sub` (`4.34:1` on `#f1f5f9`) | `0` |
| 5 | `documents_light` | Light | **Critical:** hidden `<input type="file">` missing accessible label | `0` |
| 6 | `recovery_light` | Light | Muted metadata contrast issues | `0` |
| 7 | `quiz_light` | Light | Selected state relied primarily on subtle styling | `0` |
| 8 | `flashcards_light` | Light | Missing Left/Right arrow card traversal | `0` |
| 9 | `mindmap_light` | Light | Edge labels overlapped; dark canvas lacked theme styling | `0` |
| 10 | `tutor_notes_light` | Light | Missing explicit `lang` attribute on dynamic language content | `0` |
| 11 | `analytics_light` | Light | Charts lacked `role="img"`, `aria-label`, and paired text summaries | `0` |
| 12 | `eval_lab_light` | Light | Charts lacked dark tick contrast and accessible summaries | `0` |
| 13 | `overview_dark` | Dark | **`4` contrast failures:** `#ffffff` on `#6366f1` (`4.46:1`) | `0` |
| 14 | `chat_dark` | Dark | **`13` contrast failures:** `#ffffff` on `#6366f1` (`4.46:1`) | `0` |

---

## 2. Remediations Implemented

1. **Form & Upload Input Labeling (`DocumentsView.jsx`, `ChatPanel.jsx`):** Added explicit `aria-label` attributes to the hidden document replacement `<input type="file">` and chat `.dropzone-file-input`, resolving the critical `axe-core` label failure.
2. **Color Contrast Compliance (`tokens.css`, `styles.css`):**
   - Eliminated translucent `.status-meta` emerald text (`#278c6f` @ `opacity: 0.85` = `3.93:1`) in favor of opaque verified `#047857` on emerald surfaces.
   - Upgraded secondary text on `#f1f5f9` surfaces (`.brand-subtitle`, `.sidebar-footer-desc`, `.continue-sub`) from `#64748b` (`4.34:1`) to `--text-secondary` (`#475569`).
   - Replaced dark-mode white-on-`#6366f1` (`4.46:1`) with high-contrast primary tokens and `--primary-ink: #a5b4fc`.
3. **Focus Management & Keyboard Support:**
   - **Modals (`PasteNotesModal.jsx`, model settings):** Restores keyboard focus cleanly back to the triggering opener element upon dismissal via Close button, `Escape`, or backdrop click.
   - **Mobile Navigation Drawer (`SidebarNav.jsx`, `styles.css`):** Applies `data-mobile-open` and `visibility: hidden` when closed at `<=960px` so collapsed navigation links do not trap offscreen keyboard tab stops.
   - **Flashcards (`FlashcardsView.jsx`):** Added `ArrowLeft` and `ArrowRight` keyboard navigation shortcuts alongside flip controls.
   - **Quiz Options (`QuizLabView.jsx`):** Added explicit `.quiz-option-item.selected` border ring indicator so selection never depends solely on color.
4. **Screen-Reader Semantics for Data Visualizations & Multilingual Answers:**
   - **`AnalyticsView.jsx` & `EvalLabView.jsx`:** Wrapped Recharts visualizations with `role="img"`, contextual `aria-label`, theme-responsive dark axis ticks/grid lines, and readable accessible summary pills below charts.
   - **`ChatPanel.jsx` & `TutorNotesView.jsx`:** Set dynamic `lang={language}` / `lang={tutorLang}` attributes on `.assistant-text` containers.
5. **Zoom & Responsive Reflow (`320px`–`1920px` + `200%` Font Scale):**
   - Verified **`0px` horizontal overflow** and **`0` visible clipped nodes** across all `10` tested viewports (`1920`, `1440`, `1280`, `1024`, `768`, `430`, `390`, `360`, `320`, and `640x360` landscape).
   - Verified `200%` text scaling and `320px` mobile citation card reflow inside `frontend/e2e/browser_workflow.mjs`.

---

## 3. Verification Scope & Honest Limitations

- **Verified Automatically & In Real Chrome:** `axe-core` WCAG 2.2 AA (`14/14` scans, `0` violations), computed contrast ratios, responsive reflow (`10/10` viewports), `200%` text zoom, keyboard modal escape/focus-restore, and flashcard arrow traversal.
- **Not Executed:** An interactive manual session using desktop screen-reader software (NVDA, JAWS, or Apple VoiceOver) was not performed in this build cycle; conducting one prior to live competition judging is recommended to confirm spoken announcements across dynamic SSE chat streaming and React Flow nodes.
