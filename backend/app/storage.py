from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import numpy as np

from .models import DocumentMetadata, FlashcardItem, Passage

SCHEMA_VERSION = 2


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class SQLiteStorage:
    """
    Lightweight SQLite persistence layer for documents, raw float32 embedding cache,
    conversations, recovery sessions, quiz attempts, flashcards, and study events.
    """

    def __init__(self, db_path: str = ":memory:") -> None:
        self.db_path = db_path
        self._lock = threading.RLock()
        self._local = threading.local()
        self._reader_conns: list[sqlite3.Connection] = []
        self._reader_list_lock = threading.Lock()
        self._closed = False
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(db_path, check_same_thread=False, timeout=15.0)
        self._conn.row_factory = sqlite3.Row
        self._migrate()

    def _get_reader_conn(self) -> sqlite3.Connection:
        conn = getattr(self._local, "conn", None)
        if conn is not None:
            return conn
        conn = sqlite3.connect(self.db_path, check_same_thread=False, timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA query_only=ON;")
        conn.execute("PRAGMA temp_store=MEMORY;")
        conn.execute("PRAGMA cache_size=-8000;")
        conn.execute("PRAGMA busy_timeout=10000;")
        self._local.conn = conn
        with self._reader_list_lock:
            self._reader_conns.append(conn)
        return conn

    def _read_fetchall(self, query: str, params: tuple[Any, ...] = ()) -> list[sqlite3.Row]:
        if self.db_path == ":memory:":
            with self._lock:
                return self._conn.execute(query, params).fetchall()
        conn = self._get_reader_conn()
        return conn.execute(query, params).fetchall()

    def _read_fetchone(self, query: str, params: tuple[Any, ...] = ()) -> Optional[sqlite3.Row]:
        if self.db_path == ":memory:":
            with self._lock:
                return self._conn.execute(query, params).fetchone()
        conn = self._get_reader_conn()
        return conn.execute(query, params).fetchone()

    def close(self) -> None:
        with self._lock:
            self._closed = True
            with self._reader_list_lock:
                for rc in self._reader_conns:
                    try:
                        rc.close()
                    except sqlite3.Error:
                        pass
                self._reader_conns.clear()
                self._local = threading.local()
            self._conn.close()

    def _migrate(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            cur.execute("PRAGMA journal_mode=WAL;")
            cur.execute("PRAGMA synchronous=NORMAL;")
            cur.execute("PRAGMA temp_store=MEMORY;")
            cur.execute("PRAGMA cache_size=-16000;")
            cur.execute("PRAGMA busy_timeout=10000;")
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS schema_version (
                    version INTEGER NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    doc_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    source_type TEXT NOT NULL,
                    content_hash TEXT NOT NULL,
                    version INTEGER NOT NULL DEFAULT 1,
                    size_bytes INTEGER NOT NULL DEFAULT 0,
                    page_count INTEGER,
                    paragraph_count INTEGER,
                    passage_count INTEGER NOT NULL,
                    is_active INTEGER NOT NULL DEFAULT 0,
                    ocr_used INTEGER NOT NULL DEFAULT 0,
                    duplicate_of TEXT,
                    uploaded_at TEXT NOT NULL,
                    passages_json TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_documents_workspace
                ON documents (workspace_id, uploaded_at DESC)
                """
            )
            # Embedding cache stores raw validated float32 numpy bytes (no pickle!).
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS embedding_cache (
                    content_hash TEXT NOT NULL,
                    embedding_model TEXT NOT NULL,
                    rows INTEGER NOT NULL,
                    dims INTEGER NOT NULL,
                    vectors_blob BLOB NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (content_hash, embedding_model)
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS conversations (
                    conv_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    doc_ids_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS messages (
                    msg_id TEXT PRIMARY KEY,
                    conv_id TEXT NOT NULL,
                    workspace_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    doc_id TEXT,
                    filename TEXT,
                    grounded INTEGER NOT NULL DEFAULT 1,
                    evidence_status TEXT NOT NULL DEFAULT 'supported',
                    citations_json TEXT NOT NULL DEFAULT '[]',
                    followups_json TEXT NOT NULL DEFAULT '[]',
                    feedback TEXT,
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS recovery_sessions (
                    session_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    doc_ids_json TEXT NOT NULL,
                    knowledge_level TEXT NOT NULL,
                    duration_minutes INTEGER NOT NULL,
                    language TEXT NOT NULL,
                    objective TEXT NOT NULL,
                    plan_json TEXT NOT NULL,
                    completed_steps_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS quiz_store (
                    quiz_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    difficulty TEXT NOT NULL,
                    doc_ids_json TEXT NOT NULL,
                    questions_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS quiz_attempts (
                    attempt_id TEXT PRIMARY KEY,
                    quiz_id TEXT NOT NULL,
                    workspace_id TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    difficulty TEXT NOT NULL,
                    score_pct REAL NOT NULL,
                    correct_count INTEGER NOT NULL,
                    total_count INTEGER NOT NULL,
                    results_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS flashcards (
                    card_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    doc_id TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    difficulty TEXT NOT NULL,
                    front TEXT NOT NULL,
                    back TEXT NOT NULL,
                    citations_json TEXT NOT NULL,
                    interval_days INTEGER NOT NULL DEFAULT 1,
                    ease_factor REAL NOT NULL DEFAULT 2.5,
                    repetitions INTEGER NOT NULL DEFAULT 0,
                    next_review_at TEXT NOT NULL,
                    last_reviewed_at TEXT,
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS study_events (
                    event_id TEXT PRIMARY KEY,
                    workspace_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    score REAL,
                    metadata_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_messages_conv
                ON messages (workspace_id, conv_id, created_at ASC)
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_flashcards_ws_doc
                ON flashcards (workspace_id, doc_id, next_review_at ASC)
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_recovery_ws
                ON recovery_sessions (workspace_id, updated_at DESC)
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_quiz_attempts_ws
                ON quiz_attempts (workspace_id, created_at DESC)
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS external_cache (
                    cache_key TEXT PRIMARY KEY,
                    provider TEXT NOT NULL,
                    query_text TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_external_cache_expires
                ON external_cache (expires_at ASC)
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_study_events_ws
                ON study_events (workspace_id, created_at DESC)
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_conversations_ws
                ON conversations (workspace_id, updated_at DESC)
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_documents_hash
                ON documents (workspace_id, content_hash, uploaded_at DESC)
                """
            )
            existing_ver = cur.execute("SELECT version FROM schema_version LIMIT 1").fetchone()
            if existing_ver is None:
                cur.execute(
                    "INSERT INTO schema_version (version, updated_at) VALUES (?, ?)",
                    (SCHEMA_VERSION, _utc_now()),
                )
            elif int(existing_ver["version"]) < SCHEMA_VERSION:
                cur.execute(
                    "UPDATE schema_version SET version = ?, updated_at = ?",
                    (SCHEMA_VERSION, _utc_now()),
                )
            self._conn.commit()

    def get_schema_version(self) -> int:
        row = self._read_fetchone("SELECT version FROM schema_version LIMIT 1")
        return int(row["version"]) if row else 0

    def list_workspaces(self, limit: Optional[int] = None) -> list[str]:
        if limit is not None and limit > 0:
            rows = self._read_fetchall(
                """
                SELECT workspace_id, MAX(uploaded_at) AS latest_at
                FROM documents
                GROUP BY workspace_id
                ORDER BY latest_at DESC
                LIMIT ?
                """,
                (int(limit),),
            )
        else:
            rows = self._read_fetchall("SELECT DISTINCT workspace_id FROM documents")
        return [str(r[0]) for r in rows if r[0]]

    # ---------- Embedding Cache ----------

    def get_cached_embeddings(self, content_hash: str, embedding_model: str) -> Optional[np.ndarray]:
        row = self._read_fetchone(
            """
            SELECT rows, dims, vectors_blob FROM embedding_cache
            WHERE content_hash = ? AND embedding_model = ?
            """,
            (content_hash, embedding_model),
        )
        if row is None:
            return None
        rows, dims = int(row["rows"]), int(row["dims"])
        blob = bytes(row["vectors_blob"])
        expected_bytes = rows * dims * 4
        if len(blob) != expected_bytes or rows <= 0 or dims <= 0:
            return None
        arr = np.frombuffer(blob, dtype=np.float32).reshape((rows, dims)).copy()
        if not np.all(np.isfinite(arr)):
            return None
        return np.ascontiguousarray(arr, dtype=np.float32)

    def save_cached_embeddings(self, content_hash: str, embedding_model: str, vectors: np.ndarray) -> None:
        arr = np.ascontiguousarray(vectors, dtype=np.float32)
        if arr.ndim != 2 or arr.shape[0] <= 0 or arr.shape[1] <= 0 or not np.all(np.isfinite(arr)):
            return
        rows, dims = arr.shape
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO embedding_cache
                (content_hash, embedding_model, rows, dims, vectors_blob, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (content_hash, embedding_model, rows, dims, arr.tobytes(), _utc_now()),
            )
            self._conn.commit()

    def get_cache_stats(self) -> dict[str, int]:
        with self._lock:
            emb_row = self._conn.execute("SELECT COUNT(*) AS cnt FROM embedding_cache").fetchone()
            ext_cnt = 0
            try:
                has_ext = self._conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table' AND name='external_cache'"
                ).fetchone()
                if has_ext:
                    ext_row = self._conn.execute("SELECT COUNT(*) AS cnt FROM external_cache").fetchone()
                    ext_cnt = int(ext_row["cnt"]) if ext_row else 0
            except Exception:
                ext_cnt = 0
            return {
                "embedding_cache_entries": int(emb_row["cnt"]) if emb_row else 0,
                "external_cache_entries": ext_cnt,
            }

    def get_external_cache(self, cache_key: str) -> Optional[dict[str, Any]]:
        now_iso = _utc_now()
        with self._lock:
            row = self._conn.execute(
                "SELECT payload_json, expires_at FROM external_cache WHERE cache_key = ?",
                (cache_key,),
            ).fetchone()
            if row is None:
                return None
            if str(row["expires_at"]) <= now_iso:
                self._conn.execute("DELETE FROM external_cache WHERE cache_key = ?", (cache_key,))
                self._conn.commit()
                return None
            try:
                parsed = json.loads(row["payload_json"])
                return parsed if isinstance(parsed, dict) else None
            except ValueError:
                return None

    def set_external_cache(
        self,
        cache_key: str,
        provider: str,
        query_text: str,
        payload: dict[str, Any],
        ttl_seconds: int = 1800,
    ) -> None:
        from datetime import timedelta

        now_dt = datetime.now(timezone.utc)
        expires_iso = (now_dt + timedelta(seconds=max(60, ttl_seconds))).isoformat()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO external_cache (cache_key, provider, query_text, payload_json, expires_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(cache_key) DO UPDATE SET
                    provider = excluded.provider,
                    query_text = excluded.query_text,
                    payload_json = excluded.payload_json,
                    expires_at = excluded.expires_at,
                    created_at = excluded.created_at
                """,
                (cache_key, provider, query_text[:200], json.dumps(payload), expires_iso, now_dt.isoformat()),
            )
            self._conn.commit()

    def prune_expired_external_cache(self) -> int:
        now_iso = _utc_now()
        with self._lock:
            cur = self._conn.execute("DELETE FROM external_cache WHERE expires_at <= ?", (now_iso,))
            self._conn.commit()
            return int(cur.rowcount or 0)

    # ---------- Documents ----------

    def save_document(self, workspace_id: str, doc: DocumentMetadata, set_active: bool = True) -> None:
        passages_json = json.dumps([p.model_dump() for p in doc.passages])
        with self._lock:
            try:
                if set_active:
                    self._conn.execute(
                        "UPDATE documents SET is_active = 0 WHERE workspace_id = ?",
                        (workspace_id,),
                    )
                self._conn.execute(
                    """
                    INSERT OR REPLACE INTO documents
                    (doc_id, workspace_id, filename, source_type, content_hash, version, size_bytes,
                     page_count, paragraph_count, passage_count, is_active, ocr_used, duplicate_of,
                     uploaded_at, passages_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        doc.doc_id,
                        workspace_id,
                        doc.filename,
                        doc.source_type,
                        doc.content_hash or "",
                        doc.version,
                        doc.size_bytes or 0,
                        doc.page_count,
                        doc.paragraph_count,
                        doc.passage_count,
                        1 if set_active else (1 if doc.is_active else 0),
                        1 if doc.ocr_used else 0,
                        doc.duplicate_of,
                        doc.uploaded_at,
                        passages_json,
                    ),
                )
                self._conn.commit()
            except Exception:
                self._conn.rollback()
                raise

    def _row_to_doc(self, row: sqlite3.Row, include_passages: bool = True) -> DocumentMetadata:
        passages_data = json.loads(row["passages_json"]) if include_passages else []
        passages = [Passage(**p) for p in passages_data]
        return DocumentMetadata(
            doc_id=row["doc_id"],
            filename=row["filename"],
            source_type=row["source_type"],
            status="ready",
            passage_count=int(row["passage_count"]),
            page_count=row["page_count"],
            paragraph_count=row["paragraph_count"],
            uploaded_at=row["uploaded_at"],
            passages=passages,
            content_hash=row["content_hash"] or None,
            size_bytes=int(row["size_bytes"]),
            version=int(row["version"]),
            is_active=bool(row["is_active"]),
            duplicate_of=row["duplicate_of"],
            ocr_used=bool(row["ocr_used"]),
        )

    def list_documents(self, workspace_id: str, include_passages: bool = True) -> list[DocumentMetadata]:
        if include_passages:
            rows = self._read_fetchall(
                "SELECT * FROM documents WHERE workspace_id = ? ORDER BY uploaded_at DESC",
                (workspace_id,),
            )
        else:
            rows = self._read_fetchall(
                """
                SELECT doc_id, workspace_id, filename, source_type, content_hash, version,
                       size_bytes, page_count, paragraph_count, passage_count, is_active,
                       ocr_used, duplicate_of, uploaded_at
                FROM documents
                WHERE workspace_id = ?
                ORDER BY uploaded_at DESC
                """,
                (workspace_id,),
            )
        return [self._row_to_doc(r, include_passages=include_passages) for r in rows]

    def find_by_hash(self, workspace_id: str, content_hash: str) -> Optional[DocumentMetadata]:
        row = self._read_fetchone(
            "SELECT * FROM documents WHERE workspace_id = ? AND content_hash = ? ORDER BY uploaded_at DESC LIMIT 1",
            (workspace_id, content_hash),
        )
        return self._row_to_doc(row, include_passages=True) if row else None

    def count_versions_for_filename(self, workspace_id: str, filename: str) -> int:
        row = self._read_fetchone(
            "SELECT MAX(version) AS max_ver FROM documents WHERE workspace_id = ? AND filename = ?",
            (workspace_id, filename),
        )
        return int(row["max_ver"] or 0) if row else 0

    def set_active_document(self, workspace_id: str, doc_id: str) -> Optional[DocumentMetadata]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM documents WHERE workspace_id = ? AND doc_id = ?",
                (workspace_id, doc_id),
            ).fetchone()
            if row is None:
                return None
            try:
                self._conn.execute(
                    "UPDATE documents SET is_active = 0 WHERE workspace_id = ?",
                    (workspace_id,),
                )
                self._conn.execute(
                    "UPDATE documents SET is_active = 1 WHERE workspace_id = ? AND doc_id = ?",
                    (workspace_id, doc_id),
                )
                self._conn.commit()
            except Exception:
                self._conn.rollback()
                raise
            updated = self._conn.execute(
                "SELECT * FROM documents WHERE workspace_id = ? AND doc_id = ?",
                (workspace_id, doc_id),
            ).fetchone()
            return self._row_to_doc(updated, include_passages=True) if updated else None

    def rename_document(self, workspace_id: str, doc_id: str, new_filename: str) -> Optional[DocumentMetadata]:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM documents WHERE workspace_id = ? AND doc_id = ?",
                (workspace_id, doc_id),
            ).fetchone()
            if row is None:
                return None
            passages = json.loads(row["passages_json"])
            for p in passages:
                p["filename"] = new_filename
            self._conn.execute(
                "UPDATE documents SET filename = ?, passages_json = ? WHERE workspace_id = ? AND doc_id = ?",
                (new_filename, json.dumps(passages), workspace_id, doc_id),
            )
            self._conn.commit()
            updated = self._conn.execute(
                "SELECT * FROM documents WHERE workspace_id = ? AND doc_id = ?",
                (workspace_id, doc_id),
            ).fetchone()
            return self._row_to_doc(updated, include_passages=True) if updated else None

    def delete_document(self, workspace_id: str, doc_id: str) -> bool:
        with self._lock:
            row = self._conn.execute(
                "SELECT is_active FROM documents WHERE workspace_id = ? AND doc_id = ?",
                (workspace_id, doc_id),
            ).fetchone()
            if row is None:
                return False
            was_active = bool(row["is_active"])
            try:
                self._conn.execute(
                    "DELETE FROM flashcards WHERE workspace_id = ? AND doc_id = ?",
                    (workspace_id, doc_id),
                )
                self._conn.execute(
                    "DELETE FROM documents WHERE workspace_id = ? AND doc_id = ?",
                    (workspace_id, doc_id),
                )
                if was_active:
                    latest = self._conn.execute(
                        "SELECT doc_id FROM documents WHERE workspace_id = ? ORDER BY uploaded_at DESC LIMIT 1",
                        (workspace_id,),
                    ).fetchone()
                    if latest is not None:
                        self._conn.execute(
                            "UPDATE documents SET is_active = 1 WHERE workspace_id = ? AND doc_id = ?",
                            (workspace_id, latest["doc_id"]),
                        )
                self._conn.commit()
            except Exception:
                self._conn.rollback()
                raise
            return True

    # ---------- Conversations & Messages ----------

    def upsert_conversation(self, workspace_id: str, conv_id: str, title: str, doc_ids: list[str]) -> None:
        now = _utc_now()
        clean_title = " ".join(str(title or "Untitled Chat").split()).strip() or "Untitled Chat"
        with self._lock:
            existing = self._conn.execute(
                "SELECT conv_id FROM conversations WHERE conv_id = ? AND workspace_id = ?",
                (conv_id, workspace_id),
            ).fetchone()
            if existing is None:
                # Disambiguate identical titles across separate threads so Saved Threads remain distinct
                base_title = clean_title[:96]
                existing_titles = {
                    str(r["title"]).strip().lower()
                    for r in self._conn.execute(
                        "SELECT title FROM conversations WHERE workspace_id = ?",
                        (workspace_id,),
                    ).fetchall()
                }
                final_title = base_title
                if final_title.lower() in existing_titles:
                    doc_hint = ""
                    if doc_ids:
                        doc_row = self._conn.execute(
                            "SELECT filename FROM documents WHERE workspace_id = ? AND doc_id = ? LIMIT 1",
                            (workspace_id, doc_ids[0]),
                        ).fetchone()
                        if doc_row and doc_row["filename"]:
                            stem = str(doc_row["filename"]).rsplit(".", 1)[0][:24]
                            doc_hint = stem
                    suffix_idx = 2
                    while True:
                        candidate = (
                            f"{base_title[:76]} ({doc_hint} #{suffix_idx})"
                            if doc_hint
                            else f"{base_title[:84]} (#{suffix_idx})"
                        )
                        if candidate.lower() not in existing_titles:
                            final_title = candidate
                            break
                        suffix_idx += 1
                self._conn.execute(
                    """
                    INSERT INTO conversations (conv_id, workspace_id, title, doc_ids_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (conv_id, workspace_id, final_title[:120], json.dumps(doc_ids), now, now),
                )
            else:
                self._conn.execute(
                    """
                    UPDATE conversations SET doc_ids_json = ?, updated_at = ?
                    WHERE conv_id = ? AND workspace_id = ?
                    """,
                    (json.dumps(doc_ids), now, conv_id, workspace_id),
                )
            self._conn.commit()

    def list_recent_user_questions(
        self,
        workspace_id: str,
        *,
        doc_id: Optional[str] = None,
        limit: int = 30,
    ) -> list[str]:
        with self._lock:
            if doc_id:
                rows = self._conn.execute(
                    """
                    SELECT content FROM messages
                    WHERE workspace_id = ? AND role = 'user' AND (doc_id = ? OR doc_id IS NULL)
                    ORDER BY created_at DESC LIMIT ?
                    """,
                    (workspace_id, doc_id, limit),
                ).fetchall()
            else:
                rows = self._conn.execute(
                    """
                    SELECT content FROM messages
                    WHERE workspace_id = ? AND role = 'user'
                    ORDER BY created_at DESC LIMIT ?
                    """,
                    (workspace_id, limit),
                ).fetchall()
            return [str(r["content"]).strip() for r in rows if r["content"]]

    def save_message(
        self,
        *,
        msg_id: str,
        conv_id: str,
        workspace_id: str,
        role: str,
        content: str,
        doc_id: Optional[str],
        filename: Optional[str],
        grounded: bool = True,
        evidence_status: str = "supported",
        citations: Optional[list[dict[str, Any]]] = None,
        followups: Optional[list[str]] = None,
    ) -> None:
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO messages
                (msg_id, conv_id, workspace_id, role, content, doc_id, filename, grounded,
                 evidence_status, citations_json, followups_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    msg_id,
                    conv_id,
                    workspace_id,
                    role,
                    content,
                    doc_id,
                    filename,
                    1 if grounded else 0,
                    evidence_status,
                    json.dumps(citations or []),
                    json.dumps(followups or []),
                    _utc_now(),
                ),
            )
            self._conn.commit()

    def set_message_feedback(self, workspace_id: str, msg_id: str, feedback: Optional[str]) -> bool:
        with self._lock:
            cur = self._conn.execute(
                "UPDATE messages SET feedback = ? WHERE msg_id = ? AND workspace_id = ?",
                (feedback, msg_id, workspace_id),
            )
            self._conn.commit()
            return cur.rowcount > 0

    def list_conversations(self, workspace_id: str, limit: int = 25) -> list[dict[str, Any]]:
        rows = self._read_fetchall(
            """
            SELECT c.*, COUNT(m.msg_id) AS message_count
            FROM conversations c
            LEFT JOIN messages m ON c.conv_id = m.conv_id AND c.workspace_id = m.workspace_id
            WHERE c.workspace_id = ?
            GROUP BY c.conv_id
            ORDER BY c.updated_at DESC
            LIMIT ?
            """,
            (workspace_id, limit),
        )
        return [
            {
                "conv_id": r["conv_id"],
                "title": r["title"],
                "doc_ids": json.loads(r["doc_ids_json"]),
                "message_count": int(r["message_count"]),
                "created_at": r["created_at"],
                "updated_at": r["updated_at"],
            }
            for r in rows
        ]

    def get_conversation_messages(self, workspace_id: str, conv_id: str) -> list[dict[str, Any]]:
        rows = self._read_fetchall(
            """
            SELECT * FROM messages WHERE workspace_id = ? AND conv_id = ?
            ORDER BY created_at ASC
            """,
            (workspace_id, conv_id),
        )
        return [
            {
                "msg_id": r["msg_id"],
                "conv_id": r["conv_id"],
                "role": r["role"],
                "content": r["content"],
                "doc_id": r["doc_id"],
                "filename": r["filename"],
                "grounded": bool(r["grounded"]),
                "evidence_status": r["evidence_status"],
                "citations": json.loads(r["citations_json"]),
                "followups": json.loads(r["followups_json"]),
                "feedback": r["feedback"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]

    # ---------- Recovery Sessions ----------

    def save_recovery_session(
        self,
        *,
        session_id: str,
        workspace_id: str,
        topic: str,
        doc_ids: list[str],
        knowledge_level: str,
        duration_minutes: int,
        language: str,
        objective: str,
        plan: dict[str, Any],
        completed_steps: Optional[list[str]] = None,
    ) -> None:
        now = _utc_now()
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO recovery_sessions
                (session_id, workspace_id, topic, doc_ids_json, knowledge_level,
                 duration_minutes, language, objective, plan_json, completed_steps_json,
                 created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    workspace_id,
                    topic,
                    json.dumps(doc_ids),
                    knowledge_level,
                    duration_minutes,
                    language,
                    objective,
                    json.dumps(plan),
                    json.dumps(completed_steps or []),
                    now,
                    now,
                ),
            )
            self._conn.commit()

    def update_recovery_progress(self, workspace_id: str, session_id: str, completed_steps: list[str]) -> Optional[dict[str, Any]]:
        now = _utc_now()
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM recovery_sessions WHERE workspace_id = ? AND session_id = ?",
                (workspace_id, session_id),
            ).fetchone()
            if row is None:
                return None
            self._conn.execute(
                "UPDATE recovery_sessions SET completed_steps_json = ?, updated_at = ? WHERE workspace_id = ? AND session_id = ?",
                (json.dumps(completed_steps), now, workspace_id, session_id),
            )
            self._conn.commit()
            updated = self._conn.execute(
                "SELECT * FROM recovery_sessions WHERE workspace_id = ? AND session_id = ?",
                (workspace_id, session_id),
            ).fetchone()
            return self._row_to_recovery(updated) if updated else None

    def _row_to_recovery(self, r: sqlite3.Row) -> dict[str, Any]:
        plan = json.loads(r["plan_json"])
        plan["session_id"] = r["session_id"]
        plan["completed_steps"] = json.loads(r["completed_steps_json"])
        plan["created_at"] = r["created_at"]
        plan["updated_at"] = r["updated_at"]
        return plan

    def list_recovery_sessions(self, workspace_id: str) -> list[dict[str, Any]]:
        rows = self._read_fetchall(
            "SELECT * FROM recovery_sessions WHERE workspace_id = ? ORDER BY updated_at DESC",
            (workspace_id,),
        )
        return [self._row_to_recovery(r) for r in rows]

    # ---------- Quizzes & Attempts ----------

    def save_quiz(
        self,
        *,
        quiz_id: str,
        workspace_id: str,
        topic: str,
        difficulty: str,
        doc_ids: list[str],
        questions: list[dict[str, Any]],
    ) -> None:
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO quiz_store (quiz_id, workspace_id, topic, difficulty, doc_ids_json, questions_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (quiz_id, workspace_id, topic, difficulty, json.dumps(doc_ids), json.dumps(questions), _utc_now()),
            )
            self._conn.commit()

    def get_quiz(self, workspace_id: str, quiz_id: str) -> Optional[dict[str, Any]]:
        row = self._read_fetchone(
            "SELECT * FROM quiz_store WHERE workspace_id = ? AND quiz_id = ?",
            (workspace_id, quiz_id),
        )
        if row is None:
            return None
        return {
            "quiz_id": row["quiz_id"],
            "topic": row["topic"],
            "difficulty": row["difficulty"],
            "doc_ids": json.loads(row["doc_ids_json"]),
            "questions": json.loads(row["questions_json"]),
            "created_at": row["created_at"],
        }

    def save_quiz_attempt(
        self,
        *,
        attempt_id: str,
        quiz_id: str,
        workspace_id: str,
        topic: str,
        difficulty: str,
        score_pct: float,
        correct_count: int,
        total_count: int,
        results: list[dict[str, Any]],
    ) -> str:
        created_at = _utc_now()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO quiz_attempts
                (attempt_id, quiz_id, workspace_id, topic, difficulty, score_pct, correct_count, total_count, results_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    attempt_id,
                    quiz_id,
                    workspace_id,
                    topic,
                    difficulty,
                    score_pct,
                    correct_count,
                    total_count,
                    json.dumps(results),
                    created_at,
                ),
            )
            self._conn.commit()
        return created_at

    def list_quiz_attempts(self, workspace_id: str, limit: int = 30) -> list[dict[str, Any]]:
        rows = self._read_fetchall(
            "SELECT * FROM quiz_attempts WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?",
            (workspace_id, limit),
        )
        return [
            {
                "attempt_id": r["attempt_id"],
                "quiz_id": r["quiz_id"],
                "topic": r["topic"],
                "difficulty": r["difficulty"],
                "score_pct": float(r["score_pct"]),
                "correct_count": int(r["correct_count"]),
                "total_count": int(r["total_count"]),
                "results": json.loads(r["results_json"]),
                "created_at": r["created_at"],
            }
            for r in rows
        ]

    # ---------- Flashcards ----------

    def save_flashcards(self, workspace_id: str, cards: list[FlashcardItem]) -> None:
        now = _utc_now()
        with self._lock:
            for card in cards:
                self._conn.execute(
                    """
                    INSERT OR REPLACE INTO flashcards
                    (card_id, workspace_id, doc_id, topic, difficulty, front, back, citations_json,
                     interval_days, ease_factor, repetitions, next_review_at, last_reviewed_at, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        card.card_id,
                        workspace_id,
                        card.doc_id,
                        card.topic,
                        card.difficulty,
                        card.front,
                        card.back,
                        json.dumps([c.model_dump() for c in card.citations]),
                        card.interval_days,
                        card.ease_factor,
                        card.repetitions,
                        card.next_review_at,
                        card.last_reviewed_at,
                        now,
                    ),
                )
            self._conn.commit()

    def get_flashcard_counts(self, workspace_id: str) -> tuple[int, int]:
        row = self._read_fetchone(
            """
            SELECT COUNT(*) AS total,
                   COALESCE(SUM(CASE WHEN repetitions > 0 THEN 1 ELSE 0 END), 0) AS reviewed
            FROM flashcards WHERE workspace_id = ?
            """,
            (workspace_id,),
        )
        if row is None:
            return 0, 0
        return int(row["total"] or 0), int(row["reviewed"] or 0)

    def list_flashcards(self, workspace_id: str) -> list[FlashcardItem]:
        rows = self._read_fetchall(
            "SELECT * FROM flashcards WHERE workspace_id = ? ORDER BY next_review_at ASC",
            (workspace_id,),
        )
        return [
            FlashcardItem(
                card_id=r["card_id"],
                doc_id=r["doc_id"],
                topic=r["topic"],
                difficulty=r["difficulty"],
                front=r["front"],
                back=r["back"],
                citations=json.loads(r["citations_json"]),
                interval_days=int(r["interval_days"]),
                ease_factor=float(r["ease_factor"]),
                repetitions=int(r["repetitions"]),
                next_review_at=r["next_review_at"],
                last_reviewed_at=r["last_reviewed_at"],
            )
            for r in rows
        ]

    def get_flashcard(self, workspace_id: str, card_id: str) -> Optional[FlashcardItem]:
        r = self._read_fetchone(
            "SELECT * FROM flashcards WHERE workspace_id = ? AND card_id = ?",
            (workspace_id, card_id),
        )
        if r is None:
            return None
        return FlashcardItem(
            card_id=r["card_id"],
            doc_id=r["doc_id"],
            topic=r["topic"],
            difficulty=r["difficulty"],
            front=r["front"],
            back=r["back"],
            citations=json.loads(r["citations_json"]),
            interval_days=int(r["interval_days"]),
            ease_factor=float(r["ease_factor"]),
            repetitions=int(r["repetitions"]),
            next_review_at=r["next_review_at"],
            last_reviewed_at=r["last_reviewed_at"],
        )

    def update_flashcard_srs(
        self,
        workspace_id: str,
        card_id: str,
        interval_days: int,
        ease_factor: float,
        repetitions: int,
        next_review_at: str,
        last_reviewed_at: str,
    ) -> Optional[FlashcardItem]:
        with self._lock:
            self._conn.execute(
                """
                UPDATE flashcards
                SET interval_days = ?, ease_factor = ?, repetitions = ?, next_review_at = ?, last_reviewed_at = ?
                WHERE workspace_id = ? AND card_id = ?
                """,
                (interval_days, ease_factor, repetitions, next_review_at, last_reviewed_at, workspace_id, card_id),
            )
            self._conn.commit()
        return self.get_flashcard(workspace_id, card_id)

    # ---------- Study Events & Analytics ----------

    def record_event(
        self,
        *,
        event_id: str,
        workspace_id: str,
        event_type: str,
        topic: str,
        score: Optional[float] = None,
        metadata: Optional[dict[str, Any]] = None,
    ) -> None:
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO study_events (event_id, workspace_id, event_type, topic, score, metadata_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (event_id, workspace_id, event_type, topic, score, json.dumps(metadata or {}), _utc_now()),
            )
            self._conn.commit()

    def list_study_events(
        self,
        workspace_id: str,
        limit: int = 100,
        *,
        include_metadata: bool = True,
    ) -> list[dict[str, Any]]:
        if include_metadata:
            rows = self._read_fetchall(
                "SELECT * FROM study_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?",
                (workspace_id, limit),
            )
            return [
                {
                    "event_id": r["event_id"],
                    "event_type": r["event_type"],
                    "topic": r["topic"],
                    "score": r["score"],
                    "metadata": json.loads(r["metadata_json"]),
                    "created_at": r["created_at"],
                }
                for r in rows
            ]
        rows = self._read_fetchall(
            """
            SELECT event_id, event_type, topic, score, created_at
            FROM study_events WHERE workspace_id = ? ORDER BY created_at DESC LIMIT ?
            """,
            (workspace_id, limit),
        )
        return [
            {
                "event_id": r["event_id"],
                "event_type": r["event_type"],
                "topic": r["topic"],
                "score": r["score"],
                "metadata": {},
                "created_at": r["created_at"],
            }
            for r in rows
        ]
