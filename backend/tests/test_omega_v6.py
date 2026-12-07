from __future__ import annotations

import json
import os

import httpx
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore
from tests.conftest import DeterministicTestEmbedder


def _make_omega_app(handler):
    os.environ["GROQ_API_KEY"] = "test-key-omega-v6"
    storage = SQLiteStorage(":memory:")
    store = ActiveNoteStore(DeterministicTestEmbedder(), max_passage_chars=500, storage=storage)
    cfg = get_settings()
    transport = httpx.MockTransport(handler)
    client = httpx.Client(transport=transport)
    app = create_app(settings=cfg, store=store, storage=storage, groq_http_client=client)
    return TestClient(app), storage


def _upload_cs_notes(tc: TestClient, headers: dict[str, str]) -> str:
    content = (
        "# Operating Systems: Deadlocks\n"
        "A deadlock occurs when Process P1 holds Resource R1 while waiting for Resource R2 held by Process P2.\n"
        "The four Coffman conditions are Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait.\n\n"
        "# Computer Networks: TCP Handshake\n"
        "TCP establishes connections with a 3-way handshake: Client sends SYN(seq=x), Server sends SYN-ACK(seq=y, ack=x+1), "
        "and Client sends ACK(ack=y+1) entering ESTABLISHED state.\n\n"
        "# Database Normalization\n"
        "First Normal Form (1NF) requires atomic attributes; Second Normal Form (2NF) removes partial dependencies; "
        "Third Normal Form (3NF) removes transitive dependencies.\n"
    )
    res = tc.post("/api/upload-text", json={"filename": "cs_core_omega.txt", "text": content}, headers=headers)
    assert res.status_code == 200
    return res.json()["doc_id"]


def test_omega_structured_lesson_os_deadlock_and_malformed_fallback():
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        if calls["n"] == 1:
            payload = {
                "title": "Interactive OS Deadlock Simulator",
                "introduction": "Explore how circular wait locks P1 and P2.",
                "visual_type": "os_deadlock",
                "diagram_spec": {"preset": "os_deadlock"},
                "steps": [
                    {
                        "step_id": "step_1",
                        "title": "Hold R1 and R2",
                        "narration": "P1 acquires R1 and P2 acquires R2.",
                        "visual_caption": "P1 -> R1, P2 -> R2",
                        "active_elements": ["P1", "P2"],
                        "highlight_state": {"phase": "hold"},
                        "cited_passage_ids": ["P1"],
                    },
                    {
                        "step_id": "step_2",
                        "title": "Circular Wait Forms",
                        "narration": "Both wait forever until R1 or R2 is released.",
                        "visual_caption": "Deadlock cycle active",
                        "active_elements": ["R1", "R2"],
                        "highlight_state": {"phase": "deadlock"},
                        "cited_passage_ids": ["P1"],
                    },
                ],
                "examples": ["Printer + Scanner mutual lock"],
                "interactive_questions": [
                    {"question": "Which Coffman condition closes the ring?", "answer": "Circular Wait"}
                ],
                "summary": "Releasing one resource breaks circular wait.",
                "practice_exercise": "Click Release R1 in the diagram.",
            }
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})
        # Malformed LLM output -> verifies deterministic grounded fallback!
        return httpx.Response(200, json={"choices": [{"message": {"content": "not valid json output"}}]})

    tc, _ = _make_omega_app(handler)
    ws = {"X-Workspace-Id": "ws_omega_lessons"}
    doc_id = _upload_cs_notes(tc, ws)

    res1 = tc.post(
        "/api/lessons/generate",
        json={"topic": "Operating Systems Deadlock", "doc_ids": [doc_id], "visual_hint": "os_deadlock"},
        headers=ws,
    )
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["visual_type"] == "os_deadlock"
    assert len(body1["steps"]) == 2
    assert body1["steps"][0]["highlight_state"]["phase"] == "hold"
    assert body1["grounded"] is True
    assert len(body1["citations"]) >= 1

    # Fallback path should still return valid verified tcp_handshake steps
    res2 = tc.post(
        "/api/lessons/generate",
        json={"topic": "TCP Three-Way Handshake", "doc_ids": [doc_id], "visual_hint": "tcp_handshake"},
        headers=ws,
    )
    assert res2.status_code == 200
    body2 = res2.json()
    assert body2["visual_type"] == "tcp_handshake"
    assert len(body2["steps"]) >= 3


def test_omega_visual_generate_and_allowlist_sanitization():
    def handler(request: httpx.Request) -> httpx.Response:
        # Attempt to smuggle unsupported visual type + raw SVG/script nodes
        payload = {
            "visual_type": "raw_html_script_hack",
            "title": "TCP Handshake Sequence",
            "summary": "SYN, SYN-ACK, ACK",
            "diagram_spec": {"nodes": [], "bad": "<script>alert(1)</script>"},
        }
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})

    tc, _ = _make_omega_app(handler)
    ws = {"X-Workspace-Id": "ws_omega_visual"}
    doc_id = _upload_cs_notes(tc, ws)

    res = tc.post(
        "/api/visual/generate",
        json={"question": "Explain the 3-way TCP handshake", "doc_ids": [doc_id]},
        headers=ws,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["visual_type"] == "tcp_handshake"
    assert "packets" in data["diagram_spec"]
    assert "<script>" not in json.dumps(data["diagram_spec"])


def test_omega_chat_answer_modes_and_optional_visual():
    captured_systems: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        sys_msg = body["messages"][0]["content"]
        captured_systems.append(sys_msg)
        if "Visual Specification Engine" in sys_msg:
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "visual_type": "db_normalization",
                                        "title": "1NF to 3NF",
                                        "summary": "Normalization progression",
                                        "diagram_spec": {"preset": "db_normalization"},
                                    }
                                )
                            }
                        }
                    ]
                },
            )
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": "1NF enforces atomic columns, 2NF removes partial dependencies, and 3NF removes transitive dependencies [P1]."
                        }
                    }
                ]
            },
        )

    tc, _ = _make_omega_app(handler)
    ws = {"X-Workspace-Id": "ws_omega_modes"}
    doc_id = _upload_cs_notes(tc, ws)

    res = tc.post(
        "/api/chat",
        json={
            "question": "Explain database normalization 1NF 2NF 3NF",
            "doc_id": doc_id,
            "answer_mode": "five_mark",
            "include_visual": True,
        },
        headers=ws,
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["answer_mode"] == "five_mark"
    assert payload["visual_spec"] is not None
    assert payload["visual_spec"]["visual_type"] == "db_normalization"
    assert any("Five-Mark Answer" in s for s in captured_systems)


def test_omega_exam_coach_podcast_and_tutor_analytics():
    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        sys_msg = body["messages"][0]["content"]
        if "Exam Answer Evaluator" in sys_msg:
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "score_out_of_10": 9,
                                        "verdict": "Strong explanation of Coffman conditions.",
                                        "strengths": ["Named circular wait"],
                                        "missing_points": ["Mention hold-and-wait release strategy"],
                                        "improved_outline": "1. Mutual exclusion ...",
                                        "cited_passage_ids": ["P1"],
                                    }
                                )
                            }
                        }
                    ]
                },
            )
        if "Exam Coach" in sys_msg:
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "items": [
                                            {
                                                "question": "State Coffman's 4 deadlock conditions.",
                                                "marks": "5 Marks",
                                                "model_answer": "Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait [P1].",
                                                "key_terms": ["Mutual Exclusion", "Circular Wait"],
                                                "cited_passage_ids": ["P1"],
                                            }
                                        ]
                                    }
                                )
                            }
                        }
                    ]
                },
            )
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "title": "OS & Networking Recap",
                                    "chapters": [
                                        {
                                            "chapter_id": "ch_1",
                                            "title": "Breaking Deadlocks",
                                            "speaker": "Workshop Narrator",
                                            "narration": "Deadlock ends immediately if any circular wait resource is released.",
                                            "cited_passage_ids": ["P1"],
                                        }
                                    ],
                                }
                            )
                        }
                    }
                ]
            },
        )

    tc, _ = _make_omega_app(handler)
    ws = {"X-Workspace-Id": "ws_omega_coach"}
    doc_id = _upload_cs_notes(tc, ws)

    exam_q = tc.post(
        "/api/exam-coach",
        json={"topic": "Deadlocks", "doc_ids": [doc_id], "coach_mode": "five_mark"},
        headers=ws,
    )
    assert exam_q.status_code == 200
    assert len(exam_q.json()["items"]) == 1

    exam_eval = tc.post(
        "/api/exam-coach",
        json={
            "topic": "Deadlocks",
            "doc_ids": [doc_id],
            "coach_mode": "evaluate_answer",
            "question_prompt": "List conditions for deadlock.",
            "student_answer": "Mutual exclusion, hold and wait, no preemption, circular wait.",
        },
        headers=ws,
    )
    assert exam_eval.status_code == 200
    assert exam_eval.json()["evaluation"]["evaluation_badge"] == "AI-assisted rubric evaluation"
    assert exam_eval.json()["evaluation"]["score_out_of_10"] == 9

    pod = tc.post(
        "/api/podcast/generate",
        json={"topic": "Deadlocks & TCP", "doc_ids": [doc_id]},
        headers=ws,
    )
    assert pod.status_code == 200
    assert len(pod.json()["chapters"]) == 1
    assert pod.json()["chapters"][0]["speaker"] == "Workshop Narrator"

    ev = tc.post(
        "/api/tutor/session-event",
        json={"topic": "OS Deadlock", "duration_seconds": 145, "language": "en", "turns_count": 4},
        headers=ws,
    )
    assert ev.status_code == 200
    assert ev.json()["recorded"] is True

    analytics = tc.get("/api/analytics", headers=ws)
    assert analytics.status_code == 200
    a = analytics.json()
    assert a["voice_tutor_sessions_count"] == 1
    assert a["study_streak_days"] >= 1
    assert "strictly database-backed" in a["mastery_formula"]
