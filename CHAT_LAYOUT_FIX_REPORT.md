# Chat Layout Fix Report — Workshop AI 5.2 (`fix/workshop-ai-v5.2`)

## 1. Executive Summary
Reproduced and resolved the severe chat viewport overflow and off-screen composer failure demonstrated in `before_chat_1366.png` and `before_chat_fullpage_1366.png` on workspace `ws_zldo5vp9` (`WEEk-8(Linear-D4).pdf`, 11 passages). Before the fix, intrinsic content growth inside `.source-panel` expanded the entire chat shell to `1855px` (`docScrollH: 1895px` on a `768px` laptop screen), pushing `.composer` off-screen (`top: 1342`) and creating a `586px` empty gap above the input bar.

---

## 2. Measured Before vs After Bounding Rects (`1366×768` & `390×844`)

| Metric | Before v5.2 (`ws_zldo5vp9`, `1366×768`) | After v5.2 (`1366×768`) | After v5.2 Mobile (`390×844`) |
|---|---|---|---|
| Viewport Height | `768px` | `768px` | `844px` |
| `document.documentElement.scrollHeight` | **`1895px`** (broken page scroll) | **`768px`** (`0px` overflow) | `<= 844px` (`0px` horizontal overflow) |
| `.creative-app-shell` Height | `1855px` | **`728px`** (`bottom: 748px`) | `100dvh` bounded |
| `.messages-scroll` Box (`height` / `overflowY`) | `1639px` (wasted `586px` gap) | **`444px–514px`** (`auto`, `contain`) | Bounded flex scroll |
| `.composer` Position (`top` / `bottom`) | **`top: 1342px`** (OFF-SCREEN!) | **`top: 616px–647px`**, **`bottom: 747px`** | **`bottom: 844px`** (LOCKED ON-SCREEN) |
| `.source-panel-body` (`height` / `overflowY`) | Expanded parent row (`1791px`) | **`603px`** (`auto`, `contain`) | Mobile inline drawer |

---

## 3. Exact Root Causes & Applied Repairs

1. **Height-Unbounded Shell & Grid Track Stretching ([styles.css](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles.css)):**
   - Locked `.creative-app-shell.shell-chat-focus` to `flex: 0 0 auto; height: calc(100vh - 40px); height: calc(100dvh - 40px); max-height: calc(100dvh - 40px); min-height: 0;` and `.shell-main-body` to `overflow: hidden` when chat focus is active (non-chat views like Overview, Documents, Recovery, Quiz, and Landing retain natural scrollable height).
   - Added `height: 100%; grid-template-rows: minmax(0, 1fr);` to `.workspace-grid` and `.chat-knowledge-layout`, and `height: 100%; overflow: hidden;` to `.chat-panel` and `.source-panel`.
   - Enforced `flex: 1 1 0%; min-height: 0; overflow-y: auto; overscroll-behavior: contain;` on both `.messages-scroll` and `.source-panel-body` so Source Evidence passages scroll independently without pushing `.composer` off-screen.
   - Bounded `@media (max-width: 1120px)` and `@media (max-width: 767px)` chat shells (`.periwinkle-outer-canvas:has(.shell-chat-focus) { padding: 0; }`) instead of reverting mobile chat focus to `height: auto`.

2. **Composer Ergonomics, IME Safety & Draft Preservation ([ChatPanel.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/ChatPanel.jsx), [App.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/App.jsx)):**
   - Auto-expanding multiline `<textarea>` (`max-height: 140px`, bottom-aligned `.composer-box`).
   - Full IME composition guard (`onCompositionStart`, `onCompositionEnd`, `e.nativeEvent?.isComposing`, `e.keyCode === 229`) + `Shift+Enter` newline handling without accidental submission.
   - Added compact `.composer-context-bar` displaying active handout / multi-doc search scope pill (`Context: <filename>`).
   - Returned `Promise<boolean>` from `handleAskQuestion` so failed requests restore the user's typed question back into the composer instead of silently clearing it, while retrying from `.api-error-card` cleanly deduplicates the textarea draft.

3. **Smart Auto-Scroll & Floating `"Jump to latest"` Control ([ChatPanel.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/ChatPanel.jsx)):**
   - Tracks `nearBottomRef` (`scrollHeight - scrollTop - clientHeight < 96`) so manual upward scrolling is never overridden during SSE streaming or incoming messages.
   - Surfaces a right-aligned floating `.jump-latest-btn` (`data-testid="jump-latest-btn"`) above `.composer` whenever the user scrolls upward on long conversations.

4. **Source Evidence Panel Organization ([SourcePanel.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/SourcePanel.jsx), [App.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/App.jsx)):**
   - Added **Answer Sources (`K`)** vs **All Passages (`N`)** tabs, defaulting to Answer Sources whenever an active answer carries verified citations (and automatically scoping `answerCitations` to the active document's latest answer rather than stale messages from replaced handouts).
   - Reads `cit.supporting_text || cit.quote`, truncates long previews cleanly at `190` chars with per-card `"Expand"` / `"Show less"` toggles, and preserves composite `(doc_id, passage_id, citation_number)` highlighting.

---

## 4. Verification & Evidence
- **Before Screenshots (`ws_zldo5vp9`):** [before_chat_1366.png](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/v52_before/before_chat_1366.png), [before_chat_fullpage_1366.png](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/v52_before/before_chat_fullpage_1366.png)
- **After Screenshots:** [after_summary_1366.png](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/v52_after/after_summary_1366.png), [after_chat_1366.png](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/v52_after/after_chat_1366.png), [after_all_passages_1366.png](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/v52_after/after_all_passages_1366.png), [after_mobile_390.png](file:///C:/Users/pedda/.gemini/antigravity/brain/39f727e7-f44e-43a9-abb4-cfd7aaba7bce/screenshots/v52_after/after_mobile_390.png)
- Verified independent `.source-panel-body` scrolling leaves `.composer.top` locked with `0px` drift during live Chrome E2E (`frontend/e2e/browser_workflow.mjs`).
