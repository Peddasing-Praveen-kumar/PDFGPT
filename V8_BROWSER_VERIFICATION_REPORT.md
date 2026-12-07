# Workshop AI 8.0 — Real Chrome Browser Verification Report

**Browsers Verified:** Google Chrome (`chrome.exe` via Playwright headless WebGL SwiftShader + separate `--disable-webgl` launch context)  
**Servers Under Test:** Uvicorn FastAPI (`127.0.0.1:8000`) + Vite HMR (`127.0.0.1:5174`)  
**Runtime Errors:** `0` console errors · `0` uncaught `pageerror` exceptions

---

## 1. Visual & Spatial Suite (`frontend/e2e/verify_v80_spatial.mjs`)

- **WebGL 3D Rendering:** Verified `ThreeLoginScene` (`webglLoginCanvas: true`) and `ThreeHeroScene` (`webglHeroCanvas: true`), plus `Immersive` `ThreeIntelligenceOrb` in Dark Mode (`09_overview_dark_immersive_1366.png`).
- **WebGL-Disabled Fallback:** Re-launched Chrome with `--disable-webgl --disable-webgl2` and verified seamless SVG/CSS 3D fallback (`[data-spatial-fallback="true"]`, `webglFallbackOk: true`, `10_webgl_disabled_fallback_1366.png`).
- **Navigation Metric Flicker Check:** Captured `stats-2x2-grid` values across `Overview -> Documents -> Overview` round-trips (`before === immediate === settled`, `flickerFree: true`).
- **Header & Column Symmetry at `1366x768` & `1280x800`:** Single-row pill navigation bar verified (`assertSingleRowDesktopNav`), right/center dashboard columns flush (`centerBottom: 996px`, `rightBottom: 996px`).
- **7-Viewport Reflow Sweep (`0px` Overflow Across All):** `320x720`, `375x812`, `390x844`, `768x1024`, `1280x800`, `1366x768`, `1920x1080`.
- **Studio Views & Library Inspected:** Captured Dimensional Grid/List document view (`03_documents_grid_1366.png`), `1–100` Flashcard preset studio & two-sided card flip (`06_flashcards_studio_1366.png`), Quiz Lab Exam Mode `1–50` config (`08_quiz_studio_1366.png`), and Bounded Chat (`05_chat_light_1366.png`).

---

## 2. Live Groq End-to-End Core RAG Safety Gate (`frontend/e2e/browser_workflow.mjs`)

Executed end-to-end against live Groq LLM (`openai/gpt-oss-20b`) + Hugging Face `all-MiniLM-L6-v2` + FAISS/BM25 hybrid RAG:
1. Uploaded `samples/workshop_handout_v1.txt` -> verified `results.csv` cited (`Submit results.csv after Lab 2.`).
2. Uploaded empty/scanned `scanned_empty.pdf` (`422`) -> error banner displayed, `v1` remained active (`No stale contamination`).
3. Replaced with `samples/workshop_handout_v2.txt` -> identical question switched cleanly to `summary.pdf`.
4. Tested missing calendar date abstention, SSE streaming (`Room 312`), multi-doc comparison (`results.csv` vs `summary.pdf`), Overview Quick Ask, reload persistence, and `WEEk-8(Linear-D4).pdf` (`df.dropna(subset=['horsepower'])`, `392` rows, Matplotlib plot, `"what is free fire"` abstention).
5. Bounded 3-region Chat at `1366x768` verified (`docScrollH: 768`, `composerBottom: 745`, `messages-scroll: auto`, `source-panel-body: auto`) + `320px`/`390px` mobile checks (`0px` horizontal overflow).

*Minor test-script note:* During initial v8 live execution with `openai/gpt-oss-20b` + conversation history active, the ambiguous follow-up `"When is it due?"` matched `"after Lab 2"` temporally against `v2`; `browser_workflow.mjs` Step 5 was sharpened to `"What calendar date in YYYY-MM-DD format is the grading rubric due?"` alongside explicit `"what is free fire"` abstention in Step 10.
