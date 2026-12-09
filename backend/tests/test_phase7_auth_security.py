from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.auth import AUTH_SCHEMA_VERSION, AuthService, CSRF_COOKIE_NAME, SESSION_COOKIE_NAME
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore
from tests.conftest import DeterministicTestEmbedder, build_minimal_pdf


def _make_auth_client(
    *,
    db_path: str = ":memory:",
    auth_required: bool = True,
    allow_demo_login: bool = False,
    cookie_secure: bool = False,
):
    db = SQLiteStorage(db_path)
    embedder = DeterministicTestEmbedder()
    store = ActiveNoteStore(embedder=embedder, storage=db)
    auth = AuthService(
        storage=db,
        auth_required=auth_required,
        allow_demo_login=allow_demo_login,
        cookie_secure=cookie_secure,
    )
    app = create_app(store=store, storage=db, auth_service=auth)
    return TestClient(app), db, auth, store


def test_argon2id_hashing_preserves_existing_schema_and_rejects_arbitrary_passwords(tmp_path):
    client, db, auth, _store = _make_auth_client(
        db_path=str(tmp_path / "auth.db"),
        auth_required=True,
        allow_demo_login=False,
    )
    assert db.get_schema_version() == 2
    assert auth.get_auth_schema_version() == AUTH_SCHEMA_VERSION

    # Register real student account
    reg = client.post(
        "/api/auth/register",
        json={"email": "priya@student.edu", "password": "StrongPassword99", "display_name": "Priya"},
    )
    assert reg.status_code == 200
    body = reg.json()
    assert body["authenticated"] is True
    assert body["user"]["email"] == "priya@student.edu"
    assert SESSION_COOKIE_NAME in reg.cookies
    assert CSRF_COOKIE_NAME in reg.cookies

    # Verify Argon2id hash stored server-side cleanly (never plaintext)
    row = db._conn.execute(
        "SELECT password_hash FROM auth_users WHERE email = ?",
        ("priya@student.edu",),
    ).fetchone()
    assert row is not None
    assert row["password_hash"].startswith("$argon2id$")
    assert "StrongPassword99" not in row["password_hash"]

    # Wrong/arbitrary password must fail with 401
    client.cookies.clear()
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "priya@student.edu", "password": "wrong_any_password"},
    )
    assert bad_login.status_code == 401
    assert bad_login.json()["error_type"] == "invalid_credentials"

    # Demo quick-login must stay locked down when allow_demo_login=False
    demo_denied = client.post("/api/auth/demo", json={"email": "aarav@student.edu"})
    assert demo_denied.status_code == 403
    assert demo_denied.json()["error_type"] == "demo_disabled"


def test_production_mode_blocks_anonymous_access_and_preserves_healthcheck():
    client, _db, _auth, _store = _make_auth_client(auth_required=True, allow_demo_login=False)

    # Public Render healthcheck works with zero leaked documents
    h = client.get("/api/health")
    assert h.status_code == 200
    h_json = h.json()
    assert h_json["document_count"] == 0
    assert h_json["active_document"] is None
    assert h_json["features"]["auth_available"] is True
    assert h_json["features"]["auth_required"] is True
    assert h_json["features"]["demo_login_enabled"] is False

    # Protected routes reject unauthenticated callers with 401
    for method, path in (
        ("get", "/api/documents"),
        ("get", "/api/conversations"),
        ("get", "/api/recovery"),
        ("get", "/api/quiz/attempts"),
        ("get", "/api/flashcards"),
        ("get", "/api/analytics"),
        ("get", "/api/diagnostics"),
    ):
        resp = getattr(client, method)(path)
        assert resp.status_code == 401, f"Expected 401 for {path}, got {resp.status_code}"

    up = client.post("/api/upload-text", json={"filename": "notes.txt", "text": "Content."})
    assert up.status_code == 401


def test_cross_student_isolation_and_existing_local_workspace_protection(tmp_path):
    db_file = str(tmp_path / "iso.db")
    # Seed an existing local unassigned workspace (simulating local WEEk-8 / CN Manual data before login existed)
    pre_db = SQLiteStorage(db_file)
    pre_store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=pre_db)
    pre_store.replace_with_file(
        filename="WEEk-8(Linear-D4).pdf",
        raw_bytes=build_minimal_pdf([["Step 1:", "df = df.dropna(subset=['horsepower'])"]]),
        workspace_id="ws_zldo5vp9",
    )
    pre_db.close()

    client_a, db, _auth, _store = _make_auth_client(
        db_path=db_file,
        auth_required=True,
        allow_demo_login=False,
    )
    client_b = TestClient(client_a.app)

    # Register Student A
    reg_a = client_a.post(
        "/api/auth/register",
        json={"email": "student_a@uni.edu", "password": "AlphaPass123", "display_name": "Student A"},
    )
    assert reg_a.status_code == 200
    ws_a = reg_a.json()["user"]["default_workspace_id"]
    csrf_a = reg_a.json()["csrf_token"]

    # Student A cannot automatically see pre-existing ws_zldo5vp9 documents
    assert client_a.get("/api/documents").json() == []
    spoof_local = client_a.get("/api/documents", headers={"X-Workspace-Id": "ws_zldo5vp9"})
    assert spoof_local.status_code == 403

    # Upload document cleanly into Student A's own isolated workspace (requires CSRF)
    up_a = client_a.post(
        "/api/upload-text",
        headers={"X-CSRF-Token": csrf_a},
        json={"filename": "student_a_secret.txt", "text": "Student A Secret Formula: alpha=42."},
    )
    assert up_a.status_code == 200
    assert len(client_a.get("/api/documents").json()) == 1

    # Register Student B in isolated session
    reg_b = client_b.post(
        "/api/auth/register",
        json={"email": "student_b@uni.edu", "password": "BetaPass456", "display_name": "Student B"},
    )
    assert reg_b.status_code == 200
    csrf_b = reg_b.json()["csrf_token"]
    assert len(client_b.get("/api/documents").json()) == 0

    # Student B CANNOT read or spoof Student A's workspace directly at API level
    for path in ("/api/documents", "/api/conversations", "/api/quiz/attempts", "/api/flashcards", "/api/recovery", "/api/analytics"):
        r = client_b.get(path, headers={"X-Workspace-Id": ws_a})
        assert r.status_code == 403, f"Student B accessed Student A {path}: {r.status_code}"

    # Student B CANNOT write or claim Student A's workspace
    claim_a = client_b.post(
        "/api/auth/claim-workspace",
        headers={"X-CSRF-Token": csrf_b},
        json={"workspace_id": ws_a},
    )
    assert claim_a.status_code == 403

    # Explicit opt-in migration of an unowned local workspace succeeds for first claimant, fails for second
    claim_local = client_a.post(
        "/api/auth/claim-workspace",
        headers={"X-CSRF-Token": csrf_a},
        json={"workspace_id": "ws_zldo5vp9"},
    )
    assert claim_local.status_code == 200
    steal_local = client_b.post(
        "/api/auth/claim-workspace",
        headers={"X-CSRF-Token": csrf_b},
        json={"workspace_id": "ws_zldo5vp9"},
    )
    assert steal_local.status_code == 403

    db.close()


def test_csrf_logout_expiration_and_login_rate_limiting():
    client, db, _auth, _store = _make_auth_client(auth_required=True, allow_demo_login=False)

    reg = client.post(
        "/api/auth/register",
        json={"email": "csrf@uni.edu", "password": "CsrfCheck123", "display_name": "CSRF User"},
    )
    assert reg.status_code == 200
    csrf = reg.json()["csrf_token"]

    # Mutating cookie request WITHOUT X-CSRF-Token fails cleanly with 403
    no_csrf = client.post(
        "/api/upload-text",
        json={"filename": "bad.txt", "text": "Should fail CSRF"},
    )
    assert no_csrf.status_code == 403
    assert no_csrf.json()["error_type"] == "csrf_failed"

    # With valid X-CSRF-Token it succeeds
    with_csrf = client.post(
        "/api/upload-text",
        headers={"X-CSRF-Token": csrf},
        json={"filename": "ok.txt", "text": "Valid note"},
    )
    assert with_csrf.status_code == 200

    # Save cookie to verify server-side revocation after logout
    saved_cookie = client.cookies.get(SESSION_COOKIE_NAME)
    assert saved_cookie

    out = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})
    assert out.status_code == 200

    # Replay of revoked cookie must fail with 401
    client.cookies.set(SESSION_COOKIE_NAME, saved_cookie)
    replayed = client.get("/api/documents")
    assert replayed.status_code == 401
    client.cookies.clear()

    # Log back in, backdate expires_at in DB, verify session expiration returns 401
    login_ok = client.post(
        "/api/auth/login",
        json={"email": "csrf@uni.edu", "password": "CsrfCheck123"},
    )
    assert login_ok.status_code == 200
    past = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    db._conn.execute("UPDATE auth_sessions SET expires_at = ?", (past,))
    db._conn.commit()
    expired_req = client.get("/api/documents")
    assert expired_req.status_code == 401
    assert expired_req.json()["error_type"] == "session_expired"
    client.cookies.clear()

    # Brute-force login attempts trigger 429 auth_rate_limited
    statuses = []
    for _ in range(12):
        r = client.post(
            "/api/auth/login",
            json={"email": "csrf@uni.edu", "password": "WrongPassword99"},
        )
        statuses.append(r.status_code)
    assert 429 in statuses


def test_concurrent_distinct_user_logins_and_legacy_rehash(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from argon2 import PasswordHasher
    from fastapi.testclient import TestClient

    from app.config import get_settings
    from app.main import create_app
    from app.storage import SQLiteStorage
    from app.vector_store import ActiveNoteStore
    from tests.conftest import DeterministicTestEmbedder

    db_path = str(tmp_path / "conc_auth.db")
    db = SQLiteStorage(db_path)
    store = ActiveNoteStore(DeterministicTestEmbedder(), max_passage_chars=400, storage=db)
    app = create_app(settings=get_settings(), store=store, storage=db)
    client = TestClient(app)

    # Register 20 distinct student accounts
    creds = []
    for i in range(20):
        em = f"student_{i}@uni.edu"
        pw = f"PassConc!{i:03d}"
        res = client.post("/api/auth/register", json={"email": em, "password": pw, "display_name": f"Student {i}"})
        assert res.status_code == 200
        creds.append((em, pw))

    # Simulate legacy higher-memory hash migration on user 0
    legacy_hasher = PasswordHasher(time_cost=2, memory_cost=32768, parallelism=1)
    legacy_hash = legacy_hasher.hash(creds[0][1])
    db._conn.execute("UPDATE auth_users SET password_hash = ? WHERE email = ?", (legacy_hash, creds[0][0]))
    db._conn.commit()

    def _login_once(pair):
        c = TestClient(app)
        resp = c.post("/api/auth/login", json={"email": pair[0], "password": pair[1]})
        return resp.status_code

    with ThreadPoolExecutor(max_workers=20) as pool:
        results = list(pool.map(_login_once, creds))

    assert all(code == 200 for code in results), f"Unexpected login codes: {results}"
    upgraded = db._conn.execute("SELECT password_hash FROM auth_users WHERE email = ?", (creds[0][0],)).fetchone()
    assert upgraded is not None and upgraded["password_hash"] != legacy_hash
    db.close()


def test_session_pruning_and_proxy_ip_rate_limit_isolation(tmp_path):
    from datetime import datetime, timedelta, timezone
    from fastapi.testclient import TestClient

    from app.auth import AuthService
    from app.config import get_settings
    from app.main import create_app
    from app.storage import SQLiteStorage
    from app.vector_store import ActiveNoteStore
    from tests.conftest import DeterministicTestEmbedder

    db = SQLiteStorage(str(tmp_path / "prune_proxy.db"))
    auth = AuthService(storage=db, auth_required=True, apply_password_reset_migration=True)
    user = auth.register_user(email="prune_student@uni.edu", password="PrunePass123", display_name="Prune")
    active_sess = auth.create_session(user["user_id"])
    old_sess = auth.create_session(user["user_id"])

    cutoff_past = (datetime.now(timezone.utc) - timedelta(hours=36)).isoformat()
    db._conn.execute(
        "UPDATE auth_sessions SET expires_at = ? WHERE session_id = ?",
        (cutoff_past, old_sess["session_id"]),
    )
    db._conn.commit()

    deleted = auth.prune_expired_tokens()
    assert deleted >= 1
    assert db._conn.execute(
        "SELECT 1 FROM auth_sessions WHERE session_id = ?",
        (active_sess["session_id"],),
    ).fetchone() is not None
    assert db._conn.execute(
        "SELECT 1 FROM auth_sessions WHERE session_id = ?",
        (old_sess["session_id"],),
    ).fetchone() is None

    # Verify X-Forwarded-For proxy headers isolate rate limits per client IP cleanly
    store = ActiveNoteStore(DeterministicTestEmbedder(), max_passage_chars=400, storage=db)
    app = create_app(settings=get_settings(), store=store, storage=db, auth_service=auth)
    client = TestClient(app)

    for _ in range(12):
        r1 = client.post(
            "/api/auth/login",
            headers={"X-Forwarded-For": "203.0.113.10"},
            json={"email": "prune_student@uni.edu", "password": "WrongPassword9"},
        )
    assert r1.status_code == 429

    # Different real student IP behind the same reverse proxy can still sign in!
    r2 = client.post(
        "/api/auth/login",
        headers={"X-Forwarded-For": "203.0.113.11"},
        json={"email": "prune_student@uni.edu", "password": "PrunePass123"},
    )
    assert r2.status_code == 200
    assert r2.json()["authenticated"] is True
    db.close()
