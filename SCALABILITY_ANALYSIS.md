# SCALABILITY ANALYSIS — PDFGPT

## 1. Root Causes Identified Before Optimization

1. **Coarse Global SQLite Lock (`storage.py` + `auth.py`) Stalling ASGI Event Loop:**
   - Both `SQLiteStorage` and `AuthService` shared a single `sqlite3.Connection` guarded by `threading.RLock()`.
   - Because FastAPI's HTTP middleware (`_attach_provider_context`) ran as `async def` and called synchronous `auth.authorize_workspace(...)` on the event loop thread, heavy `/api/analytics` read queries executing `json.loads()` across 300+ records while holding `self._lock` stalled incoming event-loop connections (`200 VUs` collapsed from `192.2 RPS -> 52.1 RPS`, `p95 = 7,810 ms`).
2. **Redundant Per-Request Deserialization (`main.py`, `vector_store.py`):**
   - `/api/analytics` hydrated full `FlashcardItem` Pydantic models + `citations_json` and parsed `metadata_json` on 300 `study_events` solely to count totals and timestamps.
   - `IndexedDocument.to_metadata()` re-validated 50–200 Pydantic `Passage` models on every `/api/health`, `/api/documents`, and `/api/analytics` request.

## 2. Architecture Optimizations Applied & Measured Impact

- **Lock-Free Per-Thread SQLite WAL Readers (`SQLiteStorage._get_reader_conn`):** Enabled `PRAGMA journal_mode=WAL; synchronous=NORMAL; busy_timeout=10000;` with `PRAGMA query_only=ON` thread-local read connections and moved JSON deserialization outside `_lock`.
- **Lean Projection Queries & Metadata Cache:** Added `get_flashcard_counts()`, `include_metadata=False` for analytics events, and cached `DocumentMetadata` base instances (`model_copy(update={"is_active": ...})`) invalidated cleanly on document rename.
- **Measured Gains:** Track A throughput at `100–200 VUs` jumped **+62.6% (`55.5 -> 90.3 RPS`) to +72.7% (`52.1 -> 90.0 RPS`)**; 20s sustained soak throughput rose **+60.8% (`1,281 -> 2,060` requests, `-3.02 MB` RSS delta)** with zero lock errors.

## 3. Current Capacity Knee & Horizontal Scaling Constraints

| Tier / Component | Saturation Knee / Bound | Observed Behavior & Constraint | Production Scale Path |
| :--- | :--- | :--- | :--- |
| **API Read Tier (SQLite WAL, 1 Uvicorn worker)** | **~90–103 RPS** (50–100 VUs) before queue buildup | Zero errors up to `200 VUs`, p95 grows `40.7ms (5 VUs) -> 1.11s (50 VUs) -> 4.34s (200 VUs)` due to Python GIL & sync threadpool serialization | Keep `1` worker per SQLite node + fast PyTorch/FAISS singleton (~716 MB RAM RSS), OR externalize state to PostgreSQL + shared object/vector store before adding `--workers > 1` |
| **RAG + LLM Upstream Pool (`groq_max_concurrency=6`)** | **`~56.7 RPS` (5 VUs @ 25ms mock)**; queues linearly above 6 slots | Real `all-MiniLM-L6-v2` embeddings add ~10–15ms CPU per query + real Groq API latency (`600–1970ms` per request -> `~3–10 RPS` sustained on single API key) | Queue/rate-limit cleanly via `_check_rate_limit`; scale `GROQ_MAX_CONCURRENCY` within paid Groq TPM/RPM tier limits |
| **Memory Footprint (`all-MiniLM-L6-v2` + FAISS)** | **`~716.7 MB` baseline RSS**, **`~796 MB` peak** under 100 VU burst | Exceeds free 512 MB Render starter tier RAM | Provision **`>= 1–2 GB` RAM** container on Render |
| **Render Storage (`render.yaml`)** | Ephemeral `/tmp/workshop_ai.db` | Database wiped on container restart / redeploy unless persistent disk mounted | Mount Render Persistent Disk (`/var/data/workshop_ai.db`) |
| **Studio Generation Jobs (`GenerationJobManager`)** | Bounded `max_retained_jobs = 80` in-memory | Prevents OOM leak over long uptimes; jobs do not survive process restarts | Persist job metadata if multi-instance horizontal scaling is introduced |
