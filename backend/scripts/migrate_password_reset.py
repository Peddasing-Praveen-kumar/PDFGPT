from __future__ import annotations

"""
Additive SQLite schema migration helper for PDFGPT password recovery.

Exact impact:
  - Creates table `auth_password_reset_tokens` (additive only; never modifies existing
    `auth_users`, `auth_sessions`, `workspace_owners`, or document/rag/quiz tables).
  - Adds foreign key `user_id -> auth_users(user_id) ON DELETE CASCADE`.
  - Creates unique index `idx_auth_pwd_reset_hash` on `token_hash` and
    `idx_auth_pwd_reset_user` on `user_id`.
  - Records version `2` in `auth_schema_version`.

Usage:
  Preview SQL without modifying the database:
    python scripts/migrate_password_reset.py --dry-run

  Apply explicitly after owner approval:
    python scripts/migrate_password_reset.py --apply --db data/workshop_ai.db
"""

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.auth import PASSWORD_RESET_MIGRATION_SQL, AuthService  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.storage import SQLiteStorage  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Apply additive auth_password_reset_tokens migration.")
    parser.add_argument("--db", default="", help="Path to SQLite DB (defaults to configured SQLITE_DB_PATH).")
    parser.add_argument("--apply", action="store_true", help="Explicit owner approval flag to mutate DB.")
    parser.add_argument("--dry-run", action="store_true", help="Print exact SQL DDL without writing DB.")
    args = parser.parse_args()

    cfg = get_settings()
    db_path = args.db.strip() or cfg.sqlite_path or str(BACKEND_DIR / "data" / "workshop_ai.db")

    print("=== PDFGPT Additive Migration: auth_password_reset_tokens ===")
    print(f"Target database: {db_path}")
    print("Impact: ADDITIVE ONLY (creates auth_password_reset_tokens + 2 indexes; zero row/table deletions).")
    print("\n--- DDL Preview ---")
    print(PASSWORD_RESET_MIGRATION_SQL.strip())

    if args.dry_run or not args.apply:
        print("\nDry run / approval not granted. Re-run with --apply to execute migration.")
        return 0

    storage = SQLiteStorage(db_path)
    try:
        auth = AuthService(storage=storage, apply_password_reset_migration=True)
        print(
            f"\nMigration complete. schema_version={auth.get_auth_schema_version()}, "
            f"password_reset_schema_ready={auth.password_reset_schema_ready}"
        )
    finally:
        storage.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
