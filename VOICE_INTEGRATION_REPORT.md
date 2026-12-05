# Voice & AI Orb Integration Report — Workshop AI 5.2 (`fix/workshop-ai-v5.2`)

## 1. Architecture & Centralized Controller ([speechController.js](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/utils/speechController.js))
Replaced duplicated inline Web Speech handlers in [ChatPanel.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/ChatPanel.jsx) and [OverviewDashboard.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/OverviewDashboard.jsx) with centralized React hooks (`useSpeechRecognition` and `useSpeechSynthesis`) plus pure text-processing helpers (`prepareSpeechText`, `splitSpeechChunks`, `findBestVoice`, `mapRecognitionError`).

---

## 2. Speech-to-Text (`useSpeechRecognition`)
- **Explicit Lifecycle States:** `idle` | `requesting_permission` | `listening` | `processing` | `transcript_ready` | `error` | `unsupported`.
- **Single-Session Lock & Cancellation Safety:** Guards against rapid double-clicks with `activeLockRef`, stops active TTS via `onBeforeStart: () => tts.stop()` before starting microphone capture, and cleans up event listeners (`onstart`, `onresult`, `onerror`, `onend`) + `abort()`/`stop()` on unmount.
- **Interim Preview & Non-Duplicating Final Transcript:** Sets `interimResults = true`, indexes from `evt.resultIndex` to prevent duplicate sentence appending, shows live `.mic-status-banner` interim text with a Cancel button, and writes finalized text into the editable composer textarea.
- **Optional Opt-In Voice Auto-Send:** Added `data-testid="auto-send-voice-toggle"` (`Auto-send voice: Off` by default). Mic capture never auto-restarts after TTS finishes.
- **Specific Error Mapping:** Separately maps `not-allowed` / `service-not-allowed`, `no-speech`, `audio-capture`, `network`, and manual `aborted` cancellation without leaving `listening` stuck.

---

## 3. Text-to-Speech (`useSpeechSynthesis`)
- **Speech Text Normalization (`prepareSpeechText`):** Strips citation tokens `[1]`, Markdown formatting symbols (`###`, `**`, `*`, links, table pipes, backticks), and skips fenced code blocks with `"See the code snippet on screen."` by default (reversible via `"Read code"` checkbox).
- **Long-Text Sentence Chunking (`splitSpeechChunks`):** Splits prepared answers into `<= 220`-character sentence-aligned chunks queued sequentially with monotonic `playbackTokenRef` checks to prevent browser cutoff or stale `onerror` races across message switches.
- **Async Language Voice Selection (`voiceschanged`):** Synchronizes system voices across `en-US`, `te-IN`, and `hi-IN` (`findBestVoice`) and displays an explicit non-blocking warning (`data-testid="voice-warning"`) when non-English voices (`Telugu`, `Hindi`) are missing in the current browser instead of failing silently.
- **Per-Message Playback Bar (`data-testid="tts-player-bar"`):** Supports **Play / Pause / Resume / Replay / Stop**, playback speed selector (`0.85x`, `1.0x`, `1.15x`, `1.3x`), and **"Read code"** toggle; cancels cleanly on navigation, document switch, language switch, or unmount.

---

## 4. Accurate AI Orb States ([AIOrb.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/bento/AIOrb.jsx), [styles.css](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles.css))
- Added `data-orb-state` reflecting true state priority: `disabled` (no notes), `listening` (active mic), `speaking` (active TTS), `streaming` (live SSE tokens arriving), `processing` (awaiting response), `error` (mic/TTS error), and `idle`.
- Added distinct `.orb-state-streaming`, `.orb-state-speaking`, and `.orb-state-error` visuals respecting `prefers-reduced-motion: reduce`, tab visibility pause, and intersection pause, surfaced on both `AIOrb` and `[data-testid="voice-orb-status"]` in the chat toolbar.

---

## 5. Verification Scope & Honest Honesty Constraint
- Automated Vitest tests in [WorkshopAI_v52.test.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/__tests__/WorkshopAI_v52.test.jsx) verify `useSpeechRecognition` & `useSpeechSynthesis` using mocked browser `SpeechRecognition` / `speechSynthesis` APIs (testing interim updates, permission denied error state, mic cancels TTS, Play/Pause/Resume controls, `Auto-send voice: Off` default, missing Telugu voice notice, citation/markdown stripping, and `<= 120`/`<= 220` chunk splitting). Acoustic speaker audio output was not subjectively auditioned over hardware speakers because automated CI executes headless.
