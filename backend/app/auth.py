from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
import hashlib
import os
import re
import secrets
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .email_service import EmailDeliveryError, EmailDeliveryService
from .security import RateLimitExceededError, SlidingWindowRateLimiter
from .storage import SQLiteStorage

AUTH_BASE_SCHEMA_VERSION = 1
AUTH_SCHEMA_VERSION = 2
PASSWORD_RESET_TTL_MINUTES = 15
SESSION_COOKIE_NAME = "workshop_session"
CSRF_COOKIE_NAME = "workshop_csrf"
CSRF_HEADER_NAME = "x-csrf-token"

PASSWORD_RESET_MIGRATION_SQL = """
CREATE TABLE IF NOT EXISTS auth_password_reset_tokens (
    token_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    FOREIGN KEY (user_id) REFERENCES auth_users (user_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_pwd_reset_hash
    ON auth_password_reset_tokens (token_hash);
CREATE INDEX IF NOT EXISTS idx_auth_pwd_reset_user
    ON auth_password_reset_tokens (user_id);
"""

_EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]{1,64}@[A-Za-z0-9.\-]{1,180}\.[A-Za-z]{2,24}$")


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw.strip())
    except ValueError:
        return default


# OWASP-compliant Argon2id defaults tuned so simultaneous logins stay safely within
# a 512 MB container without OOM-killing under concurrency bursts.
_ARGON2_MEMORY_KIB = max(8192, min(65536, _env_int("AUTH_ARGON2_MEMORY_KIB", 12288)))
_ARGON2_TIME_COST = max(2, min(6, _env_int("AUTH_ARGON2_TIME_COST", 3)))
_ARGON2_PARALLELISM = max(1, min(4, _env_int("AUTH_ARGON2_PARALLELISM", 1)))
_HASH_CONCURRENCY_LIMIT = max(1, min(32, _env_int("AUTH_MAX_CONCURRENT_HASHES", 8)))
_HASH_SEMAPHORE = threading.BoundedSemaphore(_HASH_CONCURRENCY_LIMIT)
# Dedicated bounded executor isolates Argon2 bursts from FastAPI worker threads.
_HASH_EXECUTOR = ThreadPoolExecutor(max_workers=_HASH_CONCURRENCY_LIMIT, thread_name_prefix="argon2_worker")

_PASSWORD_HASHER = PasswordHasher(
    time_cost=_ARGON2_TIME_COST,
    memory_cost=_ARGON2_MEMORY_KIB,
    parallelism=_ARGON2_PARALLELISM,
    hash_len=32,
    salt_len=16,
)


def _hash_password_bounded(password: str) -> str:
    with _HASH_SEMAPHORE:
        return _PASSWORD_HASHER.hash(password)


def _verify_password_bounded(pw_hash: str, password: str) -> bool:
    with _HASH_SEMAPHORE:
        return _PASSWORD_HASHER.verify(pw_hash, password)


def _dummy_verify_safe(password: str) -> None:
    try:
        _verify_password_bounded(_DUMMY_PASSWORD_HASH, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        pass


# Constant-time fallback hash used to equalize timing when email lookup misses.
_DUMMY_PASSWORD_HASH = _hash_password_bounded("Workshop7_TimingGuard_!987654")


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_iso(dt: Optional[datetime] = None) -> str:
    return (dt or _utc_now()).isoformat()


def _parse_iso(ts: str) -> datetime:
    parsed = datetime.fromisoformat(ts)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _hash_session_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def normalize_email(email: str) -> str:
    return (email or "").strip().lower()


def validate_email(email: str) -> str:
    clean = normalize_email(email)
    if not clean or len(clean) > 254 or not _EMAIL_RE.match(clean):
        raise ValueError("Enter a valid email address.")
    return clean


def validate_password_strength(password: str) -> str:
    pw = password or ""
    if len(pw) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if len(pw) > 128:
        raise ValueError("Password must be at most 128 characters.")
    if not any(ch.isalpha() for ch in pw) or not any(ch.isdigit() for ch in pw):
        raise ValueError("Password must include at least one letter and one digit.")
    return pw


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    display_name: str = Field(default="", max_length=80)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)


class DemoLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)


class ClaimWorkspaceRequest(BaseModel):
    workspace_id: str = Field(..., min_length=2, max_length=64)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)


class ValidateResetTokenRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)


class CompletePasswordResetRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=256)
    new_password: str = Field(..., min_length=8, max_length=128)


class AuthError(Exception):
    def __init__(self, status_code: int, error_type: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_type = error_type
        self.message = message


class AuthService:
    """
    Additive, self-contained Argon2id authentication & workspace isolation layer.
    Reuses existing SQLite database connection without altering existing core RAG tables.
    """

    def __init__(
        self,
        storage: SQLiteStorage,
        *,
        auth_required: Optional[bool] = None,
        allow_demo_login: Optional[bool] = None,
        cookie_secure: Optional[bool] = None,
        cookie_samesite: Optional[str] = None,
        session_ttl_hours: Optional[int] = None,
        apply_password_reset_migration: Optional[bool] = None,
    ) -> None:
        self._storage = storage
        self._conn = storage._conn
        self._lock = getattr(storage, "_lock", threading.RLock())
        self._session_insert_count = 0
        self._apply_reset_migration_flag = apply_password_reset_migration
        self.password_reset_schema_ready: bool = False

        env_name = os.getenv("ENVIRONMENT", "").strip().lower()
        is_prod = env_name in ("prod", "production")

        self.auth_required: bool = (
            auth_required if auth_required is not None else _env_bool("AUTH_REQUIRED", False)
        )
        default_demo = (not is_prod) and (not self.auth_required)
        self.allow_demo_login: bool = (
            allow_demo_login if allow_demo_login is not None else _env_bool("AUTH_ALLOW_DEMO_LOGIN", default_demo)
        )
        # Never permit demo fallback in explicit production mode even if misconfigured.
        if is_prod and allow_demo_login is None:
            self.allow_demo_login = False

        self.cookie_secure: bool = (
            cookie_secure if cookie_secure is not None else _env_bool("AUTH_COOKIE_SECURE", is_prod)
        )
        samesite = (cookie_samesite or os.getenv("AUTH_COOKIE_SAMESITE", "lax")).strip().lower()
        if samesite not in ("lax", "strict", "none"):
            samesite = "lax"
        if samesite == "none" and not self.cookie_secure:
            samesite = "lax"
        self.cookie_samesite = samesite
        self.session_ttl_hours = max(1, min(720, session_ttl_hours or _env_int("AUTH_SESSION_TTL_HOURS", 72)))
        self._rate_limiter = SlidingWindowRateLimiter(
            max_requests_per_minute=max(5, _env_int("AUTH_RATE_LIMIT_RPM", 10))
        )

        self._migrate()
        if self.allow_demo_login:
            self._ensure_demo_accounts()

    def _migrate(self) -> None:
        with self._lock:
            cur = self._conn.cursor()
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS auth_schema_version (
                    version INTEGER NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS auth_users (
                    user_id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    display_name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    default_workspace_id TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'student',
                    is_demo INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS auth_sessions (
                    session_id TEXT PRIMARY KEY,
                    token_hash TEXT UNIQUE NOT NULL,
                    csrf_token TEXT NOT NULL,
                    user_id TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    revoked_at TEXT,
                    created_at TEXT NOT NULL
                )
                """
            )
            cur.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_auth_sessions_token
                ON auth_sessions (token_hash)
                """
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS workspace_owners (
                    workspace_id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    claimed_at TEXT NOT NULL
                )
                """
            )
            existing = cur.execute(
                "SELECT version FROM auth_schema_version ORDER BY rowid DESC LIMIT 1"
            ).fetchone()
            if existing is None or int(existing["version"]) < AUTH_BASE_SCHEMA_VERSION:
                cur.execute(
                    "INSERT INTO auth_schema_version (version, updated_at) VALUES (?, ?)",
                    (AUTH_BASE_SCHEMA_VERSION, _utc_iso()),
                )
            self._conn.commit()

            has_reset_tbl = (
                cur.execute(
                    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='auth_password_reset_tokens'"
                ).fetchone()
                is not None
            )
            db_path_low = str(getattr(self._storage, "db_path", ":memory:") or ":memory:").lower()
            is_disposable = (
                db_path_low == ":memory:"
                or "pytest" in db_path_low
                or "\\temp\\" in db_path_low
                or "/tmp/" in db_path_low
                or "\\scratch\\" in db_path_low
                or "/scratch/" in db_path_low
                or "_test" in db_path_low
            )
            explicit_apply = (
                self._apply_reset_migration_flag
                if self._apply_reset_migration_flag is not None
                else _env_bool("AUTH_APPLY_RESET_MIGRATION", False)
            )
            if has_reset_tbl:
                self.password_reset_schema_ready = True
            elif explicit_apply or is_disposable:
                self.apply_password_reset_migration()
            else:
                self.password_reset_schema_ready = False

    def apply_password_reset_migration(self) -> None:
        """Apply additive `auth_password_reset_tokens` table & indexes idempotently."""
        with self._lock:
            cur = self._conn.cursor()
            cur.execute("PRAGMA foreign_keys = ON;")
            cur.executescript(PASSWORD_RESET_MIGRATION_SQL)
            existing = cur.execute(
                "SELECT version FROM auth_schema_version ORDER BY rowid DESC LIMIT 1"
            ).fetchone()
            if existing is None or int(existing["version"]) < AUTH_SCHEMA_VERSION:
                cur.execute(
                    "INSERT INTO auth_schema_version (version, updated_at) VALUES (?, ?)",
                    (AUTH_SCHEMA_VERSION, _utc_iso()),
                )
            self._conn.commit()
            self.password_reset_schema_ready = True

    def get_auth_schema_version(self) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT version FROM auth_schema_version ORDER BY rowid DESC LIMIT 1"
            ).fetchone()
            return int(row["version"]) if row else 0

    def _ensure_demo_accounts(self) -> None:
        demo_specs = [
            (
                "usr_demo_aarav",
                "aarav@student.edu",
                "Aarav",
                "Workshop7!Aarav2026",
                "ws_demo_aarav",
            ),
            (
                "usr_demo_meera",
                "meera@student.edu",
                "Meera",
                "Workshop7!Meera2026",
                "ws_demo_meera",
            ),
        ]
        now = _utc_iso()
        with self._lock:
            for user_id, email, display_name, pw, ws_id in demo_specs:
                row = self._conn.execute(
                    "SELECT user_id FROM auth_users WHERE email = ?",
                    (email,),
                ).fetchone()
                if row is None:
                    pw_hash = _hash_password_bounded(pw)
                    self._conn.execute(
                        """
                        INSERT INTO auth_users (
                            user_id, email, display_name, password_hash,
                            default_workspace_id, role, is_demo, created_at
                        ) VALUES (?, ?, ?, ?, ?, 'student', 1, ?)
                        """,
                        (user_id, email, display_name, pw_hash, ws_id, now),
                    )
                    self._conn.execute(
                        """
                        INSERT OR IGNORE INTO workspace_owners (workspace_id, user_id, claimed_at)
                        VALUES (?, ?, ?)
                        """,
                        (ws_id, user_id, now),
                    )
            self._conn.commit()

    def list_demo_accounts(self) -> list[dict[str, str]]:
        if not self.allow_demo_login:
            return []
        with self._lock:
            rows = self._conn.execute(
                "SELECT email, display_name FROM auth_users WHERE is_demo = 1 ORDER BY email ASC"
            ).fetchall()
            return [{"email": r["email"], "display_name": r["display_name"]} for r in rows]

    def check_auth_rate_limit(self, key: str) -> None:
        try:
            self._rate_limiter.check(key)
        except RateLimitExceededError as exc:
            raise AuthError(429, "auth_rate_limited", str(exc)) from exc

    def _public_user_dict(self, row: Any) -> dict[str, Any]:
        return {
            "user_id": row["user_id"],
            "email": row["email"],
            "display_name": row["display_name"],
            "default_workspace_id": row["default_workspace_id"],
            "role": row["role"],
            "is_demo": bool(row["is_demo"]),
        }

    def _insert_registered_user(self, *, clean_email: str, clean_name: str, pw_hash: str) -> dict[str, Any]:
        user_id = f"usr_{secrets.token_hex(8)}"
        # Isolated fresh private workspace; never inherits existing unassigned documents.
        default_ws = f"ws_u_{secrets.token_hex(6)}"
        now = _utc_iso()

        with self._lock:
            existing = self._conn.execute(
                "SELECT user_id FROM auth_users WHERE email = ?",
                (clean_email,),
            ).fetchone()
            if existing is not None:
                raise AuthError(409, "email_exists", "An account with this email already exists.")
            self._conn.execute(
                """
                INSERT INTO auth_users (
                    user_id, email, display_name, password_hash,
                    default_workspace_id, role, is_demo, created_at
                ) VALUES (?, ?, ?, ?, ?, 'student', 0, ?)
                """,
                (user_id, clean_email, clean_name, pw_hash, default_ws, now),
            )
            self._conn.execute(
                """
                INSERT INTO workspace_owners (workspace_id, user_id, claimed_at)
                VALUES (?, ?, ?)
                """,
                (default_ws, user_id, now),
            )
            self._conn.commit()
            row = self._conn.execute(
                "SELECT * FROM auth_users WHERE user_id = ?",
                (user_id,),
            ).fetchone()
            return self._public_user_dict(row)

    def register_user(self, *, email: str, password: str, display_name: str = "") -> dict[str, Any]:
        try:
            clean_email = validate_email(email)
            validate_password_strength(password)
        except ValueError as exc:
            raise AuthError(400, "invalid_credentials_input", str(exc)) from exc

        clean_name = (display_name or "").strip()[:80]
        if not clean_name:
            clean_name = clean_email.split("@", 1)[0].replace(".", " ").title()[:40] or "Student"

        pw_hash = _hash_password_bounded(password)
        return self._insert_registered_user(clean_email=clean_email, clean_name=clean_name, pw_hash=pw_hash)

    async def async_register_user(self, *, email: str, password: str, display_name: str = "") -> dict[str, Any]:
        try:
            clean_email = validate_email(email)
            validate_password_strength(password)
        except ValueError as exc:
            raise AuthError(400, "invalid_credentials_input", str(exc)) from exc

        clean_name = (display_name or "").strip()[:80]
        if not clean_name:
            clean_name = clean_email.split("@", 1)[0].replace(".", " ").title()[:40] or "Student"

        loop = asyncio.get_running_loop()
        pw_hash = await loop.run_in_executor(_HASH_EXECUTOR, _hash_password_bounded, password)
        return await asyncio.to_thread(
            self._insert_registered_user,
            clean_email=clean_email,
            clean_name=clean_name,
            pw_hash=pw_hash,
        )

    def _lookup_user_for_login(self, clean_email: str) -> Any:
        reader_fn = getattr(self._storage, "_read_fetchone", None)
        if reader_fn is not None:
            return reader_fn("SELECT * FROM auth_users WHERE email = ?", (clean_email,))
        with self._lock:
            return self._conn.execute(
                "SELECT * FROM auth_users WHERE email = ?",
                (clean_email,),
            ).fetchone()

    def _update_user_password_hash(self, user_id: str, new_hash: str) -> None:
        with self._lock:
            self._conn.execute(
                "UPDATE auth_users SET password_hash = ? WHERE user_id = ?",
                (new_hash, user_id),
            )
            self._conn.commit()

    def authenticate_password(self, *, email: str, password: str) -> dict[str, Any]:
        clean_email = normalize_email(email)
        pw = password or ""
        if not clean_email or not pw:
            raise AuthError(401, "invalid_credentials", "Invalid email or password.")

        row = self._lookup_user_for_login(clean_email)
        if row is None:
            _dummy_verify_safe(pw)
            raise AuthError(401, "invalid_credentials", "Invalid email or password.")

        # Production mode refuses demo accounts on password login too when demo is disabled.
        if bool(row["is_demo"]) and not self.allow_demo_login:
            raise AuthError(403, "demo_disabled", "Demo accounts are disabled in this environment.")

        try:
            _verify_password_bounded(row["password_hash"], pw)
        except (VerifyMismatchError, VerificationError, InvalidHashError) as exc:
            raise AuthError(401, "invalid_credentials", "Invalid email or password.") from exc

        if _PASSWORD_HASHER.check_needs_rehash(row["password_hash"]):
            new_hash = _hash_password_bounded(pw)
            self._update_user_password_hash(row["user_id"], new_hash)

        return self._public_user_dict(row)

    async def async_authenticate_password(self, *, email: str, password: str) -> dict[str, Any]:
        clean_email = normalize_email(email)
        pw = password or ""
        if not clean_email or not pw:
            raise AuthError(401, "invalid_credentials", "Invalid email or password.")

        row = await asyncio.to_thread(self._lookup_user_for_login, clean_email)
        loop = asyncio.get_running_loop()
        if row is None:
            await loop.run_in_executor(_HASH_EXECUTOR, _dummy_verify_safe, pw)
            raise AuthError(401, "invalid_credentials", "Invalid email or password.")

        if bool(row["is_demo"]) and not self.allow_demo_login:
            raise AuthError(403, "demo_disabled", "Demo accounts are disabled in this environment.")

        try:
            await loop.run_in_executor(_HASH_EXECUTOR, _verify_password_bounded, row["password_hash"], pw)
        except (VerifyMismatchError, VerificationError, InvalidHashError) as exc:
            raise AuthError(401, "invalid_credentials", "Invalid email or password.") from exc

        if _PASSWORD_HASHER.check_needs_rehash(row["password_hash"]):
            new_hash = await loop.run_in_executor(_HASH_EXECUTOR, _hash_password_bounded, pw)
            await asyncio.to_thread(self._update_user_password_hash, row["user_id"], new_hash)

        return self._public_user_dict(row)

    def authenticate_demo(self, *, email: str) -> dict[str, Any]:
        if not self.allow_demo_login:
            raise AuthError(403, "demo_disabled", "Demo quick-sign-in is disabled in production mode.")
        clean_email = normalize_email(email)
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM auth_users WHERE email = ? AND is_demo = 1",
                (clean_email,),
            ).fetchone()
        if row is None:
            raise AuthError(404, "demo_account_not_found", "Requested demo student account was not found.")
        return self._public_user_dict(row)

    def create_session(self, user_id: str) -> dict[str, Any]:
        raw_token = secrets.token_urlsafe(32)
        csrf_token = secrets.token_urlsafe(24)
        session_id = f"sess_{secrets.token_hex(8)}"
        token_hash = _hash_session_token(raw_token)
        now = _utc_now()
        expires = now + timedelta(hours=self.session_ttl_hours)

        with self._lock:
            self._conn.execute(
                """
                INSERT INTO auth_sessions (
                    session_id, token_hash, csrf_token, user_id, expires_at, revoked_at, created_at
                ) VALUES (?, ?, ?, ?, ?, NULL, ?)
                """,
                (session_id, token_hash, csrf_token, user_id, _utc_iso(expires), _utc_iso(now)),
            )
            self._session_insert_count += 1
            if self._session_insert_count % 200 == 0:
                cutoff = _utc_iso(now - timedelta(hours=24))
                self._conn.execute(
                    "DELETE FROM auth_sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)",
                    (cutoff, cutoff),
                )
            self._conn.commit()

        return {
            "session_id": session_id,
            "session_token": raw_token,
            "csrf_token": csrf_token,
            "expires_at": _utc_iso(expires),
        }

    def prune_expired_tokens(self) -> int:
        cutoff = _utc_iso(_utc_now() - timedelta(hours=24))
        total = 0
        with self._lock:
            c1 = self._conn.execute(
                "DELETE FROM auth_sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)",
                (cutoff, cutoff),
            )
            total += int(c1.rowcount or 0)
            if self.password_reset_schema_ready:
                c2 = self._conn.execute(
                    "DELETE FROM auth_password_reset_tokens WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)",
                    (cutoff, cutoff),
                )
                total += int(c2.rowcount or 0)
            self._conn.commit()
        return total

    def set_session_cookies(self, response: Response, session: dict[str, Any]) -> None:
        max_age = self.session_ttl_hours * 3600
        response.set_cookie(
            key=SESSION_COOKIE_NAME,
            value=session["session_token"],
            max_age=max_age,
            httponly=True,
            secure=self.cookie_secure,
            samesite=self.cookie_samesite,
            path="/",
        )
        response.set_cookie(
            key=CSRF_COOKIE_NAME,
            value=session["csrf_token"],
            max_age=max_age,
            httponly=False,
            secure=self.cookie_secure,
            samesite=self.cookie_samesite,
            path="/",
        )

    def clear_session_cookies(self, response: Response) -> None:
        response.delete_cookie(key=SESSION_COOKIE_NAME, path="/", samesite=self.cookie_samesite)
        response.delete_cookie(key=CSRF_COOKIE_NAME, path="/", samesite=self.cookie_samesite)

    def _extract_raw_token(self, request: Request) -> tuple[Optional[str], bool]:
        auth_hdr = (request.headers.get("Authorization") or "").strip()
        if auth_hdr.lower().startswith("bearer "):
            tok = auth_hdr[7:].strip()
            if tok:
                return tok, False
        cookie_tok = (request.cookies.get(SESSION_COOKIE_NAME) or "").strip()
        if cookie_tok:
            return cookie_tok, True
        return None, False

    def validate_session(
        self,
        request: Request,
        *,
        enforce_csrf_on_mutation: bool = True,
    ) -> Optional[dict[str, Any]]:
        raw_token, via_cookie = self._extract_raw_token(request)
        if not raw_token:
            return None

        token_hash = _hash_session_token(raw_token)
        sql = """
            SELECT s.session_id, s.csrf_token, s.expires_at, s.revoked_at,
                   u.user_id, u.email, u.display_name, u.default_workspace_id, u.role, u.is_demo
            FROM auth_sessions s
            JOIN auth_users u ON u.user_id = s.user_id
            WHERE s.token_hash = ?
        """
        reader_fn = getattr(self._storage, "_read_fetchone", None)
        if reader_fn is not None:
            row = reader_fn(sql, (token_hash,))
        else:
            with self._lock:
                row = self._conn.execute(sql, (token_hash,)).fetchone()

        if row is None or row["revoked_at"] is not None:
            raise AuthError(401, "invalid_session", "Your sign-in session is invalid or has ended.")

        if _parse_iso(row["expires_at"]) <= _utc_now():
            with self._lock:
                self._conn.execute(
                    "UPDATE auth_sessions SET revoked_at = ? WHERE session_id = ?",
                    (_utc_iso(), row["session_id"]),
                )
                self._conn.commit()
            raise AuthError(401, "session_expired", "Your sign-in session expired. Please sign in again.")

        if via_cookie and enforce_csrf_on_mutation and request.method.upper() in ("POST", "PUT", "PATCH", "DELETE"):
            header_csrf = (request.headers.get(CSRF_HEADER_NAME) or "").strip()
            if not header_csrf or not secrets.compare_digest(header_csrf, row["csrf_token"]):
                raise AuthError(403, "csrf_failed", "Security verification failed (CSRF token missing or invalid).")

        return {
            "session_id": row["session_id"],
            "csrf_token": row["csrf_token"],
            "expires_at": row["expires_at"],
            "user": self._public_user_dict(row),
        }

    def revoke_session(self, request: Request) -> bool:
        raw_token, _ = self._extract_raw_token(request)
        if not raw_token:
            return False
        token_hash = _hash_session_token(raw_token)
        with self._lock:
            res = self._conn.execute(
                "UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL",
                (_utc_iso(), token_hash),
            )
            self._conn.commit()
            return res.rowcount > 0

    def request_password_reset(
        self,
        *,
        email: str,
        email_service: EmailDeliveryService,
    ) -> dict[str, Any]:
        """
        Issue a single-use 15-minute password reset token when configured and migrated.
        Never reveals whether an email address exists (`accepted: True` generic response).
        """
        if not self.password_reset_schema_ready:
            raise AuthError(
                503,
                "password_reset_migration_required",
                "Password reset is unavailable until the additive auth_password_reset_tokens database migration is approved and applied.",
            )
        if not email_service.is_configured():
            raise AuthError(
                503,
                "email_delivery_unconfigured",
                "Password reset email service is not enabled on this server yet.",
            )

        clean_email = normalize_email(email)
        generic_ack = {
            "accepted": True,
            "message": "If an account matches that email, password reset instructions have been sent.",
        }
        # Constant timing work on every request regardless of account existence.
        _ = _hash_session_token(secrets.token_urlsafe(32))
        if not clean_email or "@" not in clean_email:
            return generic_ack

        with self._lock:
            user_row = self._conn.execute(
                "SELECT user_id, email, display_name, is_demo FROM auth_users WHERE email = ?",
                (clean_email,),
            ).fetchone()

            if user_row is None or (bool(user_row["is_demo"]) and not self.allow_demo_login):
                return generic_ack

            raw_token = secrets.token_urlsafe(32)
            token_hash = _hash_session_token(raw_token)
            token_id = f"prt_{secrets.token_hex(8)}"
            now = _utc_now()
            now_iso = _utc_iso(now)
            expires_iso = _utc_iso(now + timedelta(minutes=PASSWORD_RESET_TTL_MINUTES))

            self._conn.execute("PRAGMA foreign_keys = ON;")
            self._conn.execute(
                "UPDATE auth_password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
                (now_iso, user_row["user_id"]),
            )
            self._conn.execute(
                """
                INSERT INTO auth_password_reset_tokens (
                    token_id, user_id, token_hash, created_at, expires_at, used_at
                ) VALUES (?, ?, ?, ?, ?, NULL)
                """,
                (token_id, user_row["user_id"], token_hash, now_iso, expires_iso),
            )
            self._conn.commit()
            target_email = user_row["email"]
            target_name = user_row["display_name"]

        try:
            email_service.send_password_reset(
                to_email=target_email,
                display_name=target_name,
                raw_token=raw_token,
                ttl_minutes=PASSWORD_RESET_TTL_MINUTES,
            )
        except EmailDeliveryError:
            with self._lock:
                self._conn.execute(
                    "UPDATE auth_password_reset_tokens SET used_at = ? WHERE token_id = ? AND used_at IS NULL",
                    (_utc_iso(), token_id),
                )
                self._conn.commit()
            raise AuthError(
                503,
                "email_delivery_failed",
                "Could not deliver password reset email. Verify SMTP configuration and retry.",
            )

        return generic_ack

    def validate_password_reset_token(self, raw_token: str) -> dict[str, Any]:
        if not self.password_reset_schema_ready:
            raise AuthError(
                503,
                "password_reset_migration_required",
                "Password reset is unavailable until the database migration is applied.",
            )
        tok = (raw_token or "").strip()
        if len(tok) < 16:
            raise AuthError(
                400,
                "invalid_or_expired_reset_token",
                "This password reset link is invalid or has expired.",
            )
        token_hash = _hash_session_token(tok)
        with self._lock:
            row = self._conn.execute(
                """
                SELECT token_id, user_id, expires_at, used_at
                FROM auth_password_reset_tokens
                WHERE token_hash = ?
                """,
                (token_hash,),
            ).fetchone()
        if row is None or row["used_at"] is not None or _parse_iso(row["expires_at"]) <= _utc_now():
            raise AuthError(
                400,
                "invalid_or_expired_reset_token",
                "This password reset link is invalid or has expired.",
            )
        return {"valid": True, "expires_at": row["expires_at"]}

    def _apply_password_reset_with_hash(self, *, tok: str, new_pw_hash: str) -> dict[str, Any]:
        token_hash = _hash_session_token(tok)
        now = _utc_now()
        now_iso = _utc_iso(now)

        with self._lock:
            self._conn.execute("PRAGMA foreign_keys = ON;")
            row = self._conn.execute(
                """
                SELECT token_id, user_id, expires_at, used_at
                FROM auth_password_reset_tokens
                WHERE token_hash = ?
                """,
                (token_hash,),
            ).fetchone()
            if row is None or row["used_at"] is not None or _parse_iso(row["expires_at"]) <= now:
                raise AuthError(
                    400,
                    "invalid_or_expired_reset_token",
                    "This password reset link is invalid or has expired.",
                )

            cur = self._conn.execute(
                """
                UPDATE auth_password_reset_tokens
                SET used_at = ?
                WHERE token_id = ? AND used_at IS NULL
                """,
                (now_iso, row["token_id"]),
            )
            if cur.rowcount != 1:
                self._conn.rollback()
                raise AuthError(
                    400,
                    "invalid_or_expired_reset_token",
                    "This password reset link has already been used.",
                )

            # Invalidate any other outstanding reset tokens for this account.
            self._conn.execute(
                """
                UPDATE auth_password_reset_tokens
                SET used_at = ?
                WHERE user_id = ? AND used_at IS NULL
                """,
                (now_iso, row["user_id"]),
            )
            # Update Argon2id password hash.
            self._conn.execute(
                "UPDATE auth_users SET password_hash = ? WHERE user_id = ?",
                (new_pw_hash, row["user_id"]),
            )
            # Invalidate all active sessions for this user across devices.
            self._conn.execute(
                """
                UPDATE auth_sessions
                SET revoked_at = ?
                WHERE user_id = ? AND revoked_at IS NULL
                """,
                (now_iso, row["user_id"]),
            )
            self._conn.commit()

        return {
            "reset": True,
            "message": "Your password has been reset. Please sign in with your new password.",
        }

    def complete_password_reset(self, *, raw_token: str, new_password: str) -> dict[str, Any]:
        if not self.password_reset_schema_ready:
            raise AuthError(
                503,
                "password_reset_migration_required",
                "Password reset is unavailable until the database migration is applied.",
            )
        try:
            validate_password_strength(new_password)
        except ValueError as exc:
            raise AuthError(400, "invalid_credentials_input", str(exc)) from exc

        tok = (raw_token or "").strip()
        if len(tok) < 16:
            raise AuthError(
                400,
                "invalid_or_expired_reset_token",
                "This password reset link is invalid or has expired.",
            )

        new_pw_hash = _hash_password_bounded(new_password)
        return self._apply_password_reset_with_hash(tok=tok, new_pw_hash=new_pw_hash)

    async def async_complete_password_reset(self, *, raw_token: str, new_password: str) -> dict[str, Any]:
        if not self.password_reset_schema_ready:
            raise AuthError(
                503,
                "password_reset_migration_required",
                "Password reset is unavailable until the database migration is applied.",
            )
        try:
            validate_password_strength(new_password)
        except ValueError as exc:
            raise AuthError(400, "invalid_credentials_input", str(exc)) from exc

        tok = (raw_token or "").strip()
        if len(tok) < 16:
            raise AuthError(
                400,
                "invalid_or_expired_reset_token",
                "This password reset link is invalid or has expired.",
            )

        loop = asyncio.get_running_loop()
        new_pw_hash = await loop.run_in_executor(_HASH_EXECUTOR, _hash_password_bounded, new_password)
        return await asyncio.to_thread(self._apply_password_reset_with_hash, tok=tok, new_pw_hash=new_pw_hash)

    def get_workspace_owner(self, workspace_id: str) -> Optional[str]:
        reader_fn = getattr(self._storage, "_read_fetchone", None)
        if reader_fn is not None:
            row = reader_fn(
                "SELECT user_id FROM workspace_owners WHERE workspace_id = ?",
                (workspace_id,),
            )
            return row["user_id"] if row else None
        with self._lock:
            row = self._conn.execute(
                "SELECT user_id FROM workspace_owners WHERE workspace_id = ?",
                (workspace_id,),
            ).fetchone()
            return row["user_id"] if row else None

    def list_user_workspaces(self, user_id: str) -> list[str]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT workspace_id FROM workspace_owners WHERE user_id = ? ORDER BY claimed_at ASC",
                (user_id,),
            ).fetchall()
            return [r["workspace_id"] for r in rows]

    def claim_workspace(self, *, user_id: str, workspace_id: str) -> str:
        clean_ws = (workspace_id or "").strip()
        if not clean_ws:
            raise AuthError(400, "invalid_workspace", "Workspace ID is required.")
        with self._lock:
            existing = self._conn.execute(
                "SELECT user_id FROM workspace_owners WHERE workspace_id = ?",
                (clean_ws,),
            ).fetchone()
            if existing is not None:
                if existing["user_id"] == user_id:
                    return clean_ws
                raise AuthError(403, "workspace_already_owned", "This workspace belongs to another student account.")
            self._conn.execute(
                "INSERT INTO workspace_owners (workspace_id, user_id, claimed_at) VALUES (?, ?, ?)",
                (clean_ws, user_id, _utc_iso()),
            )
            self._conn.commit()
        return clean_ws

    def authorize_workspace(
        self,
        request: Request,
        requested_workspace_id: Optional[str],
    ) -> tuple[str, Optional[dict[str, Any]]]:
        """
        Enforce strict server-side student isolation:
        - Invalid/expired session token -> 401 always.
        - Owned workspace -> caller MUST be authenticated owner (401 if anon, 403 if wrong student).
        - Unowned workspace while authenticated -> allowed ONLY if it is user's default_workspace_id;
          existing unowned local workspaces (like ws_zldo5vp9) are NEVER implicitly exposed to other users (403).
        - If auth_required=True -> unauthenticated callers are blocked with 401.
        """
        session_info = self.validate_session(request, enforce_csrf_on_mutation=True)
        user = session_info["user"] if session_info else None
        raw_req = (requested_workspace_id or "").strip()

        if user is not None:
            ws_id = raw_req or user["default_workspace_id"]
            owner = self.get_workspace_owner(ws_id)
            if owner is not None:
                if owner != user["user_id"]:
                    raise AuthError(
                        403,
                        "workspace_forbidden",
                        "You do not have permission to access another student's workspace.",
                    )
                return ws_id, user
            if ws_id == user["default_workspace_id"]:
                return ws_id, user
            # Unowned local workspaces cannot be accessed by another authenticated student without explicit migration.
            raise AuthError(
                403,
                "workspace_unclaimed",
                "Workspace access denied. Use your personal workspace or claim your local workspace explicitly.",
            )

        # Caller is unauthenticated.
        if self.auth_required:
            raise AuthError(401, "authentication_required", "Sign in to access this workspace.")

        ws_id = raw_req or "default"
        owner = self.get_workspace_owner(ws_id)
        if owner is not None:
            raise AuthError(401, "authentication_required", "This workspace is protected. Please sign in to access it.")
        return ws_id, None


def auth_error_response(exc: AuthError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error_type": exc.error_type, "message": exc.message},
    )
