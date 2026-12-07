# Changelog — Workshop AI

## [8.0.0] — Spatial Learning Operating System (`design/workshop-ai-v8-spatial-os`)
- **Spatial Design System & Responsive Nav Shell:**
  - Updated `frontend/src/styles/tokens.css` with Light ("Daylight Studio" Pearl `#F8F9FC` / Sapphire `#5374F4`) & Dark ("Deep Space Studio" `#0B0D17` / `#6E8DFF`) ceramic, glass, paper, and metallic depth tokens, plus Damir Sokolovsky (`@heydamir`, Unslop CC BY 4.0) design methodology attribution.
  - Updated `FloatingNav.jsx` and `styles.css` responsive breakpoints (`1500px`, `1295px`) to prevent button wrapping/clipping on `1280x800` and `1366x768` viewports while preserving full 10-room navigation and document status telemetry.
- **Lazy Three.js / React Three Fiber 3D Scenes & Clean Fallbacks:**
  - Added lazy-loaded Three.js spatial scenes (`three`, `@react-three/fiber`, `@react-three/drei`) with `SpatialCanvasWrapper.jsx`, `ThreeHeroScene.jsx`, `ThreeLoginScene.jsx`, `ThreeIntelligenceOrb.jsx`, and `ThreeMindMapScene.jsx`, gated via `webglCapability.js`, `WebGLErrorBoundary`, DPR caps, `IntersectionObserver` pausing, and seamless SVG/CSS fallbacks when WebGL or motion is restricted.
  - Removed noisy corner gradient fog blobs from Login/Workspace views, removed duplicate PDF badges on Login, and added Dimensional Cover grid/list cards to Documents Library (`DocumentsView.jsx`).
- **Overview Metric Flicker Fix & Dashboard Balance:**
  - Fixed Overview tab-switch metric flicker at the state source via workspace-scoped monotonic `analyticsCache` + `analyticsReqIdRef` in `App.jsx` and guarded synchronous cache hydration in `OverviewDashboard.jsx`, plus `.dashboard-bento-grid` equal-height row alignment (`996px`/`996px`).
- **Custom Batched Generation Studio (`1–100` Flashcards, `1–50` Quizzes, Exam Mode):**
  - Added `backend/app/generation_studio.py` and backward-compatible schema extensions in `backend/app/models.py` supporting `1–100` flashcards (chunked 10/batch), `1–50` quizzes (chunked 8/batch), Practice vs server-held Exam Mode, optional countdown timer, `multi_select`, `fill_blank`, `code`, and `mixed` formats with deterministic + `[AI-assisted / rubric evaluation]` grading, cancellable jobs (`POST /api/generation/jobs`, `GET /api/generation/jobs/{job_id}`, `POST /api/generation/jobs/{job_id}/cancel`) preserving verified partial saves, and Chat `Concise | Balanced | Detailed` `response_length` control.
  - Added `frontend/src/components/studio/GenerationConfig.jsx` across Flashcards, Quiz Lab, Workshop Recovery, AI Tutor/Notes, and Mind Map (`2D Graph` / lazy `3D Orbit`).
- **Core RAG & Security Protection:**
  - Preserved all core RAG, FAISS/BM25/RRF retrieval, Groq integration, parsing, Argon2id workspace isolation, SQLite data, `render.yaml`, and `vercel.json` (`14/14` protected files `MATCH=True`).

## [7.0.0] — Spatial Intelligence, Premium 3D Login & Real Authentication (`design/workshop-ai-v7-spatial`)

### Added
- **Additive Student Authentication & Strict Workspace Isolation (`backend/app/auth.py`, `backend/app/main.py`, `backend/requirements.txt`):**
  - Implemented `argon2-cffi` (`$argon2id$`) salted password hashing, timing-equalized credential verification (`_DUMMY_PASSWORD_HASH`), opaque `secrets.token_urlsafe(32)` SHA-256-hashed sessions, `HttpOnly`/`SameSite` cookies + `X-CSRF-Token` validation, sliding-window login rate limiting (`429 auth_rate_limited`), and `/api/auth/{register,login,demo,logout,me,claim-workspace}` routes.
  - Enforced server-side `workspace_owners` isolation (`401`/`403` on unauthorized/spoofed `X-Workspace-Id`), isolated fresh accounts (`ws_u_*`), protected existing unassigned local workspaces (`ws_zldo5vp9`, `ws_rg434yr5`) against auto-assignment, and separated production lockdown (`AUTH_REQUIRED=true`, `AUTH_ALLOW_DEMO_LOGIN=false`) from optional local demo mode.
- **Spatial 3D Component System & Graphics Quality Engine (`frontend/src/components/spatial/`):**
  - Added [`MotionPreferences.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/MotionPreferences.jsx) (`essential | balanced | immersive` modes + OS `prefers-reduced-motion` sync), [`KnowledgeCube.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/KnowledgeCube.jsx) (6-face interactive CSS 3D cube: `PDF`, `AI`, `Q&A`, `Learn`, `Notes`, `Review`), [`SpatialCard.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/SpatialCard.jsx) (`requestAnimationFrame` CSS-variable pointer tilt without React re-renders), [`FloatingDocument.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/FloatingDocument.jsx), [`DepthSurface.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/DepthSurface.jsx), [`ProgressRing.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/ProgressRing.jsx), [`SpatialLab3DScene.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/SpatialLab3DScene.jsx) (interactive Concept Lab 3D projection + WebGL-unavailable SVG fallback), and [`LoginView.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/LoginView.jsx) (`"Your notes. Your scores. Only yours."` split-panel authentication UI with Show/Hide password toggle).

### Changed
- **Advanced Color Grading & 4-Level Depth Tokens (`frontend/src/styles/tokens.css`, `frontend/src/styles.css`):** Adopted Section 7 palette (`#161525` ink, `#F2F1F8` canvas, `#DCD7FA` lavender, `#97A9FA` periwinkle, `#DA8EF2` orchid, `#F3C65D` golden amber, `#FFD2BA` peach, `#BCE5D7` mint, `#5478F4` electric blue), independent dark mode, and depth shadows `depth-level-0`..`4`.
- **Two-Sided CSS 3D Flashcards (`FlashcardsView.jsx`, `styles.css`):** Replaced flat text swap with genuine 3D `perspective: 1200px` front/back opaque cards (`backface-visibility: hidden`), `420ms` Y-rotation, and non-animated `flat-flip` Essential/reduced-motion fallback.
- **Dashboard, Navigation, Quiz, Library & Concept Labs (`FloatingNav.jsx`, `OverviewDashboard.jsx`, `DocumentsView.jsx`, `QuizLabView.jsx`, `ConceptLabView.jsx`, `AnalyticsView.jsx`, `LandingView.jsx`, `App.jsx`, `api.js`):**
  - Kept desktop top navigation strictly on one crisp row (`1025px+`), added Graphics Quality & Student Sign-in/Sign-out controls, upgraded Overview with personalized greeting + weak-topic `Study next` card + `ProgressRing` + `SpatialCard` tiles, fixed `App.jsx` mount microtask `setActiveDoc` race, resolved `390px` mobile Login grid clipping and `320px` header edge tightness.

### Documentation & Tests
- Added [`backend/tests/test_phase7_auth_security.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/tests/test_phase7_auth_security.py) (`43 passed` total pytest) and [`frontend/src/__tests__/WorkshopAI_v70_Spatial.test.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/__tests__/WorkshopAI_v70_Spatial.test.jsx) (`10` files / `33 passed` total Vitest).
- Published [`SPATIAL_DESIGN_SYSTEM.md`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/SPATIAL_DESIGN_SYSTEM.md), [`LOGIN_SECURITY_REPORT.md`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/LOGIN_SECURITY_REPORT.md), [`THREE_D_EFFECTS_REPORT.md`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/THREE_D_EFFECTS_REPORT.md), [`VISUAL_AUDIT_V7.md`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/VISUAL_AUDIT_V7.md), [`CORE_PROTECTION_REPORT.md`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/CORE_PROTECTION_REPORT.md), and updated `PERFORMANCE_REPORT.md`, `TEST_REPORT.md`, `README.md`.

## [6.0.0] — Intelligent Learning Operating System (`feat/workshop-ai-v6.0`)

### Added
- **Pooled Provider Runtime & API Diagnostics Console (`backend/app/provider.py`, `backend/app/main.py`, `frontend/src/components/DiagnosticsView.jsx`):**
  - Centralized shared connection-pooled `httpx.Client` (`connect=10s`, `read=45s`), bounded concurrency (`groq_max_concurrency=6`), circuit-breaker state machine, safe rate-limit header extraction, and sanitized request trace logging.
  - Added `GET /api/models`, `GET /api/diagnostics` (reporting `Not Tested` before explicit verification and respecting optional `DIAGNOSTICS_TOKEN`), and `POST /api/diagnostics/probe` (`389.4 ms` live verification against `11` Groq account models including `openai/gpt-oss-20b` default and `openai/gpt-oss-120b` optional).
  - Fixed Starlette `StreamingResponse` cross-context `ContextVar` reset `ValueError` inside `_sse_generator` and preserved partial SSE drafts cleanly inside chat error cards.
- **54-Case Benchmark Suite, Dynamic Starters & Paginated Evidence Explorer (`backend/app/evaluation.py`, `parser.py`, `retrieval.py`, `security.py`, `SourcePanel.jsx`, `EvalLabView.jsx`):**
  - Expanded benchmark suite from `12` core cases to `54` labeled cases (`16` categories including code snippets, tables, multi-doc isolation, long manual, false-abstention guard, and expanded prompt-injection checks).
  - Added table header preservation (`_split_table_preserving_header`), code-block cohesion (`_is_code_block`), networking/ML query bridges, and `GET /api/documents/{doc_id}/suggestions` (`generate_document_starter_questions`).
  - Added `PASSAGES_PAGE_SIZE = 25` windowing + `Show more`/`Show all`, `source-location-filter` dropdown, `<mark className="ev-highlight">` highlights, and external card distinction in `SourcePanel.jsx` / `SourceCard.jsx`.
- **Groq Whisper Audio Transcription & 8-State AI Orb (`backend/app/llm.py`, `main.py`, `speechController.js`, `ChatPanel.jsx`, `styles.css`):**
  - Added opt-in `MediaRecorder` recording (`useWhisperRecorder`) -> `POST /api/audio/transcribe` (`whisper-large-v3-turbo`/`whisper-large-v3`, `25 MB` cap, MIME/extension allowlist, zero disk persistence), TTS system voice `<select>`, and `8` styled orbital states (`idle`, `recording`, `transcribing`, `retrieving`, `generating`, `verifying`, `speaking`, `error`).
- **`Ctrl+K` Command Palette, Concept Labs & Upgraded Mind Maps (`CommandPalette.jsx`, `ConceptLabView.jsx`, `MindMapView.jsx`, `AnalyticsView.jsx`):**
  - Added `Ctrl/Cmd+K` universal launcher, deterministic interactive **Concept Labs** (IPv4 CIDR subnetting, linear regression `df.dropna` visualizer, BFS/DFS stepper), node search & `evidence_kind` (`documented`/`inferred`) styling in Mind Maps, and rule-transparent `adaptive_actions` in Analytics.
- **SSRF-Hardened Public APIs & Note-First Glossary (`backend/app/research.py`, `storage.py`, `ResearchView.jsx`):**
  - Additive SQLite schema `v2` (`external_cache`) preserving existing workspaces (`ws_zldo5vp9`, `ws_rg434yr5`).
  - Integrated strictly HTTPS allowlisted adapters (`api.crossref.org`, `api.openalex.org`, `export.arxiv.org`, `openlibrary.org`, `api.dictionaryapi.dev`) rejecting private IPs/redirects/XXE payloads, plus note-first glossary lookups (`GET /api/research/search`, `GET /api/glossary/define`).

### Changed (Unslop 9-Pass Design Transformation)
- Applied the Unslop visual refinement methodology (attribution: **Damir Sokolovsky** / `@heydamir`, CC BY 4.0) across `tokens.css`, `styles.css`, `LandingView.jsx`, `OverviewDashboard.jsx`, `DocumentsView.jsx`, `ChatPanel.jsx`, and `EvalLabView.jsx`:
  - Removed all `<Sparkles>` icons, CSS `text-transform: uppercase` rules, `.orb-glow` gradient haze, `"Good morning, learner."` greeting, and `"100% PDF"` single-doc donut.
  - Added calm `"Learn from the workshops you missed."` Landing hero, `"Workspace: <filename>"` header with **Active Source Summary**, 2-column `.docs-split.has-inspector` Library inspector, `.mono-num` tabular figures, `@media (prefers-reduced-motion: reduce)`, and wrapped `EvalLabView` methodology copy.

### Documentation & Tests
- Added [UNSLOP_DESIGN_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/UNSLOP_DESIGN_REPORT.md), [DESIGN_SYSTEM_V6.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/DESIGN_SYSTEM_V6.md), [API_INTEGRATION_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/API_INTEGRATION_REPORT.md), [SECURITY_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/SECURITY_REPORT.md), [VOICE_ENGINE_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/VOICE_ENGINE_REPORT.md), [RELEASE_EVALUATION.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/RELEASE_EVALUATION.md), [THIRD_PARTY_NOTICES.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/THIRD_PARTY_NOTICES.md), updated [BASELINE_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/BASELINE_REPORT.md), [DEFECT_REGISTER.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/DEFECT_REGISTER.md), [RAG_ACCURACY_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/RAG_ACCURACY_REPORT.md), [PERFORMANCE_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/PERFORMANCE_REPORT.md), and [TEST_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/TEST_REPORT.md).
- Added backend Phase tests (`test_phase1_provider_reliability.py`, `test_phase2_rag_accuracy.py`, `test_phase4_whisper_voice.py`, `test_phase5_studio_upgrades.py`, `test_phase6_public_research.py` — `39 passed` total) and frontend Vitest suites (`WorkshopAI_v60_Phase1.test.jsx`–`WorkshopAI_v60_Phase6.test.jsx` — `9` files / `29 passed` total).

## [5.2.0] — Video-Driven Chat Layout, RAG Accuracy & Voice Repair (`fix/workshop-ai-v5.2`)

### Fixed & Improved
- **Bounded Chatbox Viewport & Independent Scroll Rails (`frontend/src/styles.css`, `ChatPanel.jsx`, `App.jsx`):**
  - Fixed `.creative-app-shell.shell-chat-focus` (`100dvh - 40px` desktop, `100dvh` mobile), `.workspace-grid`, `.chat-knowledge-layout`, `.chat-panel`, `.messages-scroll`, and `.source-panel-body` (`minmax(0, 1fr)`, `min-height: 0`, `overscroll-behavior: contain`) so long passage lists scroll independently and never push the chat composer off-screen.
  - Added auto-expanding multiline textarea (`max-height: 140px`), IME composition guard, active context scope bar, typed-draft preservation on failed asks, smart bottom-aware auto-scroll, and a right-aligned floating `"Jump to latest"` button.
  - Fixed React `<StrictMode>` `mountedRef` reset inside `App.jsx` `useEffect` setup so asynchronous `/api/chat` responses never drop cleanly in development builds.
- **Evidence Source Panel Organization (`frontend/src/components/SourcePanel.jsx`, `App.jsx`):**
  - Added **Answer Sources** vs **All Passages** segmented tabs scoping automatically to the active document's latest answer citations, reading `supporting_text || quote`, and truncating long previews cleanly with `"Expand"` / `"Show less"` toggles.
- **Hybrid Retrieval, Reranking & PDF Parsing (`backend/app/retrieval.py`, `vector_store.py`, `parser.py`, `main.py`):**
  - Fixed self-contained follow-up contamination in `build_retrieval_queries` and `ActiveNoteStore.search`; removed false single-digit `\b\d+\b` identifier boosts from `.pdf`/`.txt` filenames (fixing `WEEk-8(Linear-D4).pdf` `P6` dropping out of `top_k=6`); added array/account noise penalties plus morphological stemming and technical concept bridging (`rows <-> shape/dropna`, `visualize <-> plt/scatter`).
  - Extended `parser.py` for `Exercise`/`Lab`/`Week`/`Task` sections and `Step N` subtitles, private-use glyph removal, multi-line chunk header detection, and indentation-preserving `.rstrip()` PDF line splitting.
  - Added adaptive small-doc summary coverage (`<= 12` substantive passages prioritized across pages) and a bounded single-retry ungrounded evidence rescue (`_maybe_retry_ungrounded`) preserving strict off-topic abstention.
- **Answer Formatting, Code Blocks & Natural Follow-Ups (`backend/app/llm.py`, `MarkdownRenderer.jsx`, `styles.css`):**
  - Preserved whitespace indentation inside fenced code blocks when normalizing answer text; styled `.md-code-block`, `.md-code-head`, `.md-heading`, `.md-math-block`; preserved ordered list `<ol start>` continuity across sub-bullets and inline `*italic*` / safe `[link](https://...)` Markdown rendering.
  - Rewrote imperative `"Ask about..."` suggestions via `_clean_suggested_followups` and upgraded system prompt formatting and code-reading instructions.
- **Centralized Speech-to-Text, TTS Listen Controls & AI Orb States (`frontend/src/utils/speechController.js`, `ChatPanel.jsx`, `OverviewDashboard.jsx`, `AIOrb.jsx`):**
  - Added `useSpeechRecognition` (permission/no-speech/audio-capture/network error mapping, single-session lock, `interimResults` preview, non-duplicating `resultIndex` capture, TTS cancellation prior to mic start, optional opt-in `Auto-send voice` defaulting Off, full unmount cleanup).
  - Added `useSpeechSynthesis` (citation/Markdown/code cleanup, `Read code` toggle, `<= 220`-char sentence chunking, Play/Pause/Resume/Replay/Stop + speed selector, `voiceschanged` language matching with missing-voice warning) and wired `idle`, `listening`, `processing`, `streaming`, `speaking`, `error`, and `disabled` states to `AIOrb` and `[data-testid="voice-orb-status"]`.

### Documentation & Tests
- Added [backend/tests/test_workshop_ai_v52.py](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/tests/test_workshop_ai_v52.py), [frontend/src/__tests__/WorkshopAI_v52.test.jsx](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/__tests__/WorkshopAI_v52.test.jsx), extended [frontend/e2e/browser_workflow.mjs](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/e2e/browser_workflow.mjs), and published [CHAT_LAYOUT_FIX_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/CHAT_LAYOUT_FIX_REPORT.md), [RAG_ACCURACY_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/RAG_ACCURACY_REPORT.md), [VOICE_INTEGRATION_REPORT.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/VOICE_INTEGRATION_REPORT.md), and [VIDEO_DEFECT_REGISTER.md](file:///c:/Users/pedda/OneDrive/Desktop/Ani/VIDEO_DEFECT_REGISTER.md).

## [5.1.0] — Strict Live Debugging, Chatbot Repair & Accessibility Hardening (`hotfix/workshop-ai-v5.1`)

### Fixed
- **Groq Rate-Limit Fail-Fast, `gpt-oss` Reasoning & Stream Error Handling (`backend/app/llm.py`):**
  - Eliminated ~19-second retry freezes when Groq returns HTTP `429` with `x-should-retry: false` or multi-minute `retry-after`, now failing fast with HTTP `429`, parsed cooldown notice (org IDs stripped), and top-bar model switcher guidance.
  - Set `reasoning_effort="low"` automatically for `openai/gpt-oss-*` models (cutting hidden reasoning tokens `-55.7%` and latency `-30.2%`) and added `max_completion_tokens=1100` with clean HTTP `400` optional-parameter stripping.
  - Updated `_consume_sse_stream` to read error payloads (`404`/`400`/`429`) instead of emitting generic status text, and raised explicit `GroqServiceError(502, "groq_invalid_response")` when streamed output contains empty `content`.
- **Unicode Citation Brackets & Escaped Newlines (`backend/app/llm.py`):**
  - Expanded `_CITATION_TOKEN_RE` to normalize both ASCII (`[P2]`) and fullwidth Unicode (`【P2】`) inline citation brackets into clickable `[N]` pills, and unescaped literal double-escaped markdown newlines (`\n\n`) outside code contexts.
- **SSE Client EOF/CRLF Parsing & Streaming UX (`frontend/src/api.js`, `ChatPanel.jsx`):**
  - Added shared `dispatchSseFrame`, `\r?\n\r?\n` CRLF frame parsing, and trailing buffer flush at stream EOF so final `verified` frames are never dropped.
  - Replaced token-level smooth scroll thrashing with `behavior: 'auto'` during streaming and added readable progressive `formatStreamingPreview`.
- **Overview Quick Ask Race Condition & Request Cancellation Safety (`App.jsx`, `OverviewDashboard.jsx`, `ChatPanel.jsx`):**
  - Added synchronous `isAskingRef`, monotonically increasing `activeRequestIdRef`, and `abortReasonRef` (`'stop'` vs `'reset'`); removed the fragile `setTimeout(..., 30)` Quick Ask race; cleared stale chat threads cleanly when all documents are deleted; guarded starter, followup, and Quick Ask controls on `!activeDoc || isAsking || isUploading`.
- **Accessible Top-Bar Labels, Model Propagation, Flashcard Spacebar & `axe-core` Hierarchy (`FloatingNav.jsx`, Studio views, `styles.css`):**
  - Added `aria-label` attributes on `Paste Notes`, Upload/Replace, and brand buttons (fixing `1366×768` and `390×844` empty accessible names) and `<datalist>` model suggestions on `#model-id-input`.
  - Propagated `modelId` to all Learning Studio modules (`RecoveryView`, `QuizLabView`, `FlashcardsView`, `MindMapView`, `TutorNotesView`), added global `Space` card flip shortcut (`FlashcardsView`), wrapped non-chat views in `<motion.main>`, removed duplicate `banner` landmark in `OverviewDashboard`, and normalized `h1 -> h2 -> h3` semantic headings cleanly to `0` `axe-core` violations.

### Added
- **v5.1 Regression Tests & Audit Reports:** Added `4` backend tests in `backend/tests/test_llm_citations.py` (`23/23` total passing), `1` multi-scenario v5.1 regression test in `frontend/src/__tests__/WorkshopAI.test.jsx` (`8/8` total passing), expanded `frontend/e2e/browser_workflow.mjs`, and published `CHATBOT_ROOT_CAUSE_REPORT.md`, `DEFECT_REGISTER_V5_1.md`, `LIVE_INTEGRATION_REPORT.md`, and `REGRESSION_TEST_REPORT.md`.

## [5.0.0] — Creative Bento Intelligence Redesign (`design/workshop-ai-v5-creative-bento`)

### Added
- **Creative Bento Design System & Brand Identity (`frontend/src/styles/tokens.css`, `WorkshopLogo.jsx`, `Illustrations.jsx`):**
  - Introduced periwinkle `#D8E2FA` outer application canvas, rounded white main shell (`--radius-shell: 34px`), ink black `#080808` CTAs, and creative feature accents (`#97B5FA`, `#EFBE50`, `#E995F5`, `#F78D2D`, `#C7EBD7`, `#E8DDFB`) with strict dark ink `#111111` contrast guarantees and dedicated `[data-theme='dark']` semantic tokens.
  - Added geometric SVG `workshop.` brand mark + favicon and `8` original lightweight SVG illustrations (`Illustrations.jsx`).
- **Floating Top Navigation & Contextual Studio Switcher (`FloatingNav.jsx`, `StudioSubNav.jsx`):**
  - Replaced legacy fixed sidebar (`HeaderBar.jsx`, `SidebarNav.jsx`) with floating soft-gray top nav pills (`Overview`, `Documents`, `AI Chat`, keyboard-operable `Learning Studio` menu, `Insights` menu), live status pill, model selector, theme toggle, and conditionally mounted responsive mobile drawer.
- **Signature Luminous AI Orb (`AIOrb.jsx`):**
  - Pure SVG + CSS state-driven organic orbital sphere (`idle`, `listening`, `processing`, `responding`, `error`, `disabled`) that pauses offscreen (`IntersectionObserver`), on hidden tabs (`visibilitychange`), and under `prefers-reduced-motion`.
- **v5.0 Documentation Deliverables:** `UI_REDESIGN_REPORT_V5.md`, `DESIGN_SYSTEM_V5.md`, `VISUAL_AUDIT_REPORT.md`, plus updated `TYPOGRAPHY_GUIDE.md`, `ACCESSIBILITY_REPORT.md`, `TEST_REPORT.md`, `PERFORMANCE_REPORT.md`, and `README.md`.

### Changed
- **Typography (`frontend/src/main.jsx`, `TYPOGRAPHY_GUIDE.md`):** Switched to self-hosted `@fontsource/outfit` (`600`/`700` Latin display) and `@fontsource/plus-jakarta-sans` (`400`/`500`/`600`/`700` Latin body) alongside `JetBrains Mono` (`400`) and Telugu/Devanagari OS fallbacks (`50,308 B` initial `.woff2` transfer).
- **Dashboard Bento Grid (`OverviewDashboard.jsx`):** Built 3-column asymmetric desktop Bento grid featuring local-time greeting, 2×2 colorful real-data statistics (`#F3F3F3`, `#EFBE50`, `#97B5FA`, `#E995F5`), lightweight SVG Activity Donut (rendered strictly from real totals), `#080808` Milestone card, 2×2 Learning Tools cards, Signature AI Assistant + Orb panel, and real Recovery Roadmap (reordered by priority on mobile `<768px`).
- **Editorial Landing, 3-Region Chat & Studio Modules:** Updated `LandingView.jsx`, 3-column `ChatPanel.jsx` + `SourcePanel.jsx` + `SourceCard.jsx`, `DocumentsView.jsx`, milestone timeline `RecoveryView.jsx`, score-ring `QuizLabView.jsx`, `FlashcardsView.jsx`, palette-coded `MindMapView.jsx` with collapsible `<details>` concept outline, `TutorNotesView.jsx`, `AnalyticsView.jsx` (with Recharts flashcard ratio donut), `EvalLabView.jsx`, and focus-trapping `PasteNotesModal.jsx`.
- **Expanded Automated Coverage:** Added v5.0 unit regression checks in `WorkshopAI.test.jsx` (`7/7` passing) and expanded `frontend/e2e/browser_workflow.mjs` to validate `1366×768` laptop overflow, `Outfit` / `Plus Jakarta Sans` font application, Bento Overview, and AI Orb.

### Fixed
- Resolved top bar status pill crushing/wrapping at `1440px`, `1366px`, and `320px`, scoped Landing showcase accent classes so `StudioSubNav` inactive pills stay neutral white, wrapped mobile `320px` citation chips cleanly, fixed empty `()` difficulty label on newly submitted quizzes, and rendered `RecoveryView` & `TutorNotesView` sub-blocks through `<MarkdownRenderer />`.

### Preserved
- Verified `17/17` protected backend & deployment file SHA-256 hashes (`backend/app/*.py`, `vercel.json`, `render.yaml`, `requirements.txt`), OpenAPI contract equality, and SQLite `sqlite_master` schema equality (`19/19` backend tests passing).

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
