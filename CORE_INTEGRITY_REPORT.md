# CORE INTEGRITY REPORT — PDFGPT

**Base Branch Compared:** `feat/paper-glass-fresh-engine` (`7a112fd`) -> `audit/pdfgpt-final-production-readiness`  
**Verification:** Every protected algorithm (RAG indexing, FAISS, BM25, RRF, reranking, SM-2 spaced repetition, fresh-generation deduplication, quiz grading, Argon2id authentication) remains intact and verified by passing regression tests (`76/76` backend pytest, `53/53` frontend vitest).

---

## 1. Protected Files SHA-256 Registry & Modification Rationale

| Protected File | Initial Baseline Prefix (`7a112fd`) | Final Full SHA-256 (`audit/pdfgpt-final-production-readiness`) | Status | Technical Justification (Only Confirmed Bugs / Performance) |
| :--- | :--- | :--- | :--- | :--- |
| **`backend/app/retrieval.py`** | `CA3F87...` | `ca3f87a9b1c50fdccf65ab02ffe4f63a64c34356c7dc060b93a56074cd60ce57` | **UNMODIFIED** | Byte-for-byte identical core BM25, RRF, and intent classifier |
| **`backend/app/fresh_generation.py`** | `BB5FAD...` | `bb5fade0d793de77834d390fe1387772407621480b9eee56dd55b02039dbc9d8` | **UNMODIFIED** | Byte-for-byte identical 5-level deduplication engine |
| **`render.yaml`** | `9F6360...` | `9f63607ec51d7862a6c12690241d15ed58c6986a7ca3fd619c8331ca5bf25dda` | **UNMODIFIED** | Preserved deployment blueprint |
| **`vercel.json`** | `3B374B...` | `3b374b2c1765dd0a73ddeb431b47c6c5c2ffa3696bde9baf8b5ec2ea60c4579f` | **UNMODIFIED** | Preserved Vercel rewrite rules |
| **`backend/app/storage.py`** | `F0B2EC...` | `97cdbce0bf0c8036336af49b76a00e2f8d8dc5466ba1e6b6cc15114408487012` | **Authorized Additive & Scalability Fix** | Additive non-destructive indexes (`idx_study_events_ws`, `idx_conversations_ws`, `idx_documents_hash`), transaction `rollback()`, `include_passages=False` / `include_metadata=False` projections, lock-free WAL thread-local readers, clean `close()` |
| **`backend/app/vector_store.py`** | `4328A2...` | `9007bdbb11a5dff57335d52a9a2af4630eeef20d7e8edb38b5af8b33ee552ae0` | **Authorized Bug & Perf Fix** | DB-first persistence preventing split-brain state on storage failure; immutable `DocumentMetadata` cache invalidated on rename |
| **`backend/app/llm.py`** | `7434DD...` | `65b9fe20b254dcaa0b5b9da1d92be6e6b95f7e4f89f0ddaebd0b3a2c9fdc08c4` | **Authorized Narrow Bug Fix** | Appended target-script `CRITICAL LANGUAGE REQUIREMENT` strictly when `language != "en"` (`"en"` prompt unchanged; citation verifier untouched) |
| **`backend/app/auth.py`** | `—` | `9c62e14d90da3995f6037c13822f86a8b3627b3aef7ed964663f5a80f0bb2564` | **Authorized Concurrency Read Opt** | Delegated read-only session/workspace owner lookups to WAL `_read_fetchone`; Argon2id, schema (`v1`), CSRF, & reset logic untouched |
| **`backend/app/main.py`** | `—` | `8414660c4131b9d26df3a16777e9c0e7de45f4ebeba2d2b1dc601e4b20068405` | **Authorized Security & Stability Fix** | Bounded chunked upload reading (`413`), uniform `studio` rate limits, ContextVar thread propagation, `GroqServiceError` guards, `get_flashcard_counts` + `include_metadata=False` analytics query |

## 2. Database & API Compatibility Guarantee

- Existing `/api/*` response contracts, error envelopes, and SQLite v1/v2 table structures remain 100% backward compatible.
- `backend/data/workshop_ai.db` passed `PRAGMA integrity_check = ok` with original `21` users and `27` documents intact.
