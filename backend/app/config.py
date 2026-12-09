from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load backend/.env first, then fallback to project root .env (without overriding shell env vars).
load_dotenv(BACKEND_DIR / ".env", override=False)
load_dotenv(PROJECT_ROOT / ".env", override=False)

DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"
DEFAULT_EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw.strip())
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return float(raw.strip())
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    groq_api_base_url: str
    groq_model: str
    embedding_model: str
    allowed_origins: list[str]
    max_passage_chars: int = 550
    top_k: int = 6
    max_history_turns: int = 8
    max_upload_mb: int = 15
    lightweight_mode: bool = True
    enable_hybrid_retrieval: bool = True
    enable_reranker: bool = True
    enable_cross_encoder: bool = False
    enable_ocr: bool = False
    rate_limit_rpm: int = 120
    sqlite_path: str = ""
    groq_connect_timeout: float = 10.0
    groq_read_timeout: float = 45.0
    groq_max_concurrency: int = 6
    enable_whisper_transcription: bool = True
    enable_public_research: bool = True
    enable_concept_labs: bool = True
    diagnostics_token: str = ""
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_pass: str = ""
    smtp_from: str = ""
    smtp_security: str = "starttls"
    app_public_origin: str = ""
    max_cached_workspaces: int = 32


def get_groq_env_status() -> dict[str, Any]:
    """Inspect environment credential presence and source precedence without exposing secret material."""
    pre_env = bool(os.getenv("GROQ_API_KEY", "").strip())
    be_exists = (BACKEND_DIR / ".env").exists()
    root_exists = (PROJECT_ROOT / ".env").exists()
    if not pre_env:
        load_dotenv(BACKEND_DIR / ".env", override=False)
        load_dotenv(PROJECT_ROOT / ".env", override=False)
    active = bool(os.getenv("GROQ_API_KEY", "").strip())
    if not active:
        source = "missing"
    elif pre_env:
        source = "process_env"
    elif be_exists:
        source = "backend_.env"
    elif root_exists:
        source = "root_.env"
    else:
        source = "env"
    return {
        "configured": active,
        "source": source,
        "backend_env_file": be_exists,
        "root_env_file": root_exists,
    }


def get_groq_api_key() -> str:
    """Read GROQ_API_KEY strictly on the backend environment."""
    if not os.getenv("GROQ_API_KEY"):
        load_dotenv(BACKEND_DIR / ".env", override=False)
        load_dotenv(PROJECT_ROOT / ".env", override=False)
    return os.getenv("GROQ_API_KEY", "").strip()


def get_settings() -> Settings:
    origins_raw = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    )
    allowed_origins = [origin.strip() for origin in origins_raw.split(",") if origin.strip()]
    default_db = str(BACKEND_DIR / "data" / "workshop_ai.db")
    lightweight_mode = _env_bool("LIGHTWEIGHT_MODE", True)
    # In lightweight mode, never force heavyweight cross-encoder unless non-empty override is provided.
    enable_cross_encoder = False if lightweight_mode else _env_bool("ENABLE_CROSS_ENCODER", False)
    raw_cross_encoder = (os.getenv("ENABLE_CROSS_ENCODER") or "").strip()
    if raw_cross_encoder:
        enable_cross_encoder = _env_bool("ENABLE_CROSS_ENCODER", False)

    return Settings(
        groq_api_base_url=os.getenv("GROQ_API_BASE_URL", "https://api.groq.com/openai/v1").strip().rstrip("/"),
        groq_model=os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL,
        embedding_model=os.getenv("EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL).strip() or DEFAULT_EMBEDDING_MODEL,
        allowed_origins=allowed_origins,
        max_upload_mb=max(1, _env_int("MAX_UPLOAD_MB", 15)),
        lightweight_mode=lightweight_mode,
        enable_hybrid_retrieval=_env_bool("ENABLE_HYBRID_RETRIEVAL", True),
        enable_reranker=_env_bool("ENABLE_RERANKER", True),
        enable_cross_encoder=enable_cross_encoder,
        enable_ocr=_env_bool("ENABLE_OCR", False),
        rate_limit_rpm=max(0, _env_int("RATE_LIMIT_RPM", 120)),
        sqlite_path=os.getenv("SQLITE_DB_PATH", default_db).strip() or default_db,
        groq_connect_timeout=max(2.0, _env_float("GROQ_CONNECT_TIMEOUT", 10.0)),
        groq_read_timeout=max(5.0, _env_float("GROQ_READ_TIMEOUT", 45.0)),
        groq_max_concurrency=max(1, min(32, _env_int("GROQ_MAX_CONCURRENCY", 6))),
        enable_whisper_transcription=_env_bool("ENABLE_WHISPER_TRANSCRIPTION", True),
        enable_public_research=_env_bool("ENABLE_PUBLIC_RESEARCH", True),
        enable_concept_labs=_env_bool("ENABLE_CONCEPT_LABS", True),
        diagnostics_token=os.getenv("DIAGNOSTICS_TOKEN", "").strip(),
        smtp_host=os.getenv("SMTP_HOST", "").strip(),
        smtp_port=max(1, min(65535, _env_int("SMTP_PORT", 587))),
        smtp_user=os.getenv("SMTP_USER", "").strip(),
        smtp_pass=os.getenv("SMTP_PASS", ""),
        smtp_from=os.getenv("SMTP_FROM", "").strip(),
        smtp_security=(os.getenv("SMTP_SECURITY", "starttls").strip().lower() or "starttls"),
        app_public_origin=os.getenv("APP_PUBLIC_ORIGIN", "").strip(),
        max_cached_workspaces=max(4, min(256, _env_int("MAX_CACHED_WORKSPACES", 32))),
    )
