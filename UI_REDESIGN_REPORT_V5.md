# Workshop AI 5.0 — Creative Bento Intelligence Redesign Report

- **Product Identity:** `workshop.` — *Workshop AI 5.0 (Creative Bento Intelligence)*
- **Tagline / Message:** `"Miss a workshop, not the knowledge."` · `"Knowledge without limits."`
- **Git Branch:** `design/workshop-ai-v5-creative-bento` (branched off `polish/v3.2` @ `35a4eac`; prior checkpoints: `stabilization/v3.1` @ `ce72327`, `v1.0` @ `7241529`)

---

## 1. Executive Redesign Overview

Workshop AI 5.0 replaces the traditional fixed-sidebar SaaS dashboard with an original **Creative Bento Grid & Soft Brutalist educational studio** directly inspired by the uploaded visual reference while preserving 100% of existing backend, RAG, SQLite, Groq, Vercel, and Render contracts:

1. **Application Shell & Navigation (`FloatingNav.jsx`, `StudioSubNav.jsx`, `WorkshopLogo.jsx`):**
   - Soft periwinkle outer canvas (`#D8E2FA`) framing a crisp rounded white main workspace shell (`--radius-shell: 34px`).
   - Replaced desktop left sidebar with floating pill top navigation (`Overview`, `Documents`, `AI Chat`, keyboard-accessible `Learning Studio` menu, and `Insights` menu), minimal black geometric wordmark (`workshop.`), live status indicator pill, real upload/paste triggers, theme switcher, and Groq model selector popover.
   - Tablet/mobile drawer mounts conditionally when opened (`mobileMenuOpen`), preventing offscreen focus traps and DOM button collisions.
2. **Signature Animated Luminous AI Orb (`frontend/src/components/bento/AIOrb.jsx`):**
   - Pure SVG + CSS radial glow & translucent orbital ribbons set inside `#97B5FA` periwinkle with zero WebGL/Three.js overhead.
   - Driven strictly by actual app state (`idle`, `listening`, `processing`, `responding`, `error`, `disabled`) and automatically pauses via `IntersectionObserver`, `visibilitychange`, and `prefers-reduced-motion`.
   - Includes ONLY real circular controls (Upload PDF/TXT, Voice input via Web Speech API without auto-start, and Open AI Chat).
3. **Asymmetric 3-Column Bento Dashboard (`OverviewDashboard.jsx`):**
   - Time-aware local greeting (`Good morning/afternoon/evening, learner.`) + `"Knowledge without limits"` copy + passage/date status pill.
   - Left column: 2×2 colorful stat grid in reference color order (`#F3F3F3` Uploaded handouts, `#EFBE50` Recovery sessions, `#97B5FA` Quiz Average, `#E995F5` Flashcards) sourced solely from `/api/analytics`, Recent Handouts, and Continue Learning.
   - Center column: Honest part-to-whole SVG Activity Donut (`Recovery steps` -> `Flashcard progress` -> `Library format breakdown`), Ink Black `#080808` Milestone card (`Your next milestone`), and 2×2 colorful Learning Tools cards (`Quiz Lab`, `Mind Maps`, `Flashcards`, `Study Notes`).
   - Right column: AI Assistant Bento card hosting `AIOrb`, inline Quick Ask input, starter prompt chips (shown only when a handout is loaded), and real Learning Roadmap steps.
   - Mobile `<768px` reorders cards smoothly by learner priority (`AI Assistant` -> `Stats` -> `Continue Learning` -> `Studio Tools` -> `Recent Handouts` -> `Activity` -> `Milestone` -> `Roadmap`).
4. **3-Region AI Chat Knowledge Studio (`ChatPanel.jsx`, `SourcePanel.jsx`, `SourceCard.jsx`):**
   - Desktop renders collapsible left Notes & Scope sidebar, spacious center Q&A flow (`16px / 1.75` `Plus Jakarta Sans`, `72ch` measure) with mini `AIOrb` welcome card (`What are we learning today?`), and right Source Verification panel paired with Studio quick links.
   - Citations open verbatim quotations highlighted in warm yellow/peach, maintaining explicit separation between unverified SSE drafts, verified final citations, missing-info abstentions, and API connectivity errors.
5. **Distinct Page Character Across All Existing Modules:**
   - **Landing (`LandingView.jsx`):** `"Make knowledge your superpower."` hero (`61.92px` desktop `Outfit`), `DocsToKnowledgeIllustration`, interactive v1/v2 sample preview, `Upload -> Ask -> Verify -> Learn` flow, and asymmetric Bento feature showcase (zero fabricated counts/testimonials).
   - **Documents (`DocumentsView.jsx`):** Dropzone Bento card, workflow quick pills, searchable library, SHA-256 duplicate notice, rename/activate/preview/multi-doc selection, and `Escape`/backdrop Delete modal.
   - **Recovery (`RecoveryView.jsx`):** Duration choice tiles (`5/15/30/60 min`), milestone roadmap distinguishing Completed / Current / Upcoming steps, `MarkdownRenderer` support for practical examples & exercises (resolving v3.2 inline backtick literals), and reduced-motion completion banner.
   - **Quiz Lab (`QuizLabView.jsx`):** Orange studio theme, locked answers pre-submission, live question progress bar, SVG Score Ring + deterministic vs AI-assisted labels.
   - **Flashcards (`FlashcardsView.jsx`):** Orchid pink study card (`ArrowLeft`/`ArrowRight` + Space/click flip) without obscuring text or breaking SM-2 review locks.
   - **Mind Maps (`MindMapView.jsx`):** Lazy `@xyflow/react` BFS hierarchy (`#080808` root, pastel Bento nodes, smooth edges) + collapsible accessible concept outline.
   - **AI Tutor & Study Notes (`TutorNotesView.jsx`):** Soft mint / editorial yellow sheets, `MarkdownRenderer` on supplementary tutor examples, `.txt` export, and print support.
   - **Analytics & RAG Eval Lab (`AnalyticsView.jsx`, `EvalLabView.jsx`):** Lazy Recharts bar + part-to-whole flashcard donut charts with dark tick contrast (`isAnimationActive={false}`), plus neutral technical benchmark table comparing Baseline FAISS, Hybrid RRF, and Hybrid+Reranker Recall@1/Recall@3/MRR/Latency.

---

## 2. Modified & Created Frontend Files

- **Added:** `frontend/src/styles/tokens.css`, `frontend/src/components/bento/WorkshopLogo.jsx`, `frontend/src/components/bento/Illustrations.jsx`, `frontend/src/components/bento/AIOrb.jsx`, `frontend/src/components/bento/FloatingNav.jsx`, `frontend/src/components/bento/StudioSubNav.jsx`
- **Removed (replaced cleanly by `FloatingNav.jsx`):** `frontend/src/components/HeaderBar.jsx`, `frontend/src/components/SidebarNav.jsx`
- **Updated:** `frontend/index.html`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/main.jsx`, `frontend/src/App.jsx`, `frontend/src/styles.css`, `frontend/src/components/LandingView.jsx`, `frontend/src/components/OverviewDashboard.jsx`, `frontend/src/components/ChatPanel.jsx`, `frontend/src/components/SourcePanel.jsx`, `frontend/src/components/SourceCard.jsx`, `frontend/src/components/DocumentsView.jsx`, `frontend/src/components/RecoveryView.jsx`, `frontend/src/components/QuizLabView.jsx`, `frontend/src/components/FlashcardsView.jsx`, `frontend/src/components/MindMapView.jsx`, `frontend/src/components/TutorNotesView.jsx`, `frontend/src/components/AnalyticsView.jsx`, `frontend/src/components/EvalLabView.jsx`, `frontend/src/components/PasteNotesModal.jsx`, `frontend/src/__tests__/WorkshopAI.test.jsx`, `frontend/e2e/browser_workflow.mjs`

---

## 3. Core Protection Verification (API, Database & Hashes)

- **Protected Files Verified:** **`17 / 17` identical SHA-256 digests** (`backend/app/*.py`, `backend/pyproject.toml`, `backend/requirements.txt`, `render.yaml`, `vercel.json`, `frontend/vercel.json`, `.env.example`, `backend/.env.example`) — `diffs: []`.
- **OpenAPI Specification:** `app.openapi()` **100% identical** (`openApiExactMatch: true` across all 26 operations).
- **SQLite Schema Integrity:** `sqlite_master` (`24` tables & indexes) **100% identical** (`sqliteSchemaExactMatch: true`).
- **Known Architectural Boundaries Preserved Documented:** Ephemeral `/tmp` SQLite storage without a mounted Render disk, `611.8 MB` PyTorch/FAISS RSS vs 512 MB Free tier limit, and convenience `X-Workspace-Id` partitioning (not cryptographic user auth) remain unchanged per v3.1 `AUDIT_REPORT.md`.

---

## 4. Safe Rollback Checkpoints

- Revert to v3.2 stabilized UI polish: `git checkout polish/v3.2` (`35a4eac`)
- Revert to v3.1 stabilized backend+frontend: `git checkout stabilization/v3.1` (`ce72327`)
- Revert to v1.0 baseline: `git checkout 7241529`
