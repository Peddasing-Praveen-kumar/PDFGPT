# Changelog — Workshop AI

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
