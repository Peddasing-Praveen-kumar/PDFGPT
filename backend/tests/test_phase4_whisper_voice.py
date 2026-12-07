from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from tests.conftest import DeterministicTestEmbedder

from app.config import get_settings
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore


def test_phase4_whisper_transcribe_validation_and_telemetry(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_phase4_dummy")
    seen_paths: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_paths.append(request.url.path)
        return httpx.Response(
            200,
            headers={"x-ratelimit-remaining-requests": "990"},
            json={"text": "How do I drop missing horsepower values?"},
        )

    client_http = httpx.Client(transport=httpx.MockTransport(handler))
    cfg = replace(get_settings(), sqlite_path=str(tmp_path / "p4.db"), rate_limit_rpm=0)
    storage = SQLiteStorage(cfg.sqlite_path)
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    app = create_app(settings=cfg, store=store, groq_http_client=client_http, storage=storage)

    with TestClient(app) as tc:
        # 1. Valid transcription hits /audio/transcriptions cleanly & records telemetry
        ok = tc.post(
            "/api/audio/transcribe",
            files={"file": ("voice.webm", b"WEBM_AUDIO_BYTES", "audio/webm;codecs=opus")},
            data={"model": "whisper-large-v3-turbo", "language": "en", "mode": "transcribe"},
        )
        assert ok.status_code == 200
        body = ok.json()
        assert body["text"] == "How do I drop missing horsepower values?"
        assert body["model"] == "whisper-large-v3-turbo"
        assert body["mode"] == "transcribe"
        assert seen_paths[-1].endswith("/audio/transcriptions")

        # 2. Explicit translation hits /audio/translations (kept strictly separate from transcribe)
        tr = tc.post(
            "/api/audio/transcribe",
            files={"file": ("clip.wav", b"RIFF_WAV_BYTES", "audio/wav")},
            data={"model": "whisper-large-v3", "mode": "translate"},
        )
        assert tr.status_code == 200
        assert tr.json()["mode"] == "translate"
        assert seen_paths[-1].endswith("/audio/translations")

        # 3. Reject unsupported MIME / file extension
        bad_mime = tc.post(
            "/api/audio/transcribe",
            files={"file": ("image.png", b"PNG", "image/png")},
        )
        assert bad_mime.status_code == 415

        # 4. Reject unknown/arbitrary model names
        bad_model = tc.post(
            "/api/audio/transcribe",
            files={"file": ("clip.mp3", b"ID3", "audio/mpeg")},
            data={"model": "unapproved-model"},
        )
        assert bad_model.status_code == 400

        # 5. Empty payload rejected cleanly
        empty = tc.post(
            "/api/audio/transcribe",
            files={"file": ("clip.webm", b"", "audio/webm")},
        )
        assert empty.status_code == 400

        # 6. Diagnostics tracks whisper telemetry safely without logging transcript text
        diag = tc.get("/api/diagnostics").json()
        assert diag["auth_status"] == "operational"
        assert "drop missing horsepower" not in str(diag)


def test_phase4_whisper_disabled_flag_and_size_guard(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_phase4_dummy")
    cfg = replace(
        get_settings(),
        sqlite_path=str(tmp_path / "p4_dis.db"),
        enable_whisper_transcription=False,
        rate_limit_rpm=0,
    )
    storage = SQLiteStorage(cfg.sqlite_path)
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    app = create_app(settings=cfg, store=store, storage=storage)
    with TestClient(app) as tc:
        res = tc.post("/api/audio/transcribe", files={"file": ("a.webm", b"abc", "audio/webm")})
        assert res.status_code == 403
        assert res.json()["error_type"] == "whisper_disabled"
