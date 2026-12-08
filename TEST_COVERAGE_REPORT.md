# TEST COVERAGE REPORT — PDFGPT

Coverage measurements below were collected sequentially **after the final code and test edits**.

---

## 1. Backend Coverage (`pytest --cov=app --cov-branch`)

**Command:** `cd backend; .\.venv\Scripts\python.exe run_tests.py --cov=app --cov-branch --cov-report=term-missing --cov-report=json:...\be_cov_final.json`  
**Result:** **76 passed, 0 failed** (`53.06s` instrumented / `40.48s` plain)

- **Statements:** `4,985 / 6,045` (**82.46%**)
- **Branches:** `1,272 / 1,962` (**64.83%**, `428` partial)
- **Combined (Statements + Branches):** **78.14%**

### Per-Module Breakdown (`be_cov_final.json`)

| Module | Combined Cover % | Notes / Key Uncovered Paths |
| :--- | :--- | :--- |
| `app/__init__.py` | **100.00%** | Package marker |
| `app/models.py` | **99.58%** | Pydantic request/response schemas |
| `app/evaluation.py` | **93.87%** | Optional cross-encoder fallback branch |
| `app/vector_store.py` | **85.50%** | Document storage, FAISS + BM25 search, DB-first atomic mutations |
| `app/storage.py` | **85.24%** | SQLite WAL read/write paths, rollback guards, projections |
| `app/fresh_generation.py` | **84.40%** | 5-level deduplication & bounded retry |
| `app/security.py` | **83.02%** | Upload validation, magic bytes, prompt-injection patterns |
| `app/research.py` | **81.82%** | SSRF allowlist, ArXiv XML/DOI normalization |
| `app/auth.py` | **80.65%** | Argon2id, CSRF, session lifecycle, password reset gating |
| `app/studio.py` | **80.43%** | Quiz/flashcards/tutor/recovery orchestration |
| `app/generation_studio.py` | **80.36%** | Progressive batch job manager + 80-job pruning |
| `app/provider.py` | **79.41%** | Pooled `httpx.Client`, circuit breaker state machine |
| `app/config.py` | **78.63%** | Environment loading & `.env` status introspection |
| `app/main.py` | **76.82%** | FastAPI routes, bounded upload read, rate limiting |
| `app/retrieval.py` | **76.05%** | BM25, RRF fusion, intent classifier |
| `app/llm.py` | **71.15%** | Citation verifier, multilingual directive, SSE stream branches |
| `app/email_service.py` | **70.59%** | Live SMTPS / STARTTLS error branches (tested via loopback SMTP) |
| `app/parser.py` | **62.11%** | Optional OCR fallback (Tesseract disabled in lightweight mode) |
| `app/omega_studio.py` | **53.69%** | Extended niche diagram fallbacks (podcast/optional visual specs) |

---

## 2. Frontend Coverage (`vitest run --coverage`, `@vitest/coverage-v8`)

**Command:** `cd frontend; npx vitest run --coverage --coverage.reporter=text --coverage.reporter=json-summary`  
**Result:** **14 test files passed, 53 tests passed, 0 failed** (`16.73s` instrumented / `14.65s` plain)

- **Overall Repo JS/JSX Summary (includes unexercised `e2e/*.mjs` & WebGL files):** Statements `53.26%` (`13,613 / 25,559`), Branches `68.98%` (`2,329 / 3,376`), Functions `43.43%` (`357 / 822`)

### Core Active Application Modules (`v8` text report)

| Module / Directory | Statements % | Branches % | Notes |
| :--- | :--- | :--- | :--- |
| `src/config/enabledModules.js` | **95.33%** | **100.00%** | Strict 6-module registry |
| `src/lib/utils.js` | **100.00%** | **100.00%** | Shared utility |
| `src/components/EvalLabView.jsx` | **98.95%** | **68.75%** | Up from `35.41%` via `AuditRegressions.test.jsx` |
| `src/components/LandingView.jsx` | **98.99%** | **77.77%** | Anti-hype editorial hero |
| `src/components/SettingsView.jsx` | **96.68%** | **83.33%** | Graphics quality + model controls |
| `src/components/DiagnosticsView.jsx` | **95.29%** | **83.92%** | Live health/model telemetry |
| `src/components/SourceCard.jsx` | **92.85%** | **85.71%** | Citation evidence card |
| `src/components/OverviewDashboard.jsx` | **92.40%** | **83.96%** | 6-module dashboard & Recharts activity |
| `src/components/LearningStudioView.jsx` | **91.25%** | **60.00%** | Hub navigation |
| `src/components/SourcePanel.jsx` | **91.03%** | **93.10%** | Evidence drawer & passages |
| `src/components/CommandPalette.jsx` | **90.73%** | **81.08%** | Ctrl+K modal search |
| `src/components/PasteNotesModal.jsx` | **86.99%** | **69.56%** | Re-render preservation test |
| `src/components/LoginView.jsx` | **86.47%** | **81.42%** | Auth, forgot & reset password flows |
| `src/components/ChatPanel.jsx` | **83.42%** | **80.98%** | Streaming chat, voice orb, popover options |
| `src/components/DocumentsView.jsx` | **82.38%** | **69.14%** | Upload, secondary rename, delete |
| `src/components/QuizLabView.jsx` | **81.03%** | **72.58%** | Practice & Exam scoring |
| `src/App.jsx` | **80.30%** | **69.23%** | Routing, auth hydration, doc sync |
| `src/api.js` | **75.59%** | **67.56%** | Error/status handling & CSRF headers |
| `src/components/spatial/three/**` & `archive/**` | `0.00–0.81%` | `0–16.66%` | Headless jsdom lacks WebGL; verified visually in real Chromium/Edge Playwright instead |
| `src/components/MindMapView.jsx` | `0.00%` | `0.00%` | Intentionally hidden/retired from UI navigation |
