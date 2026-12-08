from __future__ import annotations

import asyncio
import email as py_email
import email.policy as py_email_policy
import hashlib
import re
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient

from app.auth import AUTH_BASE_SCHEMA_VERSION, AUTH_SCHEMA_VERSION, AuthService, SESSION_COOKIE_NAME
from app.email_service import EmailDeliveryService
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore
from tests.conftest import DeterministicTestEmbedder


def _make_recovery_env(tmp_path: Path, *, sink=None, allow_demo: bool = False):
    db_file = str(tmp_path / "recovery_test.db")
    db = SQLiteStorage(db_file)
    embedder = DeterministicTestEmbedder()
    store = ActiveNoteStore(embedder=embedder, storage=db)
    auth = AuthService(
        storage=db,
        auth_required=True,
        allow_demo_login=allow_demo,
        cookie_secure=False,
    )
    mailer = EmailDeliveryService(
        app_public_origin="https://pdfgpt.example.edu",
        sink=sink,
    )
    app = create_app(store=store, storage=db, auth_service=auth, email_service=mailer)
    return TestClient(app), db, auth, mailer


def test_persistent_db_migration_requires_explicit_approval(tmp_path: Path):
    """
    Verify persistent DBs without `_test`/`temp` naming or explicit approval flag
    keep existing v1 auth schema untouched until explicit approval is granted.
    """
    # Create a path not matching temp/pytest keywords inside scratch or mocked db_path
    persistent_db = SQLiteStorage(":memory:")
    persistent_db.db_path = str(Path("backend/data/production_mock.db"))

    # Simulate pre-existing schema v1 database without auth_password_reset_tokens
    auth_v1 = AuthService(storage=persistent_db, auth_required=True, allow_demo_login=False)
    assert auth_v1.password_reset_schema_ready is False
    assert auth_v1.get_auth_schema_version() == AUTH_BASE_SCHEMA_VERSION

    mailer = EmailDeliveryService(app_public_origin="https://pdfgpt.example.edu", sink=lambda _m: None)
    app = create_app(
        store=ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=persistent_db),
        storage=persistent_db,
        auth_service=auth_v1,
        email_service=mailer,
    )
    client = TestClient(app)

    # Without migration applied, forgot-password returns explicit 503 instead of auto-migrating
    unmigrated = client.post("/api/auth/forgot-password", json={"email": "nobody@uni.edu"})
    assert unmigrated.status_code == 503
    assert unmigrated.json()["error_type"] == "password_reset_migration_required"

    # Explicit owner approval applies additive migration cleanly
    auth_v1.apply_password_reset_migration()
    assert auth_v1.password_reset_schema_ready is True
    assert auth_v1.get_auth_schema_version() == AUTH_SCHEMA_VERSION

    tbl = persistent_db._conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='auth_password_reset_tokens'"
    ).fetchone()
    assert tbl is not None
    persistent_db.close()


def test_unconfigured_smtp_fails_cleanly_without_fake_email(tmp_path: Path):
    client, db, _auth, _mailer = _make_recovery_env(tmp_path, sink=None)
    resp = client.post("/api/auth/forgot-password", json={"email": "student@uni.edu"})
    assert resp.status_code == 503
    assert resp.json()["error_type"] == "email_delivery_unconfigured"
    db.close()


def test_password_reset_end_to_end_security_invariants(tmp_path: Path):
    sent_messages: list[dict] = []
    client, db, _auth, _mailer = _make_recovery_env(tmp_path, sink=sent_messages.append)

    # 1. Register user and retain initial session cookie
    reg = client.post(
        "/api/auth/register",
        json={"email": "ananya@uni.edu", "password": "OldPassword123", "display_name": "Ananya"},
    )
    assert reg.status_code == 200
    old_cookie = client.cookies.get(SESSION_COOKIE_NAME)
    assert old_cookie
    assert client.get("/api/documents").status_code == 200

    # Clear client cookies for public unauthenticated forgot-password request
    unauth_client = TestClient(client.app)

    # 2. Unknown email -> identical generic 200 ack + zero email sent (anti-enumeration)
    miss = unauth_client.post(
        "/api/auth/forgot-password",
        headers={"Host": "evil.attacker.com", "X-Forwarded-Host": "evil.attacker.com"},
        json={"email": "unknown_person@uni.edu"},
    )
    assert miss.status_code == 200
    assert miss.json()["accepted"] is True
    assert len(sent_messages) == 0

    # 3. Known email -> identical generic 200 ack + first email dispatched using trusted origin only
    hit1 = unauth_client.post(
        "/api/auth/forgot-password",
        headers={"Host": "evil.attacker.com", "X-Forwarded-Host": "evil.attacker.com"},
        json={"email": "Ananya@UNI.edu"},
    )
    assert hit1.status_code == 200
    assert hit1.json() == miss.json()
    assert len(sent_messages) == 1
    assert sent_messages[0]["to"] == "ananya@uni.edu"

    link1 = sent_messages[0]["reset_link"]
    assert link1.startswith("https://pdfgpt.example.edu/?reset_token=")
    assert "evil.attacker.com" not in link1
    tok1 = parse_qs(urlparse(link1).query)["reset_token"][0]
    assert len(tok1) >= 32

    # 4. DB stores SHA-256 hash only, never plaintext token
    rows = db._conn.execute("SELECT token_hash, expires_at, used_at FROM auth_password_reset_tokens").fetchall()
    assert len(rows) == 1
    assert rows[0]["token_hash"] == hashlib.sha256(tok1.encode("utf-8")).hexdigest()
    assert rows[0]["token_hash"] != tok1
    assert rows[0]["used_at"] is None

    # 5. Request second token -> invalidates prior unused token tok1 immediately
    hit2 = unauth_client.post("/api/auth/forgot-password", json={"email": "ananya@uni.edu"})
    assert hit2.status_code == 200
    assert len(sent_messages) == 2
    tok2 = parse_qs(urlparse(sent_messages[1]["reset_link"]).query)["reset_token"][0]
    assert tok2 != tok1

    val_old = unauth_client.post("/api/auth/reset-password/validate", json={"token": tok1})
    assert val_old.status_code == 400
    val_new = unauth_client.post("/api/auth/reset-password/validate", json={"token": tok2})
    assert val_new.status_code == 200
    assert val_new.json()["valid"] is True

    # 6. Weak password rejected cleanly WITHOUT invalidating tok2
    weak = unauth_client.post(
        "/api/auth/reset-password",
        json={"token": tok2, "new_password": "onlyletters"},
    )
    assert weak.status_code in (400, 422)
    assert unauth_client.post("/api/auth/reset-password/validate", json={"token": tok2}).status_code == 200

    # 7. Complete password reset succeeds
    ok_reset = unauth_client.post(
        "/api/auth/reset-password",
        json={"token": tok2, "new_password": "NewStrongPassword77"},
    )
    assert ok_reset.status_code == 200
    assert ok_reset.json()["reset"] is True

    # 8. Single-use enforcement: replay of tok2 fails cleanly
    replay_tok2 = unauth_client.post(
        "/api/auth/reset-password",
        json={"token": tok2, "new_password": "AnotherPassword88"},
    )
    assert replay_tok2.status_code == 400
    assert unauth_client.post("/api/auth/reset-password/validate", json={"token": tok2}).status_code == 400

    # 9. Active session cookie issued BEFORE password reset is revoked
    replayed_session = client.get("/api/documents")
    assert replayed_session.status_code == 401

    # 10. Old password rejected; new password authenticates cleanly
    old_login = unauth_client.post(
        "/api/auth/login",
        json={"email": "ananya@uni.edu", "password": "OldPassword123"},
    )
    assert old_login.status_code == 401
    new_login = unauth_client.post(
        "/api/auth/login",
        json={"email": "ananya@uni.edu", "password": "NewStrongPassword77"},
    )
    assert new_login.status_code == 200
    assert new_login.json()["authenticated"] is True
    db.close()


def test_expired_reset_token_and_rate_limiting(tmp_path: Path):
    sent: list[dict] = []
    client, db, _auth, _mailer = _make_recovery_env(tmp_path, sink=sent.append)
    client.post(
        "/api/auth/register",
        json={"email": "ravi@uni.edu", "password": "ValidPass123", "display_name": "Ravi"},
    )
    client.cookies.clear()

    client.post("/api/auth/forgot-password", json={"email": "ravi@uni.edu"})
    tok = parse_qs(urlparse(sent[0]["reset_link"]).query)["reset_token"][0]

    # Backdate expiration past 15-minute window
    past = (datetime.now(timezone.utc) - timedelta(minutes=20)).isoformat()
    db._conn.execute("UPDATE auth_password_reset_tokens SET expires_at = ?", (past,))
    db._conn.commit()

    assert client.post("/api/auth/reset-password/validate", json={"token": tok}).status_code == 400
    expired_submit = client.post(
        "/api/auth/reset-password",
        json={"token": tok, "new_password": "BrandNewPass99"},
    )
    assert expired_submit.status_code == 400

    # Rate limit enforcement
    statuses = []
    for _ in range(12):
        r = client.post("/api/auth/forgot-password", json={"email": "ravi@uni.edu"})
        statuses.append(r.status_code)
    assert 429 in statuses
    db.close()


def test_real_loopback_smtp_transport_end_to_end(tmp_path: Path):
    """Verify actual smtplib MIME transmission against an isolated local SMTP listener."""
    captured: list[bytes] = []
    ready_ev = threading.Event()
    port_holder: dict[str, int] = {}

    async def _serve_smtp():
        async def _handle(reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
            writer.write(b"220 localhost SMTP Test Sink Ready\r\n")
            await writer.drain()
            in_data = False
            buf = bytearray()
            while True:
                line = await reader.readline()
                if not line:
                    break
                if in_data:
                    if line == b".\r\n":
                        captured.append(bytes(buf))
                        in_data = False
                        buf.clear()
                        writer.write(b"250 OK queued\r\n")
                        await writer.drain()
                    else:
                        buf.extend(line)
                    continue
                upper = line.decode("utf-8", errors="ignore").strip().upper()
                if upper.startswith("EHLO") or upper.startswith("HELO"):
                    writer.write(b"250-localhost\r\n250 OK\r\n")
                elif upper.startswith("MAIL FROM") or upper.startswith("RCPT TO"):
                    writer.write(b"250 OK\r\n")
                elif upper == "DATA":
                    in_data = True
                    writer.write(b"354 End data with <CR><LF>.<CR><LF>\r\n")
                elif upper == "QUIT":
                    writer.write(b"221 Bye\r\n")
                    await writer.drain()
                    break
                else:
                    writer.write(b"250 OK\r\n")
                await writer.drain()
            writer.close()

        server = await asyncio.start_server(_handle, "127.0.0.1", 0)
        port_holder["port"] = server.sockets[0].getsockname()[1]
        ready_ev.set()
        try:
            async with server:
                while len(captured) == 0:
                    await asyncio.sleep(0.05)
                await asyncio.sleep(0.05)
        finally:
            server.close()

    t = threading.Thread(target=lambda: asyncio.run(_serve_smtp()), daemon=True)
    t.start()
    assert ready_ev.wait(timeout=5)

    db = SQLiteStorage(str(tmp_path / "smtp_test.db"))
    auth = AuthService(storage=db, auth_required=True, allow_demo_login=False)
    mailer = EmailDeliveryService(
        smtp_host="127.0.0.1",
        smtp_port=port_holder["port"],
        smtp_from="noreply@pdfgpt.local",
        smtp_security="none",
        app_public_origin="http://127.0.0.1:5174",
    )
    app = create_app(
        store=ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=db),
        storage=db,
        auth_service=auth,
        email_service=mailer,
    )
    client = TestClient(app)
    client.post(
        "/api/auth/register",
        json={"email": "smtp_user@uni.edu", "password": "SmtpPassword1", "display_name": "SMTP Student"},
    )
    client.cookies.clear()

    res = client.post("/api/auth/forgot-password", json={"email": "smtp_user@uni.edu"})
    assert res.status_code == 200

    deadline = time.time() + 5.0
    while not captured and time.time() < deadline:
        time.sleep(0.05)
    t.join(timeout=2)
    assert len(captured) == 1

    raw_mime = captured[0].decode("utf-8", errors="replace")
    msg = py_email.message_from_bytes(captured[0], policy=py_email_policy.default)
    assert msg["To"] == "smtp_user@uni.edu"
    assert "Reset your PDFGPT password" in msg["Subject"]
    m = re.search(r"http://127\.0\.0\.1:5174/\?reset_token=([A-Za-z0-9_\-]+)", raw_mime)
    assert m is not None
    tok = m.group(1)

    done = client.post(
        "/api/auth/reset-password",
        json={"token": tok, "new_password": "SmtpNewPassword99"},
    )
    assert done.status_code == 200
    assert client.post(
        "/api/auth/login",
        json={"email": "smtp_user@uni.edu", "password": "SmtpNewPassword99"},
    ).status_code == 200
    db.close()
