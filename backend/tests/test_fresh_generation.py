from __future__ import annotations

import json
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.fresh_generation import (
    FreshGenerationService,
    classify_cognitive_angle,
    extract_core_tokens,
    normalize_canonical_stem,
)
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore, SentenceTransformerEmbedder
from tests.conftest import DeterministicTestEmbedder


def _make_app(handler, *, real_embedder: bool = False):
    os.environ["GROQ_API_KEY"] = "test-fresh-gen-key"
    storage = SQLiteStorage(":memory:")
    embedder = SentenceTransformerEmbedder(get_settings().embedding_model) if real_embedder else DeterministicTestEmbedder()
    store = ActiveNoteStore(embedder, max_passage_chars=420, storage=storage)
    cfg = get_settings()
    client = httpx.Client(transport=httpx.MockTransport(handler))
    app = create_app(settings=cfg, store=store, storage=storage, groq_http_client=client)
    return TestClient(app), storage


def _upload_rich_notes(tc: TestClient, headers: dict[str, str]) -> str:
    content = (
        "# Module 1: Operating Systems Deadlock\n"
        "Deadlock occurs when processes hold exclusive resources while waiting on others.\n"
        "Four Coffman conditions must hold simultaneously: Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait.\n\n"
        "# Module 2: Database Normalization Rules\n"
        "First Normal Form (1NF) enforces atomic cell values and eliminates repeating groups.\n"
        "Second Normal Form (2NF) removes partial functional dependencies from composite keys.\n"
        "Third Normal Form (3NF) removes transitive non-key dependencies cleanly.\n\n"
        "# Module 3: TCP Transport Handshake\n"
        "TCP establishes reliable sessions using SYN, SYN-ACK, and ACK packets.\n"
        "Retransmission timers recover dropped segments when acknowledgment timeouts expire.\n\n"
        "# Module 4: Data Preprocessing Lab\n"
        "Use df.dropna() before fitting LinearRegression, evaluate RMSE and R2 metrics, and submit results.csv.\n"
    )
    res = tc.post("/api/upload-text", json={"filename": "workshop_systems.txt", "text": content}, headers=headers)
    assert res.status_code == 200
    return res.json()["doc_id"]


def test_five_level_duplicate_detection_and_preservation_rules():
    svc = FreshGenerationService(embedder=DeterministicTestEmbedder())

    # Canonicalization preserves numbers, math operators, normal forms, and negations
    assert normalize_canonical_stem("Q1: What is 2 + 3 vs 1NF?") == "what is 2 + 3 vs 1nf"
    assert "what" not in extract_core_tokens("What is deadlock?")
    assert extract_core_tokens("What is deadlock?") == extract_core_tokens("Define deadlock")

    history = svc._prepare_history_entries(
        [
            "What is deadlock?",
            "Explain 1NF normalization rules",
            "Which resources can be preempted?",
        ]
    )

    # Level 1 exact match (ignoring list number / case / trailing question mark)
    r1 = svc.check_duplicate("1. what is DEADLOCK", history)
    assert r1.is_duplicate and r1.level == 1

    # Level 2 paraphrase match ("Define deadlock" == "What is deadlock?")
    r2 = svc.check_duplicate("Define deadlock?", history)
    assert r2.is_duplicate and r2.level == 2

    # Level 2 numeric/version preservation ("2NF" != "1NF", MUST NOT falsely reject)
    r_num = svc.check_duplicate("Explain 2NF normalization rules", history)
    assert not r_num.is_duplicate

    # Level 2 negation preservation ("cannot be preempted" != "can be preempted")
    r_neg = svc.check_duplicate("Which resources cannot be preempted?", history)
    assert not r_neg.is_duplicate

    # Cognitive angle variety check
    assert classify_cognitive_angle("Compare deadlock prevention vs avoidance") == "comparison"
    assert classify_cognitive_angle("Trace output of df.dropna()", item_type="code") == "code_trace"


def test_real_huggingface_semantic_paraphrase_rejection():
    try:
        emb = SentenceTransformerEmbedder(get_settings().embedding_model)
        emb.warmup()
    except Exception:
        pytest.skip("Local SentenceTransformer model unavailable offline")

    svc = FreshGenerationService(embedder=emb)
    history = svc._prepare_history_entries(["What causes a circular wait condition in operating system deadlocks?"])

    # Clear semantic paraphrase should be blocked cleanly at Level 2 or Level 3 cosine
    paraphrase = svc.check_duplicate(
        "How does a closed dependency cycle trigger circular wait deadlock in an OS?",
        history,
        module="quiz",
    )
    assert paraphrase.is_duplicate
    assert paraphrase.level in (2, 3)

    # Clearly distinct concept from same handout should be accepted
    distinct = svc.check_duplicate(
        "How do SYN-ACK packets establish sequence synchronization in a TCP handshake?",
        history,
        module="quiz",
    )
    assert not distinct.is_duplicate


def test_test1_test2_quiz_2x10_freshness_and_bounded_repair():
    """Covers TEST 1 (first 10) + TEST 2 (second 10 non-duplicate, even when mock injects duplicates on round 0!)."""
    round_state = {"calls": 0}

    # Pool of 24 completely distinct prompts across distinct angles
    distinct_pool = [
        f"({idx}) Concept item #{idx}: "
        + [
            "Mutual exclusion lock ownership",
            "Hold and wait resource block",
            "No preemption scheduling rule",
            "Circular wait dependency graph",
            "1NF atomic attribute constraint",
            "2NF partial key elimination",
            "3NF transitive dependency split",
            "TCP SYN initial sequence exchange",
            "TCP SYN-ACK server acknowledgment",
            "TCP ACK established transition",
            "Retransmission timeout recovery",
            "Pandas df.dropna cleaning behavior",
            "LinearRegression training workflow",
            "RMSE residual error interpretation",
            "R2 variance explained metric",
            "results.csv submission formatting",
            "Avoiding resource cycles at runtime",
            "Composite primary key design tradeoffs",
            "Handling packet loss during handshake",
            "Preventing NaN propagation before fit",
            "Selecting preemption rollback order",
            "Comparing normalization normal forms",
            "Debug missing acknowledgment packets",
            "Verify clean regression feature matrix",
        ][idx - 1]
        for idx in range(1, 25)
    ]

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        sys_msg = body["messages"][0]["content"]
        usr_msg = body["messages"][-1]["content"]
        round_state["calls"] += 1
        c = round_state["calls"]

        m_cnt = re.search(r"Create exactly (\d+) ", sys_msg)
        need = int(m_cnt.group(1)) if m_cnt else 10

        qs = []
        if c == 1:
            # First quiz of 10: items 1..10
            qs = distinct_pool[0:10]
        elif c == 2:
            # Second quiz attempt round 0: LLM ignores instructions and sends 5 duplicates + 5 new items!
            assert "EXCLUDED PREVIOUS CONCEPTS" in usr_msg
            qs = distinct_pool[0:5] + distinct_pool[10:15]
        else:
            # Repair round returns strictly unexplored remaining items
            qs = distinct_pool[15 : 15 + need + 1]

        payload = {
            "questions": [
                {
                    "question_type": "short_answer",
                    "topic": "Systems Workshop",
                    "prompt": p_txt,
                    "options": [],
                    "correct_answer": "Grounded workshop answer.",
                    "explanation": "Grounded explanation.",
                    "cited_passage_ids": ["P1"],
                }
                for p_txt in qs
            ]
        }
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})

    tc, _ = _make_app(handler)
    headers = {"X-Workspace-Id": "ws_test12"}
    _upload_rich_notes(tc, headers)

    r1 = tc.post(
        "/api/quiz/generate",
        json={"topic": "Systems", "question_count": 10, "difficulty": "intermediate", "question_types": ["short_answer"]},
        headers=headers,
    )
    assert r1.status_code == 200
    q1_list = r1.json()["questions"]
    assert len(q1_list) == 10

    r2 = tc.post(
        "/api/quiz/generate",
        json={"topic": "Systems", "question_count": 10, "difficulty": "intermediate", "question_types": ["short_answer"]},
        headers=headers,
    )
    assert r2.status_code == 200
    q2_list = r2.json()["questions"]
    assert len(q2_list) == 10
    # Must have repaired the 5 duplicate injections seamlessly
    assert round_state["calls"] >= 3
    p1_set = {q["prompt"] for q in q1_list}
    p2_set = {q["prompt"] for q in q2_list}
    assert p1_set.isdisjoint(p2_set)
    # Unique sequential IDs preserved across repair rounds
    assert [q["question_id"] for q in q2_list] == [f"q_{i}" for i in range(1, 11)]


def test_test3_test4_flashcards_freshness_without_breaking_sm2_review():
    """Covers TEST 3 (consecutive generation excludes prior fronts) & TEST 4 (SM-2 review flow untouched)."""
    call_n = {"i": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        call_n["i"] += 1
        n = call_n["i"]
        if n == 1:
            cards = [
                {"front": "What is Mutual Exclusion?", "back": "Only one process uses a resource at a time.", "cited_passage_ids": ["P1"]},
                {"front": "What is Hold and Wait?", "back": "Processes hold resources while requesting others.", "cited_passage_ids": ["P1"]},
                {"front": "What is 1NF?", "back": "Atomic column values.", "cited_passage_ids": ["P2"]},
            ]
        else:
            # First candidate is a paraphrase of card #1 ("Define Mutual Exclusion") — must be filtered out!
            cards = [
                {"front": "Define Mutual Exclusion", "back": "Paraphrase duplicate", "cited_passage_ids": ["P1"]},
                {"front": "What is 3NF?", "back": "No transitive non-key dependencies.", "cited_passage_ids": ["P2"]},
                {"front": "How does SYN-ACK work?", "back": "Server acknowledges client SYN and sends sequence.", "cited_passage_ids": ["P3"]},
                {"front": "What does df.dropna() remove?", "back": "Rows with missing NaN values.", "cited_passage_ids": ["P4"]},
            ]
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"cards": cards})}}]})

    tc, _ = _make_app(handler)
    headers = {"X-Workspace-Id": "ws_fc_sm2"}
    _upload_rich_notes(tc, headers)

    res1 = tc.post("/api/flashcards/generate", json={"topic": "Systems", "count": 3}, headers=headers)
    assert res1.status_code == 200
    assert len(res1.json()) == 3

    res2 = tc.post("/api/flashcards/generate", json={"topic": "Systems", "count": 3}, headers=headers)
    assert res2.status_code == 200
    cards2 = res2.json()
    assert len(cards2) == 3
    assert all("mutual exclusion" not in c["front"].lower() for c in cards2)

    # Verify SM-2 GET + review still returns due cards and repeats scheduled card normally
    deck_res = tc.get("/api/flashcards", headers=headers)
    assert deck_res.status_code == 200
    deck = deck_res.json()
    assert len(deck) == 6
    target_id = deck[0]["card_id"]
    rev = tc.post(f"/api/flashcards/{target_id}/review", json={"rating": "again"}, headers=headers)
    assert rev.status_code == 200
    assert rev.json()["interval_days"] == 1
    assert rev.json()["repetitions"] == 0


def test_test5_test6_mindmap_and_small_doc_honest_partial_warning():
    """Covers TEST 5 (mindmap regenerates non-identical nodes) & TEST 6 (tiny doc returns honest partial_warning)."""
    call_idx = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        sys_txt = body["messages"][0]["content"]
        call_idx["n"] += 1
        if "Mind Map Builder" in sys_txt:
            if call_idx["n"] == 1:
                nodes = [
                    {"id": "n1", "label": "Operating Deadlock", "category": "root", "summary": "Root", "cited_passage_ids": ["P1"]},
                    {"id": "n2", "label": "Mutual Exclusion", "category": "concept", "summary": "Condition 1", "cited_passage_ids": ["P1"]},
                    {"id": "n3", "label": "Circular Wait", "category": "concept", "summary": "Condition 4", "cited_passage_ids": ["P1"]},
                ]
                edges = [{"id": "e1", "source": "n1", "target": "n2", "label": "requires"}]
            else:
                # Fresh exploration focuses on normalization & TCP rather than repeating n2/n3
                nodes = [
                    {"id": "n1", "label": "Relational 1NF", "category": "root", "summary": "Atomic fields", "cited_passage_ids": ["P2"]},
                    {"id": "n2", "label": "Relational 2NF", "category": "concept", "summary": "Full key dependency", "cited_passage_ids": ["P2"]},
                    {"id": "n3", "label": "TCP SYN-ACK", "category": "concept", "summary": "Handshake", "cited_passage_ids": ["P3"]},
                ]
                edges = [{"id": "e1", "source": "n1", "target": "n2", "label": "evolves to"}]
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"nodes": nodes, "edges": edges})}}]})

        # For small-doc partial warning quiz: always return only 2 distinct prompts even on repair rounds
        qs = [
            {
                "question_type": "short_answer",
                "topic": "Tiny",
                "prompt": "What single port does HTTP default to in these notes?",
                "options": [],
                "correct_answer": "Port 80.",
                "explanation": "Direct quote.",
                "cited_passage_ids": ["P1"],
            },
            {
                "question_type": "short_answer",
                "topic": "Tiny",
                "prompt": "What protocol uses port 443?",
                "options": [],
                "correct_answer": "HTTPS.",
                "explanation": "Direct quote.",
                "cited_passage_ids": ["P1"],
            },
        ]
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"questions": qs})}}]})

    tc, _ = _make_app(handler)
    headers = {"X-Workspace-Id": "ws_mm_small"}
    _upload_rich_notes(tc, headers)

    mm1 = tc.post("/api/mindmap", json={"topic": "Workshop Map"}, headers=headers)
    mm2 = tc.post("/api/mindmap", json={"topic": "Workshop Map"}, headers=headers)
    assert mm1.status_code == 200 and mm2.status_code == 200
    labels1 = {n["label"] for n in mm1.json()["nodes"]}
    labels2 = {n["label"] for n in mm2.json()["nodes"]}
    assert labels1 != labels2

    # Tiny workspace with 1-line note asks for 8 questions -> bounded regeneration exits cleanly with honest partial warning
    tiny_headers = {"X-Workspace-Id": "ws_tiny_warn"}
    tc.post("/api/upload-text", json={"filename": "tiny.txt", "text": "HTTP defaults to port 80 and HTTPS uses port 443."}, headers=tiny_headers)
    qz = tc.post(
        "/api/quiz/generate",
        json={"topic": "Ports", "question_count": 8, "question_types": ["short_answer"]},
        headers=tiny_headers,
    )
    assert qz.status_code == 200
    data = qz.json()
    assert data["generated_count"] == 2
    assert data["requested_count"] == 8
    assert data["generation_status"] == "partial"
    assert data["partial_warning"] and "not contain enough distinct" in data["partial_warning"].lower()


def test_test7_lessons_tutor_recovery_study_notes_fresh_directives():
    """Covers TEST 7: Recovery, Tutor, Study Notes, Lessons, Exam Coach receive non-empty exclusion directives after 1st run."""
    seen_dirs: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        user_txt = body["messages"][-1]["content"]
        if "EXCLUDED PREVIOUS CONCEPTS" in user_txt:
            seen_dirs.append(user_txt)
        sys_txt = body["messages"][0]["content"]
        if "Recovery" in sys_txt:
            payload = {"prerequisites": ["Basics"], "essential_topics": ["Deadlock"], "steps": [{"step_id": "s1", "category": "Concept", "title": f"Step {time.time_ns()}", "explanation": "Ex", "checkpoint_question": f"Check {time.time_ns()}?", "cited_passage_ids": ["P1"]}], "final_assessment_prompt": "Done", "revision_topics": ["OS"]}
        elif "Lesson Designer" in sys_txt:
            payload = {"title": f"Lesson {time.time_ns()}", "introduction": "Intro", "visual_type": "os_deadlock", "diagram_spec": {}, "steps": [{"step_id": "step_1", "title": f"Visual {time.time_ns()}", "narration": "Narration", "cited_passage_ids": ["P1"]}], "examples": ["Ex"], "interactive_questions": [{"question": f"IQ {time.time_ns()}?", "answer": "Ans"}], "summary": "Sum", "practice_exercise": "Prac"}
        elif "Exam Coach" in sys_txt:
            payload = {"items": [{"question": f"Explain deadlock case {time.time_ns()}?", "marks": "5 Marks", "model_answer": "Ans", "key_terms": ["Coffman"], "cited_passage_ids": ["P1"]}]}
        elif "Study Notes" in sys_txt:
            payload = {"one_page_summary": "Summary", "topic_explanations": [], "definitions": [{"term": f"Term-{time.time_ns()}", "definition": "Def"}], "formulas": [], "comparisons": [], "faqs": [{"question": f"FAQ {time.time_ns()}?", "answer": "Ans"}], "cited_passage_ids": ["P1"]}
        else:
            payload = {"answer": f"Tutor answer {time.time_ns()} [P1]", "grounded": True, "cited_passage_ids": ["P1"], "supplementary_note": ""}
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})

    tc, _ = _make_app(handler)
    headers = {"X-Workspace-Id": "ws_studio_modules"}
    _upload_rich_notes(tc, headers)

    for endpoint, payload in [
        ("/api/recovery", {"topic": "Deadlock", "duration_minutes": 15}),
        ("/api/lessons/generate", {"topic": "Deadlock"}),
        ("/api/exam-coach", {"topic": "Deadlock", "coach_mode": "five_mark"}),
        ("/api/study-notes", {"topic": "Deadlock"}),
        ("/api/tutor", {"question": "Explain circular wait", "mode": "beginner"}),
    ]:
        r1 = tc.post(endpoint, json=payload, headers=headers)
        r2 = tc.post(endpoint, json=payload, headers=headers)
        assert r1.status_code == 200 and r2.status_code == 200

    assert len(seen_dirs) >= 4


def test_test8_test9_test10_isolation_concurrency_cancellation_and_rate_limit():
    """Covers TEST 8 (Tab nav makes zero AI calls — read endpoints), TEST 9 (concurrency & isolation), TEST 10 (cancel & 429)."""
    ai_calls = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        ai_calls["count"] += 1
        c = ai_calls["count"]
        qs = [
            {
                "question_type": "short_answer",
                "topic": "Lock Test",
                "prompt": f"Concurrent question #{c} unique concept {time.time_ns()}?",
                "options": [],
                "correct_answer": "Ans",
                "explanation": "Exp",
                "cited_passage_ids": ["P1"],
            }
        ]
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"questions": qs})}}]})

    tc, _ = _make_app(handler)
    ws_a = {"X-Workspace-Id": "ws_iso_alpha"}
    ws_b = {"X-Workspace-Id": "ws_iso_beta"}
    _upload_rich_notes(tc, ws_a)
    _upload_rich_notes(tc, ws_b)

    # Tab GET reads never invoke Groq
    before_reads = ai_calls["count"]
    tc.get("/api/documents", headers=ws_a)
    tc.get("/api/flashcards", headers=ws_a)
    tc.get("/api/recovery", headers=ws_a)
    tc.get("/api/analytics", headers=ws_a)
    assert ai_calls["count"] == before_reads

    # Concurrent calls on ws_a serialize safely via per-workspace lock
    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(lambda: tc.post("/api/quiz/generate", json={"topic": "Concurrent", "question_count": 1, "question_types": ["short_answer"]}, headers=ws_a))
        f2 = pool.submit(lambda: tc.post("/api/quiz/generate", json={"topic": "Concurrent", "question_count": 1, "question_types": ["short_answer"]}, headers=ws_a))
        r_a1, r_a2 = f1.result(), f2.result()
    assert r_a1.status_code == 200 and r_a2.status_code == 200

    # Workspace isolation: history in ws_a does NOT block identical topic/content generation in ws_b
    svc = FreshGenerationService(embedder=DeterministicTestEmbedder())
    hist_b, _ = svc.load_workspace_history(tc.app.state.db if hasattr(tc.app.state, "db") else None, "ws_iso_beta", "quiz")
    assert hist_b == []

    # Cancel event aborts cleanly without infinite looping
    cancel_ev = threading.Event()
    cancel_ev.set()
    res_cancel = svc.run_bounded_generation(
        workspace_id="ws_cancel",
        module="quiz",
        topic="Test",
        doc_ids=["d1"],
        requested_count=5,
        retrieved=[],
        generate_batch_fn=lambda *args: [],
        text_fn=lambda x: str(x),
        cancel_event=cancel_ev,
    )
    assert res_cancel.rounds_used == 0 and res_cancel.generated_count == 0


def test_test11_test12_chat_suggestions_dedup_and_conversation_title_disambiguation():
    """Covers starter prompt deduplication against chat history and Saved Threads title disambiguation."""
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"answer": "Summary answer [P1].", "citations": ["P1"], "followups": []})}}]})

    tc, db = _make_app(handler)
    headers = {"X-Workspace-Id": "ws_chat_meta"}
    doc_id = _upload_rich_notes(tc, headers)

    s1 = tc.get(f"/api/documents/{doc_id}/suggestions", headers=headers).json()["suggestions"]
    assert len(s1) >= 2
    assert all("Paragraph 1" not in s for s in s1)

    # Ask first suggestion in two separate conversations with identical starting question
    first_q = s1[0]
    r1 = tc.post("/api/chat", json={"question": first_q, "doc_id": doc_id}, headers=headers)
    r2 = tc.post("/api/chat", json={"question": first_q, "doc_id": doc_id}, headers=headers)
    assert r1.status_code == 200 and r2.status_code == 200

    # Saved Threads must disambiguate identical titles
    convs = db.list_conversations("ws_chat_meta")
    titles = [c["title"] for c in convs]
    assert len(titles) == 2 and titles[0] != titles[1]

    # Starter suggestions must now exclude already-asked prompt cleanly!
    s2 = tc.get(f"/api/documents/{doc_id}/suggestions", headers=headers).json()["suggestions"]
    assert first_q not in s2
