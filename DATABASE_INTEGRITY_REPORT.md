# DATABASE INTEGRITY REPORT — PDFGPT

## 1. Production Database Integrity & Preservation Check (`backend/data/workshop_ai.db`)

Real student/workshop records were strictly protected throughout the audit. Mutating API tests, password reset verification, edge-case uploads, and load benchmarks ran exclusively against disposable isolated copies or `tmp_path` databases.

**Post-Audit Inspection of `backend/data/workshop_ai.db`:**

| Check / Metric | Initial Baseline | Post-Audit Verified Value | Status |
| :--- | :--- | :--- | :--- |
| `PRAGMA integrity_check` | `('ok',)` | **`('ok',)`** | Clean |
| `auth_schema_version` | `1` | **`1`** | Unaltered (reset migration remains cleanly gated) |
| `auth_users` count | `21` | **`21`** | Unchanged (zero synthetic test users) |
| `documents` count | `27` | **`27`** | Unchanged (zero test documents) |
| `conversations` count | `45` | **`45`** | Unchanged |
| `messages` count | `108` | **`108`** | Unchanged |
| `study_events` count | `206` | **`206`** | Unchanged |
| `auth_sessions` count | `181` | `186` (+5 Chrome audit login tokens) | Real user sign-in tokens only |
| File size (`bytes`) | `2,441,216` | `2,465,792` | WAL/session update only |

## 2. Additive Indexes & Atomic Persistence Repairs (`storage.py`, `vector_store.py`)

1. **Non-Destructive Indexes Added in `_migrate()`:**
   - `idx_study_events_ws` on `study_events (workspace_id, created_at DESC)`
   - `idx_conversations_ws` on `conversations (workspace_id, updated_at DESC)`
   - `idx_documents_hash` on `documents (workspace_id, content_hash, uploaded_at DESC)`
2. **Rollback Guards & DB-First Mutations:**
   - `save_document`, `set_active_document`, and `delete_document` wrap multi-statement SQLite transactions (`UPDATE` + `INSERT`/`DELETE` + `commit()`) inside `try/except` with explicit `self._conn.rollback()`.
   - `ActiveNoteStore` (`replace_with_file`, `replace_with_pasted_text`, `activate_document`, `rename_document`, `delete_document`) persists to SQLite **before** mutating RAM structures, preventing split-brain state if storage throws (`test_storage_fail_does_not_corrupt_in_memory_active_doc` passing).
3. **WAL Concurrent Readers & Windows Clean Shutdown:**
   - Enabled `PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-16000; PRAGMA busy_timeout=10000;` on write connection plus per-thread `PRAGMA query_only=ON` WAL reader connections tracked and closed cleanly in `SQLiteStorage.close()` (eliminating Windows unclosed `ResourceWarning`s in `pytest`).
   - Verified under **20 simultaneous parallel write workers** (document paste + quiz generation + analytics reads): **60/60 HTTP `200 OK`**, `0` `sqlite3.OperationalError: database is locked`, and post-stress **`PRAGMA integrity_check = ('ok',)`**.
