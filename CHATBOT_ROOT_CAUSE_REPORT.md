# Chatbot Root Cause & Fix Report — Workshop AI 5.1

**Branch:** `hotfix/workshop-ai-v5.1` (off `design/workshop-ai-v5-creative-bento` `1c7186e`)  
**Date:** 2026-12-05  
**Scope:** Live reproduction, diagnosis, and regression-safe repair of chatbot, streaming, Quick Ask, UI accessibility, and Groq API integration failures.

---

## 1. Executive Summary

Reproducing the Workshop AI 5.0 application in real headless Google Chrome (`127.0.0.1:5173` -> FastAPI `127.0.0.1:8000` -> live Groq API) uncovered **multiple genuine defects across backend Groq handling, citation/newline post-processing, SSE client parsing, React concurrency/state synchronization, and accessible button semantics** that explained intermittent hangs, missed submissions, malformed prose, and failed automation/screen-reader flows.

All confirmed issues have been fixed minimally without altering the Creative Bento visual identity, FAISS/BM25/RRF retrieval core, SQLite schema (`24` objects preserved), or API contracts.

---

## 2. Live Failures Reproduced & Exact Root Causes

### RC-01: Groq TPD/TPM Rate-Limit Stall (19s Freeze), `503` Misclassification & Reasoning Token Starvation (`backend/app/llm.py`)
- **Observed Symptom:** Live `POST /api/chat` and Learning Studio calls hung for **~19 seconds** per request before returning generic `503 Service Unavailable` (`"Groq API rate limit reached. Wait a moment and retry your question."`) without actionable wait duration or model guidance. Additionally, minimal token tests on `openai/gpt-oss-20b` showed `"reasoning"` tokens exhausting completion budgets before any `"content"` emitted.
- **Root Cause Verified Live:**
  1. Groq's `on_demand` tier enforces **8,000 TPM** and **200,000 TPD** on `openai/gpt-oss-20b` (observed at `Used 199537 / 200000` from prior sessions, returning `429 rate_limit_exceeded` with headers `retry-after: 450` and `x-should-retry: false`, `"Please try again in 7m29.28s"`).
  2. `call_groq_chat` (`backend/app/llm.py`) ignored `x-should-retry: false` and large `retry-after` values, sleeping up to 8s twice across retries (burning ~19s on an unrecoverable multi-minute quota block), returned `status_code=503` instead of `429`, and stripped the real retry cooldown.
  3. Because `openai/gpt-oss-20b` spends hidden `"reasoning"` tokens before emitting `"content"` (measured `79` reasoning tokens at `1029.2 ms` vs `35` reasoning tokens at `718.6 ms` with `reasoning_effort="low"`) and requests had no explicit `max_completion_tokens` bound, each call over-reserved token quota.
  4. `_consume_sse_stream` in SSE streaming mode neither called `resp.read()` before reporting `>=400` errors (hiding real `404 model_not_found` messages behind generic `"Groq API error (HTTP 404)."`) nor checked whether streamed `"content"` was empty, allowing empty streams to fall through into `"The uploaded notes don't specify that detail."` (`grounded: false`).
- **Fix Applied (`backend/app/llm.py`):**
  - Added shared helpers `_build_groq_payload`, `_should_retry_rate_limit`, `_build_rate_limit_error`, and `_strip_rejected_optional_params`.
  - Fail fast immediately (`0` pointless retry sleeps) when `x-should-retry: false` or `retry-after > 8s`, returning HTTP `429` (`error_type="groq_rate_limit"`) with sanitized wait hint and top-bar model switch suggestion (never leaking org IDs or API keys).
  - Enabled `reasoning_effort="low"` automatically for `openai/gpt-oss-*` models (dropping cleanly if rejected by custom endpoints) and bounded `max_completion_tokens=1100`.
  - Updated `_consume_sse_stream` to read error bodies cleanly on `>=400` and raise explicit `GroqServiceError(502, "groq_invalid_response")` when a streamed completion contains empty `"content"`.

### RC-02: Non-ASCII Fullwidth Citation Brackets (`【P2】`) & Double-Escaped `\n\n` Newlines (`backend/app/llm.py`)
- **Observed Symptom (Verified in Real Chrome Screenshots):** `openai/gpt-oss-120b` responses occasionally rendered literal `【P2】` unicode brackets inline (unclickable) alongside redundant `[1] [2] [3]` chips appended at the end, and literal `\n\n1. ...` characters in markdown paragraphs.
- **Root Cause:**
  1. `_CITATION_TOKEN_RE = re.compile(r"\[((?:D\d+-)?[pP]\d+)\]")` matched only ASCII brackets (`[P2]`), ignoring fullwidth `【P2】` brackets.
  2. Double-escaped markdown linebreaks (`\\n\\n`, `:\\n`) inside LLM JSON `"answer"` strings stayed literal `\n\n` instead of real newlines for `MarkdownRenderer`.
- **Fix Applied (`backend/app/llm.py`):** Updated `_CITATION_TOKEN_RE` to match both `[...]` and `【...】`, and unescaped markdown list/paragraph `\n` delimiters safely in `verify_and_build_response`.

### RC-03: SSE Client Drops Trailing EOF Frame & CRLF Delimiters + Token Scroll Thrash (`frontend/src/api.js`, `frontend/src/components/ChatPanel.jsx`)
- **Observed Symptom / Code Defect:** `streamChatQuestion` (`frontend/src/api.js`) broke out of `while (true)` on `{ done: true }` without flushing a trailing SSE frame lacking `\n\n` at EOF, split strictly on `\n\n` instead of `\r?\n\r?\n`, and `ChatPanel` ran smooth `scrollIntoView` on every single streamed token (`streamingDraft`).
- **Fix Applied:** Extracted shared `dispatchSseFrame` helper handling `\r?\n\r?\n` & `\r?\n` splits plus trailing `buffer` flush at EOF; switched streaming `scrollIntoView` to `behavior: 'auto'` during active deltas; added `formatStreamingPreview` so progressive drafts display readable text instead of raw JSON braces.

### RC-04: Overview Quick Ask Double-Submit Race Condition & Stale Request Unlocking (`frontend/src/App.jsx`, `frontend/src/components/OverviewDashboard.jsx`, `frontend/src/components/ChatPanel.jsx`)
- **Observed Symptom (Reproduced Live in Chrome):** Clicking two starter suggestion pills in `OverviewDashboard` sent both questions into chat (`userBubblesRightAfterRace: 4` from `2` baseline -> `cardsAfterRace: 3`), leaving an orphaned user bubble without reply. Additionally, aborting an old chat via New Chat / Replace Doc could leak `"Generation stopped by user."` into the new thread or clear the loading lock of a newer request.
- **Root Cause:** `handleQuickAskFromOverview` used `setTimeout(() => handleAskQuestion(q), 30)` while `handleAskQuestion` relied on async React `isAsking` state instead of a synchronous ref lock and request ID token; `OverviewDashboard` starter pills and quick-ask input lacked `isAsking || isUploading` disabled guards; `handleDocumentsChanged(null)` left stale messages + active follow-up pills when all documents were deleted.
- **Fix Applied:** Added synchronous `isAskingRef`, monotonically increasing `activeRequestIdRef`, and `abortReasonRef` (`'stop'` vs `'reset'`) in `App.jsx`; removed `setTimeout(30)` race in `handleQuickAskFromOverview`; cleared stale messages/conversation on all-document delete; disabled quick-ask & followup pills whenever `!activeDoc || isAsking || isUploading`.

### RC-05: Missing Accessible Names at `1366×768` & `<=480px` + Heading/Landmark `axe-core` Violations (`FloatingNav.jsx`, `App.jsx`, `OverviewDashboard.jsx`, Studio Views)
- **Observed Symptom (Reproduced Live in Chrome):** At `1366×768` laptop width, `.hide-md-label` hid `"Paste Notes"` while the `<button>` lacked an `aria-label`, causing `getByRole('button', { name: /Paste Notes/i })` to fail/timeout (`task-1349`) and leaving `navEmptyNames1366: 1`. At `390×844` mobile, `.brand-lockup-btn`, `Upload`/`Replace`, and `Paste Notes` all had empty accessible names (`navEmptyNames390: 3`). `axe-core` also flagged `page-has-heading-one`, `landmark-one-main`, `landmark-no-duplicate-banner`, and `heading-order` on non-chat views.
- **Fix Applied:** Added explicit `aria-label` attributes in `FloatingNav.jsx` (plus a `<datalist>` suggesting verified Groq models on `#model-id-input`), wrapped non-chat views in `<motion.main>` in `App.jsx`, replaced `<header className="bento-greeting-bar">` with `<div>` in `OverviewDashboard.jsx`, established consistent `h1 -> h2 -> h3` hierarchy across views with alias selectors in `styles.css`, achieving **`0` empty accessible names** (`1366` & `390`) and **`0` `axe-core` violations** across desktop light/dark and Studio scans.

### RC-06: Global Model Selection Ignored by Learning Studio Modules & Flashcards Spacebar Shortcut
- **Root Cause:** Switching models in the top bar only updated `modelId` for `/api/chat`; none of `RecoveryView`, `QuizLabView`, `FlashcardsView`, `MindMapView`, or `TutorNotesView` received `modelId`. Also, `FlashcardsView` advertised `"press Space to flip"` without a global `Space` key handler when focus was not on the card button.
- **Fix Applied:** Passed `modelId` cleanly to all Studio views and forwarded `model: modelId || undefined` in API requests; added global `Space` flip shortcut in `FlashcardsView.jsx` (when focus is outside inputs/buttons/links). Also fixed `askAndWaitWithRetry` in `frontend/e2e/browser_workflow.mjs` so 3 consecutive `groq-error-card` results fail loudly instead of silently inspecting an earlier response.

---

## 3. Verification Outcome Summary (Post-Final-Edit)
- **Backend (`pytest`):** `23 passed, 1 warning in 29.47s` (`0 failed`, `0 skipped`) — up from `19` baseline tests with `4` new v5.1 regression tests.
- **Frontend (`Vitest`):** `8 passed (8)` across `2` test files in `11.76s` (`0 failed`).
- **Real Chrome E2E (`npm run test:browser` with `E2E_MODEL=openai/gpt-oss-120b`):** `PASSED` in `16s` (`0` console errors, `0` page errors, `0px` horizontal overflow at `1366×768` and `320×640`).
- **Live Default Model Spot Check (`openai/gpt-oss-20b`):** `POST /api/chat` returned `200 OK` (`1647.4 ms`, `"results.csv [1]"`, `grounded: true`, verified `P1`). *(Note on cumulative quota: Groq's free `on_demand` tier imposes `200,000` TPD / `8,000` TPM per key; once earlier runs approached `199.6k/200k` TPD, v5.1 now fails fast with exact wait hints and lets the user switch to `openai/gpt-oss-120b` or `qwen/qwen3.8-27b` across both AI Chat and Learning Studio.)*
