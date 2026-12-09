from __future__ import annotations

import os
import json
import re
import time
import threading

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore
from tests.conftest import DeterministicTestEmbedder


def _make_studio_app(handler):
    os.environ["GROQ_API_KEY"] = "test-key-phase8"
    storage = SQLiteStorage(":memory:")
    store = ActiveNoteStore(DeterministicTestEmbedder(), max_passage_chars=500, storage=storage)
    cfg = get_settings()
    transport = httpx.MockTransport(handler)
    client = httpx.Client(transport=transport)
    app = create_app(settings=cfg, store=store, storage=storage, groq_http_client=client)
    return TestClient(app), storage


def _upload_sample_notes(tc: TestClient, headers: dict[str, str]) -> str:
    content = (
        "# Session 1: Linear Regression & Cleaning\n"
        "Use df.dropna() to drop missing rows before fitting sklearn LinearRegression.\n"
        "Submit results.csv after Lab 2 using lowercase snake_case column headers.\n\n"
        "# Session 2: Model Evaluation Metrics\n"
        "Use Root Mean Squared Error (RMSE) and R-squared (R2) to evaluate regression residuals.\n"
        "Split datasets using train_test_split(test_size=0.2, random_state=42).\n"
    )
    res = tc.post("/api/upload-text", json={"filename": "ml_workshop.txt", "text": content}, headers=headers)
    assert res.status_code == 200
    return res.json()["doc_id"]


def test_flashcards_custom_counts_and_batch_dedup_up_to_100():
    seq_counter = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        user_msg = body["messages"][-1]["content"]
        match = re.search(r"EXACTLY\s+(\d+)\s+unique", user_msg)
        batch_need = int(match.group(1)) if match else 6
        cards = []
        # Inject an intentional duplicate of card #1 in later batches to verify dedup!
        if seq_counter["n"] > 0:
            cards.append(
                {
                    "front": "Concept Question #1?",
                    "back": "Duplicate should be filtered.",
                    "difficulty": "easy",
                    "cited_passage_ids": ["P1"],
                }
            )
        for _ in range(batch_need + 1):
            seq_counter["n"] += 1
            idx = seq_counter["n"]
            cards.append(
                {
                    "front": f"Concept Question #{idx}?",
                    "back": f"Grounded answer #{idx} from Lab notes.",
                    "difficulty": "medium",
                    "hint": f"Hint #{idx}",
                    "example": f"Example #{idx}",
                    "explanation": f"Explanation #{idx}",
                    "cited_passage_ids": ["P1", "FABRICATED_999"],
                }
            )
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"cards": cards})}}]})

    tc, _ = _make_studio_app(handler)
    ws_headers = {"X-Workspace-Id": "ws_fc_boundaries"}
    _upload_sample_notes(tc, ws_headers)

    for target_count in (1, 5, 10, 17, 30, 50, 100):
        res = tc.post(
            "/api/flashcards/generate",
            json={
                "topic": "Linear Regression",
                "count": target_count,
                "card_style": "qa",
                "difficulty": "medium",
                "include_hints": True,
                "include_examples": True,
                "append_to_deck": True,
            },
            headers=ws_headers,
        )
        assert res.status_code == 200, f"failed for count={target_count}: {res.text}"
        items = res.json()
        assert len(items) == target_count
        assert len({c["front"] for c in items}) == target_count
        assert all(c["hint"] is not None for c in items)
        assert all(c["example"] is not None for c in items)
        assert all(
            all(cit["passage_id"] != "FABRICATED_999" for cit in c["citations"])
            for c in items
        )


def test_flashcards_and_quiz_reject_invalid_counts_and_floats():
    def handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    tc, _ = _make_studio_app(handler)
    ws_headers = {"X-Workspace-Id": "ws_invalid_bounds"}
    _upload_sample_notes(tc, ws_headers)

    for bad_count in (0, -1, 101, 3.5, "ten", True):
        res = tc.post("/api/flashcards/generate", json={"topic": "T", "count": bad_count}, headers=ws_headers)
        assert res.status_code == 422, f"Expected 422 for flashcard count={bad_count}, got {res.status_code}"

    for bad_q in (0, -3, 51, 4.5, "five", False):
        res = tc.post("/api/quiz/generate", json={"topic": "T", "question_count": bad_q}, headers=ws_headers)
        assert res.status_code == 422, f"Expected 422 for quiz count={bad_q}, got {res.status_code}"


def test_flashcards_append_preserves_sm2_history_and_stops_honestly_on_429_or_insufficient():
    call_count = {"n": 0}

    def rate_limit_second_batch(request: httpx.Request) -> httpx.Response:
        call_count["n"] += 1
        if call_count["n"] == 1:
            cards = [
                {
                    "front": "Seed Initial Card 0",
                    "back": "Verified seed answer",
                    "difficulty": "easy",
                    "cited_passage_ids": ["P1"],
                }
            ]
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"cards": cards})}}]})
        if call_count["n"] == 2:
            cards = [
                {
                    "front": f"Batch 1 Card {i}",
                    "back": f"Verified answer {i}",
                    "difficulty": "easy",
                    "cited_passage_ids": ["P1"],
                }
                for i in range(1, 11)
            ]
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"cards": cards})}}]})
        return httpx.Response(
            429,
            headers={"x-should-retry": "false"},
            json={"error": {"message": "rate_limit_exceeded"}},
        )

    tc, _ = _make_studio_app(rate_limit_second_batch)
    ws_headers = {"X-Workspace-Id": "ws_partial_429"}
    _upload_sample_notes(tc, ws_headers)

    # First create 1 card and review it so it has non-default SM-2 repetition/interval
    first_res = tc.post("/api/flashcards/generate", json={"topic": "Cleanup", "count": 1}, headers=ws_headers)
    assert first_res.status_code == 200
    first_card_id = first_res.json()[0]["card_id"]
    rev = tc.post(f"/api/flashcards/{first_card_id}/review", json={"rating": "easy"}, headers=ws_headers)
    assert rev.status_code == 200
    assert rev.json()["repetitions"] == 1
    assert rev.json()["interval_days"] >= 4

    # Batch 2 generates 10 cards, Batch 3 hits 429
    partial_res = tc.post(
        "/api/flashcards/generate",
        json={"topic": "Cleanup", "count": 20, "append_to_deck": True},
        headers=ws_headers,
    )
    assert partial_res.status_code == 200
    assert partial_res.headers.get("X-Generation-Status") == "partial"
    assert len(partial_res.json()) == 10

    # Ensure existing card retained SM-2 repetitions and interval cleanly!
    all_deck = tc.get("/api/flashcards", headers=ws_headers).json()
    assert len(all_deck) == 11
    reviewed_card = next(c for c in all_deck if c["card_id"] == first_card_id)
    assert reviewed_card["repetitions"] == 1
    assert reviewed_card["interval_days"] >= 4


def test_quiz_custom_counts_extended_types_exam_key_holdback_and_deterministic_grading():
    q_seq = {"n": 0}

    def quiz_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        sys_msg = body["messages"][0]["content"]
        user_msg = body["messages"][-1]["content"]
        if "score" in sys_msg.lower() or "evaluate" in sys_msg.lower() or "score_fraction" in user_msg:
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "score_fraction": 1.0,
                                        "is_correct": True,
                                        "feedback": "Correct parameter usage for train_test_split.",
                                    }
                                )
                            }
                        }
                    ]
                },
            )
        match = re.search(r"EXACTLY\s+(\d+)\s+grounded", user_msg)
        batch_need = int(match.group(1)) if match else 4
        out = []
        cycle = ["mcq", "multi_select", "true_false", "fill_blank", "code"]
        for i in range(batch_need):
            q_seq["n"] += 1
            idx = q_seq["n"]
            qtype = cycle[i % len(cycle)]
            if qtype == "multi_select":
                out.append(
                    {
                        "question_type": "multi_select",
                        "topic": "Evaluation",
                        "difficulty": "medium",
                        "prompt": f"Multi #{idx}: Which evaluation metrics measure regression?",
                        "options": ["RMSE", "R2", "DNS", "ARP"],
                        "correct_answers": ["RMSE", "R2"],
                        "correct_answer": "RMSE | R2",
                        "explanation": "RMSE and R2 evaluate regression residuals.",
                        "cited_passage_ids": ["P2"],
                    }
                )
            elif qtype == "fill_blank":
                out.append(
                    {
                        "question_type": "fill_blank",
                        "topic": "Cleaning",
                        "difficulty": "easy",
                        "prompt": f"Blank #{idx}: Drop missing rows with df.____().",
                        "options": [],
                        "correct_answer": "dropna",
                        "explanation": "Use df.dropna() per Session 1.",
                        "cited_passage_ids": ["P1"],
                    }
                )
            elif qtype == "true_false":
                out.append(
                    {
                        "question_type": "true_false",
                        "topic": "Cleaning",
                        "difficulty": "easy",
                        "prompt": f"TF #{idx}: Lab 2 submits results.csv.",
                        "options": ["True", "False"],
                        "correct_answer": "True",
                        "explanation": "Session 1 explicitly specifies results.csv.",
                        "cited_passage_ids": ["P1"],
                    }
                )
            elif qtype == "code":
                out.append(
                    {
                        "question_type": "code",
                        "topic": "Splitting",
                        "difficulty": "hard",
                        "prompt": f"Code #{idx}: Write the train_test_split call.",
                        "options": [],
                        "correct_answer": "train_test_split(test_size=0.2, random_state=42)",
                        "explanation": "Splits with 20% test size.",
                        "cited_passage_ids": ["P2"],
                    }
                )
            else:
                out.append(
                    {
                        "question_type": "mcq",
                        "topic": "Cleaning",
                        "difficulty": "easy",
                        "prompt": f"MCQ #{idx}: Which file is submitted after Lab 2?",
                        "options": ["results.csv", "temp.txt", "raw.pdf", "debug.log"],
                        "correct_answer": "results.csv",
                        "explanation": "Session 1 requires results.csv.",
                        "cited_passage_ids": ["P1"],
                    }
                )
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"questions": out})}}]})

    tc, _ = _make_studio_app(quiz_handler)
    ws_headers = {"X-Workspace-Id": "ws_quiz_v8"}
    _upload_sample_notes(tc, ws_headers)

    # Test 50-question Exam Mode generation across mixed types
    q_res = tc.post(
        "/api/quiz/generate",
        json={
            "topic": "ML Workshop Full Exam",
            "question_count": 50,
            "difficulty": "mixed",
            "question_types": ["mixed"],
            "mode": "exam",
            "time_limit_minutes": 45,
        },
        headers=ws_headers,
    )
    assert q_res.status_code == 200
    body = q_res.json()
    assert body["mode"] == "exam"
    assert body["time_limit_minutes"] == 45
    assert body["requested_count"] == 50
    assert body["generated_count"] == 50
    assert len(body["questions"]) == 50
    # Server-side holdback check: answer keys NEVER leaked before submit!
    raw_text = json.dumps(body)
    assert "correct_answer" not in raw_text
    assert "correct_answers" not in raw_text
    assert "explanation" not in raw_text

    # Test deterministic grading on small mixed quiz including multi_select + fill_blank + code
    sm_res = tc.post(
        "/api/quiz/generate",
        json={
            "topic": "Mixed Formats",
            "question_count": 5,
            "difficulty": "mixed",
            "question_types": ["mcq", "multi_select", "true_false", "fill_blank", "code"],
            "mode": "exam",
        },
        headers=ws_headers,
    )
    assert sm_res.status_code == 200
    sm = sm_res.json()
    answers = {}
    for q in sm["questions"]:
        qt = q["question_type"]
        if qt == "mcq":
            answers[q["question_id"]] = "results.csv"
        elif qt == "multi_select":
            # Reversed order verifies unordered deterministic set grading!
            answers[q["question_id"]] = ["R2", "RMSE"]
        elif qt == "true_false":
            answers[q["question_id"]] = "True"
        elif qt == "fill_blank":
            answers[q["question_id"]] = "DROPNA"
        else:
            answers[q["question_id"]] = "train_test_split test_size 0.2 random_state 42"

    sub = tc.post(
        "/api/quiz/submit",
        json={"quiz_id": sm["quiz_id"], "answers": answers, "elapsed_seconds": 65},
        headers=ws_headers,
    )
    assert sub.status_code == 200
    sdata = sub.json()
    assert sdata["score_pct"] == 100.0
    by_type = {r["question_type"]: r for r in sdata["results"]}
    assert by_type["multi_select"]["scoring_method"] == "deterministic"
    assert by_type["fill_blank"]["scoring_method"] == "deterministic"
    assert "AI-assisted / rubric evaluation" in by_type["code"]["feedback"]


def test_progressive_batch_job_cancellation_preserves_verified_partial_cards():
    batch_num = {"n": 0}
    first_done = threading.Event()
    proceed_second = threading.Event()

    def slow_batch_handler(request: httpx.Request) -> httpx.Response:
        batch_num["n"] += 1
        if batch_num["n"] == 1:
            cards = [
                {
                    "front": f"Job Card {i}",
                    "back": f"Job Answer {i}",
                    "difficulty": "medium",
                    "cited_passage_ids": ["P1"],
                }
                for i in range(1, 11)
            ]
            resp = httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"cards": cards})}}]})
            first_done.set()
            return resp
        proceed_second.wait(timeout=1.5)
        cards = [
            {
                "front": f"Job Card {i}",
                "back": f"Job Answer {i}",
                "difficulty": "medium",
                "cited_passage_ids": ["P1"],
            }
            for i in range(11, 21)
        ]
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"cards": cards})}}]})

    tc, _ = _make_studio_app(slow_batch_handler)
    ws_headers = {"X-Workspace-Id": "ws_job_cancel"}
    _upload_sample_notes(tc, ws_headers)

    job_res = tc.post(
        "/api/generation/jobs",
        json={"target": "flashcards", "flashcards": {"topic": "Linear Regression", "count": 30}},
        headers=ws_headers,
    )
    assert job_res.status_code == 200
    job_id = job_res.json()["job_id"]

    assert first_done.wait(timeout=3.0)
    time.sleep(0.05)
    cancel_res = tc.post(f"/api/generation/jobs/{job_id}/cancel", headers=ws_headers)
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"
    proceed_second.set()

    # Wait briefly for worker thread to save partial verified batch
    for _ in range(25):
        poll = tc.get(f"/api/generation/jobs/{job_id}", headers=ws_headers).json()
        if poll["generated_count"] >= 10:
            break
        time.sleep(0.04)

    saved_cards = tc.get("/api/flashcards", headers=ws_headers).json()
    assert 10 <= len(saved_cards) < 30


def test_extended_recovery_tutor_mindmap_notes_and_legacy_defaults():
    def studio_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        user_msg = body["messages"][-1]["content"]
        sys_msg = body["messages"][0]["content"]
        if "recovery roadmap" in sys_msg.lower() or "catch-up roadmap" in user_msg.lower() or "Missed Workshop Recovery Engine" in sys_msg:
            payload = {
                "prerequisites": ["pandas"],
                "essential_topics": ["dropna"],
                "steps": [
                    {
                        "step_id": "s1",
                        "category": "Concept",
                        "title": "Clean rows",
                        "explanation": "Use df.dropna().",
                        "cited_passage_ids": ["P1"],
                    }
                ],
                "final_assessment_prompt": "Check results.csv.",
                "revision_topics": ["RMSE"],
            }
        elif "concept map" in sys_msg.lower():
            payload = {
                "nodes": [
                    {"id": "n1", "label": "Regression", "summary": "Linear fit", "level": "core", "cited_passage_ids": ["P1"]},
                    {"id": "n2", "label": "RMSE", "summary": "Error metric", "level": "concept", "cited_passage_ids": ["P2"]},
                ],
                "edges": [{"id": "e1", "source": "n1", "target": "n2", "label": "evaluated by", "evidence_kind": "documented"}],
            }
        elif "study guide" in sys_msg.lower():
            payload = {
                "one_page_summary": "Summary of Lab 1 and 2.",
                "topic_explanations": [{"title": "Cleaning", "summary": "Drop nulls with df.dropna()."}],
                "definitions": [{"term": "RMSE", "definition": "Root Mean Squared Error"}],
                "formulas": ["RMSE = sqrt(mean((y - y_hat)^2))"],
                "comparisons": [],
                "faqs": [],
                "cited_passage_ids": ["P1", "P2"],
            }
        elif "tutor" in sys_msg.lower():
            payload = {"answer": "Think of df.dropna() like removing blank pages. [P1]", "cited_passage_ids": ["P1"]}
        else:
            payload = {"answer": "Submit results.csv. [P1]", "grounded": True, "evidence_status": "supported", "cited_passage_ids": ["P1"], "suggested_followups": []}
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})

    tc, _ = _make_studio_app(studio_handler)
    ws_headers = {"X-Workspace-Id": "ws_ext_studio"}
    _upload_sample_notes(tc, ws_headers)

    rec = tc.post(
        "/api/recovery",
        json={"topic": "ML Catchup", "duration_minutes": 90, "target_steps": 6, "depth": "deep_mastery", "practice_count": 5},
        headers=ws_headers,
    )
    assert rec.status_code == 200
    assert rec.json()["duration_minutes"] == 90

    tut = tc.post(
        "/api/tutor",
        json={"question": "Explain dropna", "mode": "analogy", "example_count": 2, "practice_count": 2},
        headers=ws_headers,
    )
    assert tut.status_code == 200
    assert tut.json()["mode"] == "analogy"

    mm = tc.post("/api/mindmap", json={"topic": "Regression", "concept_count": 15, "depth": "detailed"}, headers=ws_headers)
    assert mm.status_code == 200
    assert len(mm.json()["nodes"]) >= 2

    sn = tc.post(
        "/api/study-notes",
        json={"topic": "Regression", "detail_level": "comprehensive", "format_style": "cornell"},
        headers=ws_headers,
    )
    assert sn.status_code == 200
    assert "RMSE" in sn.json()["definitions"][0]["term"]

    chat_res = tc.post(
        "/api/chat",
        json={"question": "What file do I hand in?", "response_length": "concise"},
        headers=ws_headers,
    )
    assert chat_res.status_code == 200
    assert chat_res.json()["grounded"] is True


def test_batched_quiz_resolves_letter_mcq_multi_select_and_true_false_variants():
    def letter_handler(request: httpx.Request) -> httpx.Response:
        payload = {
            "questions": [
                {
                    "question_type": "mcq",
                    "topic": "Lab 2",
                    "difficulty": "medium",
                    "prompt": "Which CSV file is required?",
                    "options": ["notes.txt", "results.csv", "draft.md", "log.txt"],
                    "correct_answer": "B",
                    "explanation": "B is results.csv.",
                    "cited_passage_ids": ["P1"],
                },
                {
                    "question_type": "multi_select",
                    "topic": "Metrics",
                    "difficulty": "medium",
                    "prompt": "Select the regression metrics evaluated in notes:",
                    "options": ["RMSE", "UDP", "R2", "DNS"],
                    "correct_answers": ["A", "Option C"],
                    "correct_answer": "A | C",
                    "explanation": "RMSE and R2.",
                    "cited_passage_ids": ["P2"],
                },
                {
                    "question_type": "true_false",
                    "topic": "Cleaning",
                    "difficulty": "easy",
                    "prompt": "df.dropna() removes null rows.",
                    "options": ["true", "false"],
                    "correct_answer": "true",
                    "explanation": "True per Lab 1.",
                    "cited_passage_ids": ["P1"],
                },
            ]
        }
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})

    tc, _ = _make_studio_app(letter_handler)
    ws_headers = {"X-Workspace-Id": "ws_quiz_letters"}
    _upload_sample_notes(tc, ws_headers)

    gen = tc.post(
        "/api/quiz/generate",
        json={
            "topic": "Letters & Normalized Answers",
            "question_count": 3,
            "difficulty": "mixed",
            "question_types": ["mcq", "multi_select", "true_false"],
            "mode": "exam",
        },
        headers=ws_headers,
    )
    assert gen.status_code == 200
    questions = gen.json()["questions"]
    ans = {}
    for q in questions:
        if q["question_type"] == "mcq":
            ans[q["question_id"]] = "results.csv"
        elif q["question_type"] == "multi_select":
            ans[q["question_id"]] = ["RMSE", "R2"]
        else:
            assert q["options"] == ["True", "False"]
            ans[q["question_id"]] = "True"

    sub = tc.post(
        "/api/quiz/submit",
        json={"quiz_id": gen.json()["quiz_id"], "answers": ans},
        headers=ws_headers,
    )
    assert sub.status_code == 200
    sdata = sub.json()
    assert sdata["score_pct"] == 100.0
    assert sdata["correct_count"] == 3
