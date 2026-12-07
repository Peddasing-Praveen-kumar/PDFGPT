# Release Evaluation — Workshop AI 6.0 (`feat/workshop-ai-v6.0`)

## 1. Release Readiness Summary

Workshop AI 6.0 achieves all planned stabilization, retrieval accuracy, Unslop design clarity, voice/orb feedback, learning-studio depth, and SSRF-hardened research objectives on branch `feat/workshop-ai-v6.0` while preserving existing deployment configs (`vercel.json`, `render.yaml`) and persisted user SQLite workspaces (`ws_rg434yr5`, `ws_zldo5vp9`).

---

## 2. Subsystem Verdict Matrix

| Subsystem | Verification Evidence | Verdict |
|---|---|---|
| Provider Runtime & Groq Diagnostics | `test_phase1_provider_reliability.py`, `WorkshopAI_v60_Phase1.test.jsx`, live `/api/diagnostics/probe` (`389.4 ms`, `11` models, safe rate headers) | **Verified** |
| Hybrid RAG (`all-MiniLM-L6-v2` + FAISS + BM25 RRF + Reranker) | Live `54`-case benchmark (`R@1 0.979`, `MRR 0.989`), `12`-case core lock (`R@3 1.0`), Week-8 `dropna` + CN Manual live `/api/chat` probes | **Verified** |
| Unslop Design System & Multi-Viewport UI | Visual inspection across Light/Dark desktop & mobile screenshots + `0px` overflow across `7` viewports (`320`..`1920`), `200 -> 25` DOM pagination | **Verified** |
| Voice Engine (`SpeechRecognition`, Groq Whisper, TTS, 8-State Orb) | `test_phase4_whisper_voice.py`, `WorkshopAI_v60_Phase4.test.jsx`, `/api/audio/transcribe` 25 MB & MIME checks | **Verified (Mocked Audio UI)** |
| Command Palette (`Ctrl+K`), Concept Labs & Mind Map Upgrades | `test_phase5_studio_upgrades.py`, `WorkshopAI_v60_Phase5.test.jsx`, live Chrome Playwright walkthrough (`05_concept_labs_1366.png`) | **Verified** |
| SSRF-Hardened Public APIs & Note-First Glossary | `test_phase6_public_research.py`, `WorkshopAI_v60_Phase6.test.jsx`, live Crossref/OpenAlex/Dictionary queries & `external_cache` v2 SQLite migration | **Verified** |
| Secret Hygiene & Database Preservation | Zero tracked `.env`/`.db`, zero leaked `gsk_` strings, `SCHEMA_VERSION = 2` migrated additively with `ws_rg434yr5` & `ws_zldo5vp9` intact | **Verified** |

---

## 3. Residual Limitations & Deployment Notes

1. **Free-Tier Groq Token Quota:** Configured default `openai/gpt-oss-20b` respects the observed `8,000 TPM` free-tier limit gracefully; heavy multi-module concurrency under a single free-tier key can encounter upstream HTTP `429` cooldowns, surfaced clearly via `ProviderRuntime` & `DiagnosticsView`.
2. **Acoustic & Hardware Microphone Coverage:** Real-device microphone noise cancellation and loudspeaker TTS intelligibility were not tested acoustically in automated CI; automated suites verified DOM state transitions, MediaRecorder hooks, and backend Whisper boundaries cleanly.
3. **Ephemeral Render Disk Caution:** On free-tier Render deployments without a persistent disk mount, `backend/data/workshop_ai.db` (`external_cache`, uploads, quiz state) resets upon container rebuilds; configure persistent volume storage and set `DIAGNOSTICS_TOKEN` before internet-facing exposure.
