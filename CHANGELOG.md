# Changelog — Workshop AI

## [3.2.0] — Premium UI/UX, Typography, Accessibility & Regression-Safe Optimization (`polish/v3.2`)

### Added
- **Centralized Design Tokens & Self-Hosted WebFonts (`frontend/src/styles/tokens.css`, `frontend/src/main.jsx`):**
  - Added WCAG 2.2 AA contrast-verified light & `[data-theme='dark']` semantic color, spacing (`--space-1`..`--space-16`), fluid `rem`/`clamp` typography, radius, elevation, z-index, and focus-ring tokens.
  - Bundled self-hosted Latin WOFF2 packages `@fontsource/inter` (400/500/600/700), `@fontsource/plus-jakarta-sans` (600/700), and `@fontsource/jetbrains-mono` (400) with Indic OS fallback stack (`Noto Sans Telugu`, `Noto Sans Devanagari`, `Nirmala UI`).
- **Real Chrome E2E Suite & Audit Tooling (`frontend/e2e/browser_workflow.mjs`, `frontend/package.json`):**
  - Added `npm run test:browser` using Playwright targeting local Google Chrome and `@axe-core/playwright` for real-browser workflow, multi-doc comparison, SSE streaming, 200% zoom, and 320px reflow checks.
- **Release Audit Documentation:** Added `UI_AUDIT_REPORT.md`, `TYPOGRAPHY_GUIDE.md`, and `ACCESSIBILITY_REPORT.md`.

### Changed
- **Overview, Navigation & Learning Studio Polish:**
  - Grouped `SidebarNav.jsx` under `LEARN` & `INSIGHTS`, updated badge label (`Flagship` -> `Core`), and enforced `data-mobile-open` + `visibility: hidden` for collapsed mobile drawers (`<=960px`).
  - Refined `OverviewDashboard.jsx` (`Ready to learn?`, original SVG `VerifiedNotesIllustration`, `tabular-nums` KPI cards, white Learning tools cards with restrained icon wells and `ArrowUpRight`, real `Continue learning` state) and `LandingView.jsx` (`51.84px` display H1).
  - Enhanced `ChatPanel.jsx` readability (`16px / 1.7` `Inter`, `max-width: 72ch`, `lang={language}`, smart non-intrusive `nearBottomRef` streaming scroll) and added `Section` metadata badge in `SourceCard.jsx`.
  - Added non-color `.quiz-option-item.selected` border state (`QuizLabView.jsx`), `ArrowLeft`/`ArrowRight` flashcard keyboard navigation (`FlashcardsView.jsx`), and modal opener focus restoration (`PasteNotesModal.jsx`).

### Fixed
- Eliminated initial console `404` error by adding an inline SVG data-URI favicon in `frontend/index.html`.
- Fixed button/control font inheritance (`button, input, select, textarea { font-family: inherit }`) so headings/buttons no longer fall back to `Arial`.
- Fixed `320px` header overflow (`339px` -> `320px`, `0px` horizontal overflow across all 10 tested viewports `320px`–`1920px`).
- Resolved all `axe-core` WCAG 2.2 AA violations across all `14` light/dark scans (`0` remaining violations), including hidden file input `aria-label` (`DocumentsView.jsx`, `ChatPanel.jsx`), translucent `.status-meta` emerald contrast (`#047857`), subtle slate contrast (`--text-secondary: #475569`), and dark-mode button/primary contrast (`--primary-ink: #a5b4fc`).
- Fixed blank initial-paint Recharts bars in `AnalyticsView.jsx` and `EvalLabView.jsx` (`isAnimationActive={false}` + `role="img"` + `aria-label` + dark tick/grid contrast).
- Replaced colliding MindMap grid coordinates with BFS depth-aware hierarchy and padded `smoothstep` edge labels (`MindMapView.jsx`).
- Fixed `DocumentsView.jsx` checkbox state (`isSelectedForMulti` fallback to `isActive`) and resolved multi-doc `passage_id` React duplicate-key warnings using composite `doc_id` + `passage_id` + `citation_number` keys across citation-aware views.

### Preserved
- Zero modifications to `backend/app/`, FastAPI endpoints, FAISS, BM25, RRF, embeddings, Groq integration, SQLite schema, Vercel/Render deployment files, or `.env` handling.

## [3.1.0] — Stabilization, Core Hardening, Bug Fixes & UI/UX Polish (`stabilization/v3.1`)

### Backend, Config & RAG Pipeline
- **`backend/app/config.py`**: Ignored empty/whitespace `ENABLE_CROSS_ENCODER` values so `LIGHTWEIGHT_MODE=true` is never accidentally overridden by blank env vars. Synced `.env` with `LIGHTWEIGHT_MODE`, `ENABLE_HYBRID_RETRIEVAL`, `ENABLE_RERANKER`, `ENABLE_CROSS_ENCODER`, `MAX_UPLOAD_MB`, and `RATE_LIMIT_RPM`.
- **`backend/app/main.py`**: Moved synchronous CPU-heavy PDF/TXT parsing and embedding inside `async def upload_handout` onto FastAPI's worker pool using `await run_in_threadpool(...)` to keep the asyncio event loop non-blocking.
- **`backend/app/vector_store.py`**:
  - Included chunk size (`::c{max_passage_chars}`) in `_model_cache_key()` to prevent stale vector cache collisions across chunking settings.
  - Added finite-value validation (`np.all(np.isfinite(...))`) on cached and freshly encoded embeddings before FAISS indexing.
  - Updated `_restore_from_storage()` to query workspaces via locked `SQLiteStorage.list_workspaces()`.
  - Updated `hybrid_rerank` to pass the contextualized query (`max(clean_queries, key=len)`) instead of the unexpanded first query when rewriting pronoun follow-ups.
- **`backend/app/storage.py`**:
  - Added workspace/conversation indexes (`idx_messages_conv`, `idx_flashcards_ws_doc`, `idx_recovery_ws`, `idx_quiz_attempts_ws`).
  - Added `np.isfinite` validation on `embedding_cache` reads and writes.
  - Updated `delete_document()` to cascade-delete orphaned `flashcards` for `(workspace_id, doc_id)` inside the same transaction.
- **`backend/app/llm.py`**: Updated `stream_groq_chat` 400 fallback to retry without `response_format` on `"json"` validation errors as well as `"response_format"` errors using a non-mutating copy of the payload.
- **`backend/app/studio.py`**:
  - Deduplicated quiz options, resolved letter/index/case MCQ `correct_answer` values against options, fell back optionless MCQs cleanly to `short_answer`, normalized `True`/`False` options, kept contiguous question IDs (`q_1..q_n`), and raised `GroqServiceError(502, "invalid_ai_response")` when empty.
  - Deduplicated flashcard fronts and mind-map node/edge IDs, raising clear errors on empty AI generations.

### Frontend, Accessibility & UI/UX
- **`frontend/src/App.jsx`**: Added `ViewErrorBoundary` around lazy-loaded workspace tabs; prevented concurrent question submissions during `isAsking || isUploading`; aborted in-flight chat generation when replacing/deleting documents or starting a new conversation.
- **`frontend/src/components/HeaderBar.jsx`**: Synced `draftModel` with async `modelId` updates from `/api/health`; added `Escape` key and outside-click dismissal to the Groq model popover.
- **`frontend/src/components/PasteNotesModal.jsx`**: Added `Escape` key and backdrop click dismissal, auto-focus on the notes textarea, and fresh state reset on open.
- **`frontend/src/components/DocumentsView.jsx`**: Added `Escape`/backdrop close to the delete confirmation modal, `Enter`/`Escape` shortcuts to inline rename, and action lock (`busyDocId`) against double-clicks.
- **`frontend/src/components/ChatPanel.jsx` & `MarkdownRenderer.jsx`**: Added clipboard `.catch()` safety, unmount cleanup for speech synthesis / voice recognition / copy timers, and `aria-pressed` / `aria-expanded` attributes.
- **`frontend/src/components/RecoveryView.jsx`, `QuizLabView.jsx`, `FlashcardsView.jsx`, `AnalyticsView.jsx`, `EvalLabView.jsx`**: Added unmount cancellation guards, `New Quiz` reset button, step/rating concurrency guards, and manual `Prev`/`Next` flashcard navigation.
- **`frontend/src/components/LandingView.jsx` & `frontend/src/styles.css`**: Removed literal backtick artifact in copy, styled `.quiz-score-banner`, `.view-error-card`, dark-mode React Flow controls, and eliminated `<768px` mobile grid overflow.

### Documentation & Tests
- Added v3.1 backend regression tests in `backend/tests/test_workshop_ai_v3.py` (`19` total backend tests) and frontend UI/modal/concurrency regression tests in `frontend/src/__tests__/WorkshopAI.test.jsx` (`6` total frontend tests).
- Updated `README.md` (portable relative paths and updated verification commands) and added `AUDIT_REPORT.md`, `CHANGELOG.md`, `TEST_REPORT.md`, and `PERFORMANCE_REPORT.md`.
