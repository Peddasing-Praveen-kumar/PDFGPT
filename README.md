# Workshop AI — Intelligent Learning & Knowledge Recovery System

> **"Miss a workshop, not the knowledge."**

Workshop AI transforms uploaded workshop handouts (text-based PDF or TXT, or pasted notes) into a verified AI learning workspace powered by Hybrid RAG (FAISS + BM25 Reciprocal Rank Fusion), clickable verbatim source citations, Missed Workshop Recovery plans, Smart Quizzes, Spaced-Repetition Flashcards, Interactive Mind Maps, Learning Analytics, and a live RAG Evaluation Lab.

---

## Core Tech Stack

- **Frontend:** React.js 19 + Vite (`frontend/`), deployed on **Vercel** (`vercel.json`)
- **UI Visualizations:** `@xyflow/react` (Mind Maps), `recharts` (Analytics & RAG Eval Lab), `framer-motion` (transitions), `lucide-react`
- **Backend:** Python 3.14 + FastAPI + Uvicorn (`backend/`), deployed on **Render** (`render.yaml`)
- **Embeddings:** Hugging Face `sentence-transformers/all-MiniLM-L6-v2`
- **Vector Search + Hybrid Retrieval:** FAISS (`faiss-cpu`) + Pure-Python BM25Okapi + Reciprocal Rank Fusion (`rrf_k=60`) + Zero-RAM Lexical Reranker
- **Answer Generation:** Groq API (configurable model ID, default `openai/gpt-oss-20b`)
- **Local Persistence:** SQLite (`sqlite3`, raw `float32` embedding cache keyed by SHA-256 content hash + model ID, no `pickle`)

---

## Security & Environment Setup

1. Copy `.env.example` to `.env` in the repository root (or `backend/.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Set `GROQ_API_KEY` **only on the backend** inside `.env` (never expose it to React or commit `.env` to Git):
   ```env
   GROQ_API_KEY=your_groq_api_key_here
   GROQ_MODEL=openai/gpt-oss-20b
   ```
   *(If a key was ever pasted into logs or chat history, rotate it in the Groq Console before public deployment.)*

---

## Local Development (Windows PowerShell)

### Terminal 1 — Start Python Backend (`http://127.0.0.1:8000`)

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Terminal 2 — Start React Frontend (`http://127.0.0.1:5173`)

```powershell
cd frontend
npm run dev
```

Open `http://127.0.0.1:5173` in your browser. Vite automatically proxies `/api/*` to `http://127.0.0.1:8000`.

---

## Automated Tests & Production Build

**Backend (`53` pytest tests across `backend/tests/` including `test_omega_v6.py`, covering parser cohesion, FAISS, BM25 hybrid retrieval, SSRF & injection security, Argon2id auth & student workspace isolation, SQLite persistence, pooled provider diagnostics, Groq Whisper validation, custom `1–100` flashcard / `1–50` quiz generation & Exam mode grading, synchronized OMEGA visual lessons/exam coach/briefings, and real `all-MiniLM-L6-v2` RAG benchmarks):**
```powershell
cd backend
$env:OMP_NUM_THREADS='1'
$env:KMP_DUPLICATE_LIB_OK='TRUE'
.\.venv\Scripts\python.exe -s -m pytest -p no:faulthandler -q
```

**Frontend (`42` Vitest UI/3D/auth/voice/visual/studio tests across `12` test files & Vite production build):**
```powershell
cd frontend
npm test -- --run
npm run build
```

---

## Audit, Changelog, Testing & Performance Documentation

- [Audit Report](AUDIT_REPORT.md) — 10-pass review findings, fixes, security posture, and residual limitations
- [Changelog](CHANGELOG.md) — v3.1 stabilization and UI/UX fixes summary
- [Test Report](TEST_REPORT.md) — automated pytest, Vitest, Vite build, and live Groq E2E verification
- [Performance Report](PERFORMANCE_REPORT.md) — measured indexing cache speedups, RAG benchmark metrics, and bundle sizes

---

## Sample Demo Handouts & Competition Workflow

Sample handouts live in `samples/`:
- `samples/workshop_handout_v1.txt` (Version 1: `"Submit results.csv after Lab 2."`)
- `samples/workshop_handout_v2.txt` (Version 2: `"Submit summary.pdf after Lab 2."`)
- `samples/workshop_handout_v1.pdf` (2-page text-based PDF)

1. Upload `workshop_handout_v1.txt` -> ask `"Which file do I hand in after the second exercise?"` -> verifies `results.csv` with clickable verbatim citation (`Section 2 · Paragraph 3`).
2. Replace with `workshop_handout_v2.txt` -> repeat identical question -> changes to `summary.pdf` citing Version 2.
3. Ask follow-up `"When is it due?"` -> resolves `"it"` from conversation context and abstains plainly (`"The uploaded notes do not specify a deadline..."`).
4. Open **Documents** to select both `v1` and `v2` and ask a multi-document comparison question (detects `conflicting` evidence across handouts).
5. Launch **Recovery** (`15-minute crash course`) for a grounded catch-up plan, test knowledge in **Quiz Lab**, review **Flashcards**, inspect **Mind Maps**, and open **RAG Eval Lab** to execute live Recall@K & MRR benchmarks.

---

## Deployment Notes & Limitations (Vercel + Render)

- **Vercel (Frontend):** Configured via `vercel.json` / `frontend/vercel.json`. Set `VITE_API_BASE_URL` to your Render backend URL. Never add `GROQ_API_KEY` to Vercel.
- **Render (Backend):** Configured via `render.yaml` (`LIGHTWEIGHT_MODE=true`, `ENABLE_CROSS_ENCODER=false`). Update `ALLOWED_ORIGINS` to include your deployed Vercel frontend URL.
  - **Memory caveat:** Measured local process RSS with PyTorch + `sentence-transformers/all-MiniLM-L6-v2` + `faiss-cpu` is ~611.8 MB on Windows. Render's 512 MB Free tier may hit memory limits under PyTorch; a Render Starter instance (1 GB+ RAM) or CPU-trimmed runtime is recommended for production hosting.
  - **Storage caveat:** Local `/tmp/workshop_ai.db` on Render is ephemeral across redeploys or restarts unless paired with a Render Persistent Disk (`SQLITE_DB_PATH=/var/data/workshop_ai.db`).
  - **Auth architecture (`backend/app/auth.py`):** Supports optional local quick-access (`AUTH_REQUIRED=false`, default for local demos) or strict production isolation (`AUTH_REQUIRED=true`, `AUTH_ALLOW_DEMO_LOGIN=false`, `AUTH_COOKIE_SECURE=true`) with Argon2id hashing, HttpOnly session cookies, and CSRF token headers. For Vercel-to-Render cross-site browser cookies, configure a same-origin Vercel `/api/*` rewrite to your Render backend URL.

---

## Rollback Instructions

A clean Git baseline checkpoint of v1.0 was created before Workshop AI 3.0 changes (`7241529`). To inspect or roll back to v1.0:
```powershell
git log --oneline
git checkout 7241529
```


---

## Workshop AI 3.2 — UI/UX, Typography, Accessibility & E2E Updates (`polish/v3.2`)

- **Real Chrome Browser E2E Verification (`frontend/e2e/browser_workflow.mjs`):**
  ```powershell
  cd frontend
  npm run test:browser
  ```
  Requires Playwright + Chrome installed (`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` when using system Chrome) and active backend (`127.0.0.1:8000`) + frontend (`127.0.0.1:5173`).
- **v3.2 Documentation Deliverables:**
  - [UI_AUDIT_REPORT.md](UI_AUDIT_REPORT.md) — BEFORE vs AFTER visual defect register, Chrome screenshot index, and scored UI rubric (`95.0 / 100`)
  - [TYPOGRAPHY_GUIDE.md](TYPOGRAPHY_GUIDE.md) — Self-hosted `@fontsource` Latin WOFF2 setup, fallback stack, measured Chrome type scale, and `tokens.css` architecture
  - [ACCESSIBILITY_REPORT.md](ACCESSIBILITY_REPORT.md) — `14/14` clean `@axe-core/playwright` WCAG 2.2 AA scans, contrast fixes, keyboard shortcuts, focus restoration, and reflow verification
  - [TEST_REPORT.md](TEST_REPORT.md) — Updated backend (`19/19`), Vitest (`6/6`), and real Chrome E2E results
  - [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) — Vite production gzip bundles (`142.09 kB` JS, `8.48 kB` CSS) and local Chrome lab metrics
  - [CHANGELOG.md](CHANGELOG.md) — `v3.2.0` release notes
- **Git Branch & Safe Rollback Points:**
  - Active v3.2 release branch: `polish/v3.2`
  - Roll back to v3.1 stabilized baseline: `git checkout stabilization/v3.1` (`ce72327`)
  - Roll back to v1.0 baseline: `git checkout 7241529`


---

## Workshop AI 5.0 — Creative Bento Intelligence (`design/workshop-ai-v5-creative-bento`)

- **Brand & Visual Identity:** `workshop.` (*"Miss a workshop, not the knowledge."* · *"Knowledge without limits."*) featuring a soft periwinkle `#D8E2FA` outer canvas, floating pill top navigation (`FloatingNav.jsx`), 3-column Creative Bento dashboard (`OverviewDashboard.jsx`), luminous state-driven SVG/CSS `AIOrb.jsx`, `Outfit` + `Plus Jakarta Sans` self-hosted typography, and original geometric SVG illustrations (`Illustrations.jsx`).
- **v5.0 Verification & Architecture Reports:**
  - [UI Redesign Report V5](UI_REDESIGN_REPORT_V5.md) — Executive summary, modified file list, and protected backend/OpenAPI/SQLite parity proof
  - [Design System V5](DESIGN_SYSTEM_V5.md) — Color palette, spacing/radii, SVG logo & illustration specs, and AI Orb state rules
  - [Visual Audit Report](VISUAL_AUDIT_REPORT.md) — Real Chrome `V5-01`–`V5-05` defect register, before/after screenshot inventory, and scored **96.0 / 100** rubric
  - [Typography Guide](TYPOGRAPHY_GUIDE.md) — `Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`, Chrome computed sizes, and `50,308 B` initial `.woff2` budget
  - [Accessibility Report](ACCESSIBILITY_REPORT.md) — `15/15` clean `axe-core` WCAG 2.2 AA scans, `30/30` viewport reflow sweep, modal focus trapping, and mobile drawer checks
  - [Test Report](TEST_REPORT.md) — `19/19` backend pytest, `7/7` Vitest, and real Chrome E2E core RAG verification
  - [Performance Report](PERFORMANCE_REPORT.md) — `145.11 kB` main JS gzip, `11.67 kB` CSS gzip, `4` initial `.woff2` (`50.3 kB`), and `vite preview` lab metrics (`956 ms` LCP, `0.0062` CLS)
- **Safe Git Rollback Points:**
  - v5.0 Creative Bento branch: `design/workshop-ai-v5-creative-bento`
  - v3.2 stabilized UI branch: `git checkout polish/v3.2` (`35a4eac`)
  - v3.1 backend+frontend branch: `git checkout stabilization/v3.1` (`ce72327`)
  - v1.0 baseline: `git checkout 7241529`


---

## Workshop AI 6.0 — Intelligent Learning Operating System (`feat/workshop-ai-v6.0`)

- **Unslop Editorial Design & Keyboard Workflow:** Nine-pass visual cleanup informed by **Damir Sokolovsky's Unslop methodology** (`CC BY 4.0`, attribution in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)), `Ctrl+K` Universal Command Palette (`CommandPalette.jsx`), Master-Detail Document Library (`DocumentsView.jsx`), `25`-item paginated Evidence Explorer (`SourcePanel.jsx`), and verified zero-overflow responsiveness across `320×720`–`1920×1080`.
- **Groq Provider Telemetry & Voice Pipeline:** Shared `ProviderRuntime` concurrency/circuit-breaker protection (`backend/app/provider.py`), **API Diagnostics Console** (`DiagnosticsView.jsx`, `Not Tested` until explicit probe), opt-in `MediaRecorder` -> Groq Whisper (`whisper-large-v3-turbo`, 25 MB limit, zero disk writes), system TTS voice selector, and an 8-state `AIOrb`.
- **Extended RAG Benchmark & Concept Labs:** Expanded `evaluation.py` from `12` core cases to `54` labeled multi-domain cases (`0.979` Recall@1, `0.989` MRR, `1.0` injection detection on Hybrid+Rerank), dynamic document starter prompts, deterministic **Concept Labs** (IPv4 CIDR `/26` calculator, `df.dropna` OLS scatter lab, BFS/DFS stepper), node-searchable `MindMapView` with inferred markers, and **Research & Note-First Glossary Explorer** (`backend/app/research.py`, SSRF-allowlisted Crossref, OpenAlex, arXiv, Open Library, DictionaryAPI).
- **v6.0 Documentation Suite:**
  - [Unslop Design Report](UNSLOP_DESIGN_REPORT.md) & [Design System V6](DESIGN_SYSTEM_V6.md)
  - [API Integration Report](API_INTEGRATION_REPORT.md)
  - [RAG Accuracy Report](RAG_ACCURACY_REPORT.md)
  - [Voice Engine Report](VOICE_ENGINE_REPORT.md)
  - [Security Report](SECURITY_REPORT.md)
  - [Performance Report](PERFORMANCE_REPORT.md)
  - [Test Report](TEST_REPORT.md)
  - [Release Evaluation](RELEASE_EVALUATION.md)
  - [Defect Register](DEFECT_REGISTER.md)
  - [Third-Party Notices](THIRD_PARTY_NOTICES.md)

---

## Workshop AI 7.0 — Spatial Intelligence & Secure Auth (`design/workshop-ai-v7-spatial`)

- **Immersive 3D Creative Bento & Unslop Discipline:** Combines Section 7 spatial color grading (`#161525` ink, `#F2F1F8` canvas, `#DCD7FA` soft lavender, `#97A9FA`, `#DA8EF2`, `#F3C65D`, `#FFD2BA`, `#BCE5D7`, `#5478F4`) with **Damir Sokolovsky's Unslop** clarity (`CC BY 4.0`). Includes interactive 6-face CSS 3D `KnowledgeCube`, `FloatingDocumentStack`, two-sided opaque 3D `FlashcardsView`, fine-pointer `SpatialCard` tilt (`requestAnimationFrame` CSS variables), `ProgressRing`, `LearningMilestone` depth path, and lazy Concept Lab 3D projections (`SpatialLab3DScene` with WebGL-unavailable SVG fallback).
- **Additive Argon2id Student Authentication (`backend/app/auth.py`):** Split-panel `LoginView` (`"Your notes. Your scores. Only yours."`), `argon2-cffi` salted `$argon2id$` hashes, HttpOnly/SameSite session cookies + `X-CSRF-Token`, sliding-window login rate limits (`429`), strict cross-student isolation (`401`/`403`), and explicit local workspace migration (`/api/auth/claim-workspace`) keeping core RAG/LLM modules untouched (`16/18` core/config SHA-256 hashes verified unchanged).
- **Graphics Quality Modes:** `Essential` (static/flat), `Balanced` (CSS 3D default), and `Immersive`, strictly honoring OS `prefers-reduced-motion: reduce`.
- **v7.0 Deliverables:**
  - [Spatial Design System](SPATIAL_DESIGN_SYSTEM.md)
  - [Login Security Report](LOGIN_SECURITY_REPORT.md)
  - [3D Effects Report](THREE_D_EFFECTS_REPORT.md)
  - [Visual Audit V7](VISUAL_AUDIT_V7.md)
  - [Core Protection Report](CORE_PROTECTION_REPORT.md)
  - [Performance Report](PERFORMANCE_REPORT.md) & [Test Report](TEST_REPORT.md)

---

## Workshop AI 8.0 — Spatial Learning Operating System (`design/workshop-ai-v8-spatial-os`)

- **3-Layer Spatial Identity & Clean Responsive Nav:** Introduces Daylight Studio (`#F8F9FC` Pearl / `#5374F4` Sapphire) and Deep Space Studio (`#0B0D17` / `#6E8DFF`) ceramic/glass/paper surfaces, informed by **Damir Sokolovsky's Unslop methodology** (`CC BY 4.0`, [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)), paired with clean `FloatingNav.jsx` responsive wrapping across `1280×800`, `1366×768`, and `1920×1080`.
- **Lazy Three.js / React Three Fiber 3D Scenes (`three`, `@react-three/fiber`, `@react-three/drei`):** Interactive 3D Hero Constellation (`ThreeHeroScene`), Login Polyhedron (`ThreeLoginScene`), Studio Intelligence Orb (`ThreeIntelligenceOrb`), and 3D Mind Map Orbit (`ThreeMindMapScene`) gated behind `webglCapability.js`, `WebGLErrorBoundary`, DPR caps, and `IntersectionObserver` pausing (main bundle `513.39 kB` raw / `160.71 kB` gzip; R3F async chunk `847.75 kB`), with automatic CSS/SVG fallback when WebGL is unavailable.
- **Navigation Metric Flicker Fix & Dashboard Balance:** Eliminated Overview tab-switch metric reset/flicker via workspace-scoped monotonic `analyticsCache` + `analyticsReqIdRef` in `App.jsx`, removed noisy corner gradient haze and duplicate login badges, balanced equal-row dashboard height (`996px`/`996px`), and added Dimensional Cover grid/list views in `DocumentsView`.
- **Custom Student Generation Studio (`1–100` Flashcards & `1–50` Quizzes):** Added `GenerationConfig.jsx` and `backend/app/generation_studio.py` supporting multi-batch generation, cancellable live progress jobs with partial saves, Practice vs server-locked Exam Mode, optional timer, `multi_select`, `fill_blank`, and `code` formats with deterministic + `[AI-assisted / rubric evaluation]` grading, `5–180` min Recovery plans, and `Concise | Balanced | Detailed` Chat depth.
- **v8.0 Verification & Architecture Reports:**
  - [Visual & Video Defect Audit](V8_VISUAL_AND_VIDEO_DEFECT_AUDIT.md)
  - [Spatial Design System](V8_SPATIAL_DESIGN_SYSTEM.md)
  - [3D Architecture Report](V8_THREE_D_ARCHITECTURE_REPORT.md)
  - [Generation Studio Report](V8_GENERATION_STUDIO_REPORT.md)
  - [Custom Count Test Report](V8_CUSTOM_COUNT_TEST_REPORT.md)
  - [Navigation Metric Flicker Report](V8_NAVIGATION_METRIC_FLICKER_REPORT.md)
  - [Performance & Bundle Report](V8_PERFORMANCE_AND_BUNDLE_REPORT.md)
  - [Accessibility Report](V8_ACCESSIBILITY_REPORT.md)
  - [Security & Core Protection Report](V8_SECURITY_AND_CORE_PROTECTION_REPORT.md)
  - [Browser Verification Report](V8_BROWSER_VERIFICATION_REPORT.md)
  - [Comprehensive Test Report](V8_COMPREHENSIVE_TEST_REPORT.md)
  - [Executive Release Evaluation](V8_EXECUTIVE_RELEASE_EVALUATION.md)
- **Safe Git Rollback Points:**
  - Active **OMEGA V6.0** branch: `feat/workshop-ai-omega-v6`
  - Prior v8.0 Spatial Learning OS checkpoint: `git checkout 65dca51`
  - Prior v7.0 Spatial Intelligence branch: `git checkout design/workshop-ai-v7-spatial` (`94d2887`)
  - Prior v6.0 Intelligent Learning OS: `git checkout feat/workshop-ai-v6.0` (`7b79c56`)
  - Prior v5.2 / v3.2 / v3.1 / v1.0 checkpoints: `e448466`, `35a4eac`, `ce72327`, `7241529`

---

## WorkshopNotes AI OMEGA V6.0 (`feat/workshop-ai-omega-v6`)

- **3D GLSL Intelligence Orb & 10-State Engine:** Custom Fresnel + wave displacement vertex/fragment shader (`ThreeIntelligenceOrb.jsx`), additive `BackSide` halo, 3 counter-rotating rings, `InstancedMesh` particles scaled dynamically via `MotionPreferences` (`auto`, `low`, `medium`, `high`, `ultra`), paired with `OrbStateProvider` (`OrbStateController.jsx`) across `IDLE`, `LISTENING`, `TRANSCRIBING`, `UNDERSTANDING`, `RETRIEVING`, `GENERATING`, `SPEAKING`, `PAUSED`, `COMPLETED`, and `ERROR`.
- **Live Voice Tutor Room & Genuine Acoustic Pipeline (`VoiceTutorView.jsx`, `speechController.js`, `AudioVisualizer.jsx`):** Full-screen voice tutor room featuring half-duplex interrupt-to-speak guards (`tts.stop()` before mic capture), Groq Whisper clip + Hold Push-to-Talk capture, Web Audio `AnalyserNode` microphone level & frequency bar visualizer (`AudioContext.close()` strict teardown), persisted speech rate/pitch/volume/voice/mic settings (`useVoiceSettings`), live subtitles, and session logging (`POST /api/tutor/session-event`).
- **Synchronized Audio-Visual Lesson Studio & Visual Registry (`VisualExplanationRenderer.jsx`, `LessonPlayer.jsx`):** Strict allowlist interactive SVG/Recharts diagram suite (`os_deadlock` with interactive `Release R1`/`R2` cycle breaker, `tcp_handshake` packet animator, `db_normalization` `UNF->1NF->2NF->3NF`, `data_structures` Stack/Queue/BST/Sort/Hash stepper, `network_layers` OSI encapsulation, `flowchart`, `sequence`, `concept_map`, `timeline`, `comparison_table`, `math_graph`) driven by Groq + verified grounded fallbacks (`backend/app/omega_studio.py`).
- **Expanded Study Tools:** `10`-mode Chat answer styles + inline **Visualize** + conversation Markdown export + message edit/resubmit (`ChatPanel.jsx`), Exam Coach & Rubric Evaluator (`POST /api/exam-coach`), transparent single-voice Audio Study Briefing (`POST /api/podcast/generate`), Interactive HTML5 Canvas Whiteboard (`TutorNotesView.jsx`), Exam Countdown Planner (`RecoveryView.jsx`), analytics-colored Mind Maps (`MindMapView.jsx`), and voice-enabled Flashcards (`FlashcardsView.jsx`).
- **Core UI Discipline:** Refined pastel lavender creative bento identity (`#EDE7F9`, `#FFFFFF`, `#111019`) applying **Damir Sokolovsky's Unslop** principles (`@heydamir`, `CC BY 4.0`, [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
- **OMEGA Documentation:**
  - [Architecture](ARCHITECTURE.md) · [Setup Guide](SETUP.md) · [Deployment Guide](DEPLOYMENT.md)
  - [Project State](PROJECT_STATE.md) · [Implementation Checklist](IMPLEMENTATION_CHECKLIST.md)
  - [Test Report](TEST_REPORT.md) · [Performance Report](PERFORMANCE_REPORT.md) · [OMEGA Evaluation Report](OMEGA_EVALUATION_REPORT.md)
