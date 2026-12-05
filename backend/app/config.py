from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load backend/.env first, then fallback to project root .env (without overriding shell env vars).
load_dotenv(BACKEND_DIR / ".env", override=False)
load_dotenv(PROJECT_ROOT / ".env", override=False)

DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"
DEFAULT_EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"


@dataclass(frozen=True)
class Settings:
    groq_api_base_url: str
    groq_model: str
    embedding_model: str
    allowed_origins: list[str]
    max_passage_chars: int = 550
    top_k: int = 6
    max_history_turns: int = 8


def get_groq_api_key() -> str:
    """Read GROQ_API_KEY strictly on the backend environment."""
    # Re-read .env files without override so updating .env during dev takes effect cleanly if key wasn't set.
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
    return Settings(
        groq_api_base_url=os.getenv("GROQ_API_BASE_URL", "https://api.groq.com/openai/v1").strip().rstrip("/"),
        groq_model=os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL,
        embedding_model=os.getenv("EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL).strip() or DEFAULT_EMBEDDING_MODEL,
        allowed_origins=allowed_origins,
    )
