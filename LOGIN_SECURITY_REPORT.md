# Login Security & Student Isolation Report — Workshop AI 7.0

## 1. Security Architecture (`backend/app/auth.py`)

Workshop AI 7.0 adds an independent, additive authentication and authorization layer in [`backend/app/auth.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/auth.py) integrated softly via [`backend/app/main.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/main.py) without modifying core RAG retrieval, embeddings, or existing schema tables (`SCHEMA_VERSION = 2` in `storage.py` unchanged).

### Password Hashing & Session Security
- **Argon2id Hashing:** Uses `argon2-cffi` (`PasswordHasher(time_cost=2, memory_cost=65536, parallelism=2, hash_len=32, salt_len=16)`), producing salted `$argon2id$` hashes; plaintext passwords are never stored or logged.
- **Timing-Equalization:** Unmatched emails verify against a precomputed `_DUMMY_PASSWORD_HASH` before returning HTTP `401 invalid_credentials`.
- **Opaque Server-Side Sessions:** `secrets.token_urlsafe(32)` tokens stored exclusively as SHA-256 hex digests inside `auth_sessions` (`expires_at` enforced on every request; `AUTH_SESSION_TTL_HOURS=72` default).
- **Cookie & CSRF Controls:** Issues `HttpOnly`, `SameSite=Lax` (or `None; Secure` when HTTPS/configured) `workshop_session` cookie + double-submit `workshop_csrf` cookie verified against `X-CSRF-Token` on all mutating cookie-authenticated requests (`403 csrf_failed`).
- **Rate Limiting:** Sliding-window limiter (`AUTH_RATE_LIMIT_RPM=10` per IP/email) returning HTTP `429 auth_rate_limited` against credential stuffing.
- **Arbitrary Passwords Never Accepted:** Real login (`POST /api/auth/login`) always verifies Argon2id password hashes; local demo quick-switch is strictly isolated on `POST /api/auth/demo` and disabled automatically whenever `AUTH_ALLOW_DEMO_LOGIN=false`, `AUTH_REQUIRED=true`, or `ENVIRONMENT=production`.

---

## 2. Student Ownership Isolation & Existing Local Data Protection

- **Server-Side Workspace Enforcement:** `_authorized_workspace_var` + `auth.authorize_workspace()` inside [`backend/app/main.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/app/main.py) middleware rejects browser-supplied `X-Workspace-Id` spoofing.
- **Owned Workspaces:** Registered accounts receive fresh private `ws_u_<hex>` workspaces recorded in `workspace_owners`. Any request from a different account or unauthenticated client targeting another student's workspace fails at the HTTP boundary (`403 workspace_forbidden` / `401 authentication_required`).
- **Protection of Pre-Existing Local Workspaces (`ws_zldo5vp9`, `ws_rg434yr5`):**
  - Existing unowned workspaces are **never auto-assigned** to newly created accounts.
  - Newly registered accounts start empty (`newStudentDocCount: 0` verified in Playwright; `403 workspace_unclaimed` when attempting direct API access to `ws_zldo5vp9`).
  - Migration requires explicit opt-in via `POST /api/auth/claim-workspace` (with valid session + CSRF token, rejected with `403` if already claimed).

---

## 3. Vercel-to-Render CORS & Same-Origin Architecture

- `main.py` preserves explicit `ALLOWED_ORIGINS` + Vercel preview regex with `allow_credentials=True` for cookie support.
- For production multi-domain deployments where cross-site third-party cookie restrictions apply (Safari/strict browsers), configure a **same-origin `/api/*` proxy rewrite on Vercel** (routing `/api/:path*` to the Render backend URL) and set `ENVIRONMENT=production`, `AUTH_REQUIRED=true`, `AUTH_COOKIE_SECURE=true`, leaving `AUTH_ALLOW_DEMO_LOGIN` disabled.

---

## 4. Direct API Authorization Test Verification (`test_phase7_auth_security.py`)

Verified in [`backend/tests/test_phase7_auth_security.py`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/backend/tests/test_phase7_auth_security.py) (plus browser checks in `verify_v70_spatial.mjs`):
1. Argon2id `$argon2id$` storage verified; wrong/arbitrary password rejected (`401`); demo endpoints fail closed (`403 demo_disabled`) when `allow_demo_login=False`.
2. Production lockdown (`auth_required=True`) returns `401` on all private routes (`/api/documents`, `/api/conversations`, `/api/recovery`, `/api/quiz/attempts`, `/api/flashcards`, `/api/analytics`, `/api/diagnostics`, `/api/upload-text`) while keeping Render `GET /api/health` at `200 OK` with `0` leaked documents.
3. Cross-student direct header spoofing (`X-Workspace-Id: ws_a` by Student B) returns `403` across every resource API.
4. Mutating cookie request missing `X-CSRF-Token` fails (`403 csrf_failed`); logged-out & expired sessions reject (`401`); brute-force login fails (`429`).
