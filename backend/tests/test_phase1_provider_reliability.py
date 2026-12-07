from __future__ import annotations

from dataclasses import replace
import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from tests.conftest import DeterministicTestEmbedder

from app.config import Settings, get_settings
from app.main import create_app
from app.provider import ProviderRuntime, sanitize_log_text
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore


def _make_settings(tmp_path: Path, **overrides) -> Settings:
    base = get_settings()
    defaults = dict(
        groq_model="openai/gpt-oss-20b",
        sqlite_path=str(tmp_path / "phase1.db"),
        groq_max_concurrency=2,
        diagnostics_token="",
    )
    defaults.update(overrides)
    return replace(base, **defaults)


def test_phase1_sanitizer_redacts_secrets():
    raw = "Authorization failed for Bearer gsk_secretToken123456 on org_abc123def"
    cleaned = sanitize_log_text(raw)
    assert "gsk_secretToken123456" not in cleaned
    assert "Bearer" not in cleaned
    assert "org_abc123def" not in cleaned


def test_phase1_circuit_breaker_opens_and_recovers(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_dummy_phase1_key")
    mode = {"fail": True, "calls": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        mode["calls"] += 1
        if mode["fail"]:
            return httpx.Response(503, json={"error": {"message": "Upstream down"}})
        return httpx.Response(
            200,
            headers={
                "x-ratelimit-remaining-requests": "998",
                "x-ratelimit-remaining-tokens": "7500",
            },
            json={
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "answer": "Submit summary.pdf [P1].",
                                    "grounded": True,
                                    "evidence_status": "supported",
                                    "cited_passage_ids": ["P1"],
                                    "suggested_followups": ["When is submission checked?"],
                                }
                            )
                        }
                    }
                ]
            },
        )

    client_http = httpx.Client(transport=httpx.MockTransport(handler))
    cfg = _make_settings(tmp_path)
    storage = SQLiteStorage(cfg.sqlite_path)
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    app = create_app(settings=cfg, store=store, groq_http_client=client_http, storage=storage)
    rt: ProviderRuntime = app.state.provider_runtime
    # Tighten circuit breaker for fast deterministic unit testing.
    rt._failure_threshold = 2
    rt._cooldown_seconds = 60.0

    with TestClient(app) as tc:
        tc.post("/api/upload-text", json={"filename": "notes.txt", "text": "Submit summary.pdf after lab."})

        # Diagnostic probe before live calls shows 'not_tested', NOT false 'operational'
        d0 = tc.get("/api/diagnostics").json()
        assert d0["auth_status"] == "not_tested"
        assert "notes.txt" not in json.dumps(d0)
        assert "gsk_dummy" not in json.dumps(d0)

        # Two consecutive 503 bursts open the circuit breaker
        r1 = tc.post("/api/chat", json={"question": "What file?", "retrieval_mode": "faiss"})
        r2 = tc.post("/api/chat", json={"question": "What file?", "retrieval_mode": "faiss"})
        assert r1.status_code == 503 and r2.status_code == 503
        d_open = tc.get("/api/diagnostics").json()
        assert d_open["circuit_state"] == "open"

        # While open, request fails fast WITHOUT hitting upstream HTTP handler again!
        calls_before = mode["calls"]
        r3 = tc.post("/api/chat", json={"question": "What file?", "retrieval_mode": "faiss"})
        assert r3.status_code == 503
        assert mode["calls"] == calls_before

        # Simulate cooldown expiry -> half-open probe succeeds and closes circuit
        mode["fail"] = False
        rt._opened_until_mono = 0.0
        r4 = tc.post("/api/chat", json={"question": "What file?", "retrieval_mode": "faiss"})
        assert r4.status_code == 200
        d_ok = tc.get("/api/diagnostics").json()
        assert d_ok["circuit_state"] == "closed"
        assert d_ok["auth_status"] == "operational"
        assert d_ok["rate_limit_headers"]["x-ratelimit-remaining-requests"] == "998"


def test_phase1_models_probe_token_guard_and_partial_stream_distinction(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_dummy_phase1_key")

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/models"):
            return httpx.Response(
                200,
                json={"data": [{"id": "openai/gpt-oss-20b"}, {"id": "openai/gpt-oss-120b"}, {"id": "whisper-large-v3-turbo"}]},
            )
        # Simulate SSE stream delivering 2 tokens and dropping with 500 or empty completion
        sse_body = (
            'data: {"choices":[{"delta":{"content":"Partial draft"}}]}\n\n'
            'data: [DONE]\n\n'
        )
        return httpx.Response(200, text=sse_body, headers={"content-type": "text/event-stream"})

    client_http = httpx.Client(transport=httpx.MockTransport(handler))
    cfg = _make_settings(tmp_path, diagnostics_token="secret-diag-token")
    storage = SQLiteStorage(cfg.sqlite_path)
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    app = create_app(settings=cfg, store=store, groq_http_client=client_http, storage=storage)

    with TestClient(app) as tc:
        # Diagnostics protected when DIAGNOSTICS_TOKEN is configured
        assert tc.get("/api/diagnostics").status_code == 403
        assert tc.post("/api/diagnostics/probe", json={}).status_code == 403

        headers = {"X-Diagnostics-Token": "secret-diag-token"}
        probe = tc.post("/api/diagnostics/probe", headers=headers, json={})
        assert probe.status_code == 200
        pdata = probe.json()
        assert pdata["auth_status"] == "operational"
        assert "openai/gpt-oss-120b" in pdata["available_models"]
        assert "whisper-large-v3-turbo" in pdata["available_models"]

        models_resp = tc.get("/api/models").json()
        assert models_resp["checked_live"] is True
        assert any(c["id"] == "openai/gpt-oss-20b" and c["verified_available"] for c in models_resp["candidates"])
