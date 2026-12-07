# Voice Engine & 8-State AI Orb Report — Workshop AI 6.0

## 1. Architecture Overview

Workshop AI 6.0 upgrades the centralized voice pipeline (`frontend/src/utils/speechController.js`, `frontend/src/components/ChatPanel.jsx`, `frontend/src/components/bento/AIOrb.jsx`, `backend/app/llm.py`, `backend/app/main.py`) with dual STT pathways, configurable TTS playback, and a fine-grained 8-state orbital visualizer:

### A. Dual Speech-to-Text (STT) Pathways
1. **Browser Web Speech API (`useSpeechRecognition`):**
   - Zero-latency local dictation in Chrome/Edge with BCP-47 locale switching (`en-US`, `te-IN`, `hi-IN`).
   - Enforces single-session locking, `resultIndex` non-duplicating append, TTS pre-mute before mic start, explicit error mapping (`not-allowed`, `audio-capture`, `no-speech`, `network`), optional opt-in `Auto-send voice` (default `Off`), and unmount cleanup.
2. **Groq Whisper Cloud Recording (`useWhisperRecorder` -> `POST /api/audio/transcribe`):**
   - Activated explicitly via opt-in `MediaRecorder` button alongside clear disclosure that audio clips are transmitted only to Groq when `"Stop & Transcribe"` is pressed (`Cancel` discards buffers in RAM cleanly).
   - Populates the editable chat composer textarea rather than auto-submitting silently, allowing user inspection/correction before sending.
   - Backend (`call_groq_whisper_transcribe` in `backend/app/llm.py`) enforces:
     - Feature toggle (`enable_whisper_transcription = True`),
     - Strict `MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024` (25 MB limit),
     - Model allowlist (`whisper-large-v3-turbo` default, `whisper-large-v3` optional),
     - Strictly allowed audio MIME types & extensions (`.webm`, `.wav`, `.mp3`, `.m4a`, `.mp4`, `.mpga`, `.mpeg`, `.ogg`, `.opus`, `.flac`),
     - Explicit `mode` routing (`/audio/transcriptions` vs `/audio/translations`),
     - Zero disk writes and sanitized request tracing through `ProviderRuntime`.

### B. Read-Aloud Text-to-Speech (`useSpeechSynthesis`)
- Cleans Markdown/citation markers via `prepareSpeechText` (`readCode` toggle skips or reads code blocks cleanly).
- Splits text into sentence-aware `<= 220`-character chunks (`splitSpeechChunks`) to avoid browser utterance timeouts.
- Exposes **Play / Pause / Resume / Replay / Stop**, playback rate (`0.85×–1.5×`), and explicit **system voice selector `<select>`** filtered cleanly against loaded `speechSynthesis.getVoices()`.

### C. 8-State Orbital State Machine (`AIOrb.jsx` + `styles.css`)
Visual states styled distinctly via `.orb-state-<state>` and `[data-orb-state]`:
- `idle`
- `recording` (crimson/active listening cadence)
- `transcribing` (amber-gold audio decode cadence)
- `retrieving` (cool cobalt retrieval cadence)
- `generating` (sky-blue token generation cadence)
- `verifying` (mint citation validation pulse)
- `speaking` (violet TTS playback cadence)
- `error` (static subdued error ring)

Motion pauses automatically when scrolled out of viewport (`IntersectionObserver`), when the tab is hidden (`visibilitychange`), or when `prefers-reduced-motion: reduce` is active.

---

## 2. Verification & Explicit Testing Limitations

- **Automated Verification Executed (`PASS`):**
  - `backend/tests/test_phase4_whisper_voice.py`: validates `25 MB` cap (`audio_too_large`), empty upload rejection, disallowed MIME/extension rejection, disallowed model rejection, clean `transcribe` vs `translate` endpoint selection, and no-disk-write handling via mocked Groq HTTP responses.
  - `frontend/src/__tests__/WorkshopAI_v60_Phase4.test.jsx` & `WorkshopAI_v52.test.jsx`: validates `MediaRecorder` start/cancel/stop-and-transcribe composer population, TTS voice selection dropdown, `useSpeechRecognition` error/interim states, and `AIOrb` state transitions under Vitest + JSDOM mocks.
- **Unmeasured / Live Hardware Scope Disclosure:** Automated CI and headless Chrome verification tested DOM state, CSS state classes, and API boundaries with synthetic audio blobs and mocked `MediaRecorder` / `SpeechSynthesis`. **Real physical microphone acoustic noise floors, browser mic hardware permissions prompts, and live OS loudspeaker TTS audio output were not evaluated acoustically in an automated hardware rig.**
