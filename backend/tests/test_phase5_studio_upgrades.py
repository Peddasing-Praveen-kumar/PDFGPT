from __future__ import annotations

from dataclasses import replace
import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from tests.conftest import DeterministicTestEmbedder

from app.config import get_settings
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore


def test_phase5_health_features_mindmap_inferred_labeling_and_adaptive_rules(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_phase5_dummy")

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "nodes": [
                                        {
                                            "id": "n1",
                                            "label": "Lab 2 Cleaning",
                                            "category": "root",
                                            "summary": "Grounded cleaning stage.",
                                            "cited_passage_ids": ["P1"],
                                        },
                                        {
                                            "id": "n2",
                                            "label": "Future Extension Idea",
                                            "category": "concept",
                                            "summary": "Unlinked concept without direct quote.",
                                            "cited_passage_ids": [],
                                        },
                                    ],
                                    "edges": [
                                        {"id": "e1", "source": "n1", "target": "n2", "label": "may motivate"}
                                    ],
                                }
                            )
                        }
                    }
                ]
            },
        )

    storage = SQLiteStorage(str(tmp_path / "p5.db"))
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    cfg = replace(get_settings(), sqlite_path=str(tmp_path / "p5.db"), rate_limit_rpm=0)
    app = create_app(
        settings=cfg,
        store=store,
        groq_http_client=httpx.Client(transport=httpx.MockTransport(handler)),
        storage=storage,
    )

    with TestClient(app) as tc:
        health = tc.get("/api/health").json()
        assert health["features"]["concept_labs"] is True
        assert health["features"]["whisper_transcription"] is True

        doc = tc.post(
            "/api/upload-text",
            json={"filename": "notes.txt", "text": "Lab 2 cleaning strips whitespace from track names."},
        ).json()

        mm = tc.post("/api/mindmap", json={"topic": "Cleaning", "doc_ids": [doc["doc_id"]]}).json()
        assert mm["nodes"][0]["evidence_kind"] == "documented"
        assert mm["nodes"][1]["evidence_kind"] == "inferred"
        assert mm["edges"][0]["supplementary"] is True
        assert mm["edges"][0]["evidence_kind"] == "inferred"

        # Seed a <70% quiz attempt -> verify transparent adaptive rule fires
        storage.save_quiz_attempt(
            attempt_id="att_weak_p5",
            workspace_id="default",
            quiz_id="q_weak",
            topic="TCP Congestion",
            difficulty="intermediate",
            score_pct=40.0,
            correct_count=2,
            total_count=5,
            results=[],
        )
        analytics = tc.get("/api/analytics").json()
        assert any(a["rule_id"] == "quiz_below_70_threshold" and "TCP Congestion" in a["reason"] for a in analytics["adaptive_actions"])
