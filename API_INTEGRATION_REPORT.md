# API Integration & Provider Reliability Report — Workshop AI 6.0

## 1. Groq API Configuration & Security Boundaries

Environment resolution (`backend/app/config.py`):
- Precedence: existing process `GROQ_API_KEY` -> `backend/.env` -> root `.env` (`load_dotenv(..., override=False)`).
- Configured defaults: `DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"`, `DEFAULT_EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"`, `max_upload_mb = 15`, `rate_limit_rpm = 120`.
- Key isolation: `GROQ_API_KEY` never leaves Python; `/api/health` and `/api/diagnostics` report only boolean `configured` status and `source` (`process_env`, `backend_.env`, `root_.env`, or `missing`).

---

## 2. Pooled Provider Runtime & Fault Tolerance (`backend/app/provider.py`)

`ProviderRuntime` provides centralized resilience across chat, streaming, Learning Studio modules, and Groq Whisper audio:
- **HTTP Client Pooling & Timeouts:** `groq_connect_timeout = 10.0s`, `groq_read_timeout = 45.0s`, shared `httpx.Client`.
- **Bounded Concurrency:** `groq_max_concurrency = 6` semaphore preventing upstream socket exhaustion (`ProviderConcurrencyError`).
- **Circuit Breaker:** Tracks repeated transient failures (`CircuitBreakerOpenError`) with fail-fast propagation and clean recovery on healthy probes.
- **Log & Header Sanitization (`sanitize_log_text`, `extract_safe_rate_limit_headers`):** Strips API key patterns, organization IDs, and document contents; exposes only safe rate-limit headers (`x-ratelimit-limit-requests`, `x-ratelimit-remaining-requests`, `x-ratelimit-limit-tokens`, `x-ratelimit-remaining-tokens`).
- **SSE Cross-Context Fix (`backend/app/main.py`):** Wrapped streaming generator telemetry context carefully inside `_sse_generator` so Starlette's async task generator never raises `ValueError: ContextVar was created in a different Context`.

---

## 3. Live Groq Account Verification & Diagnostics Endpoints

Endpoints added in `backend/app/main.py` (`response_model=None` where dual JSON/`JSONResponse` payloads apply):
- `GET /api/models`: Returns curated model recommendations (`openai/gpt-oss-20b` default balanced `8k` TPM footprint; `openai/gpt-oss-120b` optional complex reasoning) alongside account availability metadata.
- `GET /api/diagnostics`: Non-invasive inspection reporting `groq_auth_state: "Not Tested"` (until explicitly probed), env source precedence, concurrency limits, circuit-breaker state, cached vector count, and recent sanitized request trace. Optional header protection via `diagnostics_token` (`X-Diagnostics-Token`).
- `POST /api/diagnostics/probe`: Explicitly queries Groq `GET /v1/models` and optional minimal `max_tokens=8` completion probe.

**Observed Live Probe Metrics (`POST /api/diagnostics/probe`, `include_completion: true`):**
- Auth result: `"operational"` (`openai/gpt-oss-20b` & `openai/gpt-oss-120b` confirmed among `11` live account models returned by `/v1/models`).
- Observed probe latency: `389.4 ms` (completion probe) / `304.4–369.7 ms` (`/v1/models` probes in `06_diagnostics_1366.png`).
- Observed live Groq rate-limit headers: `x-ratelimit-limit-requests: 1000`, `x-ratelimit-remaining-requests: 997–999`, `x-ratelimit-limit-tokens: 8000`, `x-ratelimit-remaining-tokens: 3005–7749`.

---

## 4. Groq Whisper Audio Endpoint & External Public APIs

- **Groq Whisper (`POST /api/audio/transcribe`):** Uses `whisper-large-v3-turbo` (default) or `whisper-large-v3`, enforced 25 MB limit, strict MIME/extension allowlist, separate `/audio/transcriptions` vs `/audio/translations` routing, zero audio stored on disk, gated on `enable_whisper_transcription`.
- **External Research & Glossary (`GET /api/research/search`, `GET /api/glossary/define`):** Connects strictly over HTTPS to allowlisted hosts (`api.crossref.org`, `api.openalex.org`, `export.arxiv.org`, `openlibrary.org`, `api.dictionaryapi.dev`) with SQLite `external_cache` persistence (`research.py`).
