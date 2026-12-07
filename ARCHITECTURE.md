# Architecture Overview — WorkshopNotes AI OMEGA V6.0

## High-Level System Architecture

```mermaid
flowchart LR
  User["Student Browser (React 19 + Vite)"] --> Nav["FloatingNav / StudioSubNav / Ctrl+K Palette"]
  Nav --> Overview["OverviewDashboard (Bento + AnimatedCounter + 3D Orb)"]
  Nav --> Chat["ChatPanel (10 Answer Modes + Inline Visuals + Citations)"]
  Nav --> Voice["VoiceTutorView (10-State GLSL Orb + Web Audio + LessonPlayer)"]
  Nav --> Studio["Learning Studio (Lessons, Recovery, Quiz, Flashcards, MindMap, Exam Coach, Briefing, Whiteboard)"]

  User -->|"/api/* REST & SSE"| API["FastAPI Backend (backend/app/main.py)"]
  API --> Core["Protected Core Engine\n(auth, parser, vector_store, retrieval, llm, storage, security, research, provider, studio, evaluation)"]
  API --> Omega["OMEGA Studio Engine (backend/app/omega_studio.py)"]
  Core --> DB[("SQLite + FAISS + Embedding Cache")]
  Core --> Groq["Groq Cloud API (LLM + Whisper)"]
  Omega --> Groq
  Omega --> Core
```

---

## Frontend OMEGA V6.0 Modules (`frontend/src/`)

| Layer | Module | Responsibility |
| :--- | :--- | :--- |
| **Theme & Motion** | `styles/tokens.css`, `styles.css`, `MotionPreferences.jsx`, `AmbientBackground.jsx` | Lavender creative bento tokens (`#EDE7F9`), dark mode contrast parity, `auto/low/medium/high/ultra` adaptive tiers, reduced-motion shutdown. |
| **3D Orb & Telemetry** | `OrbStateController.jsx`, `ThreeIntelligenceOrb.jsx`, `AIOrb.jsx`, `AudioVisualizer.jsx`, `AnimatedCounter.jsx` | Global 10-state telemetry (`IDLE..ERROR`), custom GLSL Fresnel core shader, `InstancedMesh` satellites, live Web Audio mic frequency meter & honest state-driven TTS waveform, frame-0 safe counters. |
| **Voice Engine** | `utils/speechController.js`, `VoiceTutorView.jsx` | Web Speech recognition + Groq Whisper clip/push-to-talk capture, mandatory TTS cancellation (`onBeforeStart`) before mic capture, `AudioContext.close()` cleanup, persisted settings drawer, `POST /api/tutor/session-event`. |
| **Visual Registry** | `components/visuals/VisualExplanationRenderer.jsx` | Strict allowlist React SVG/Recharts diagram registry (`os_deadlock`, `tcp_handshake`, `db_normalization`, `data_structures`, `network_layers`, `flowchart`, `sequence`, `concept_map`, `timeline`, `comparison_table`, `math_graph`) + SVG export. Zero arbitrary HTML/code execution. |
| **Synchronized Classroom** | `components/studio/LessonPlayer.jsx` | Audio-visual stepped lesson playback synced to `useSpeechSynthesis` playback events with timer fallback, step chips, captions toggle, checkpoints, and practice tasks. |
| **Expanded Studio** | `ChatPanel.jsx`, `TutorNotesView.jsx`, `MindMapView.jsx`, `RecoveryView.jsx`, `FlashcardsView.jsx`, `AnalyticsView.jsx` | 10-mode Chat (`quick`..`interview`), Exam Coach, single-voice Audio Briefing, Whiteboard canvas + PNG export, Exam Countdown Planner, analytics-linked Mind Maps, voice-enabled Flashcards, transparent mastery formula. |

---

## Backend OMEGA V6.0 Additions (`backend/app/`)

- **Protected Baseline Modules (Untouched):** `auth.py`, `config.py`, `evaluation.py`, `llm.py`, `parser.py`, `provider.py`, `research.py`, `retrieval.py`, `security.py`, `storage.py`, `studio.py`, `vector_store.py`.
- **Additive Routes (`main.py` & `omega_studio.py`):**
  - `POST /api/lessons/generate` (`generate_structured_lesson`)
  - `POST /api/visual/generate` (`generate_visual_explanation` with `_sanitize_spec` allowlist validation)
  - `POST /api/exam-coach` (`generate_exam_coach` for `important_questions`, `five_mark`, `ten_mark`, `viva`, `evaluate_answer`)
  - `POST /api/podcast/generate` (`generate_podcast_script` for chaptered single-voice narration)
  - `POST /api/tutor/session-event` (records persisted session events into `study_events`)
  - `POST /api/chat` & `/api/chat/stream` extended optionally with `answer_mode` and `include_visual` (backward-compatible defaults)
  - `GET /api/analytics` extended cleanly via `compute_omega_analytics_metrics` (`completed_sessions_count`, `mastered_topics_count`, `strong_topics`, `study_streak_days`, `voice_tutor_sessions_count`, `mastery_formula`, `completion_forecast_estimate`).
