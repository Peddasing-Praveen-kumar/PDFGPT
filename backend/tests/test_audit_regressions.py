from __future__ import annotations

import json
import sqlite3
import typing
from dataclasses import replace

import httpx
from fastapi.testclient import TestClient

from app.config import get_groq_env_status, get_settings
from app.generation_studio import GenerationJobManager
from app.main import create_app
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore
from tests.conftest import DeterministicTestEmbedder


def test_config_get_type_hints_valid():
    hints = typing.get_type_hints(get_groq_env_status)
    assert "return" in hints


def test_storage_fail_does_not_corrupt_in_memory_active_doc(tmp_path):
    db = SQLiteStorage(str(tmp_path / "splitbrain.db"))
    store = ActiveNoteStore(DeterministicTestEmbedder(), storage=db)

    doc_a = store.replace_with_pasted_text(
        filename="doc_a.txt",
        text="Section 1: Alpha\nAlpha uses protocol port 7001 in workshop A.",
        workspace_id="ws_atomic",
    )
    assert store.get_active_metadata(workspace_id="ws_atomic").doc_id == doc_a.doc_id

    orig_save = db.save_document

    def failing_save(*args, **kwargs):
        raise RuntimeError("simulated disk full")

    db.save_document = failing_save
    try:
        try:
            store.replace_with_pasted_text(
                filename="doc_b.txt",
                text="Section 1: Beta\nBeta uses port 8002.",
                workspace_id="ws_atomic",
            )
            assert False, "Expected RuntimeError from failing save_document"
        except RuntimeError:
            pass
    finally:
        db.save_document = orig_save

    # In-memory store MUST still point exclusively to doc_a!
    active_after = store.get_active_metadata(workspace_id="ws_atomic")
    assert active_after is not None
    assert active_after.doc_id == doc_a.doc_id
    all_docs = store.list_documents(workspace_id="ws_atomic")
    assert [d.doc_id for d in all_docs] == [doc_a.doc_id]


def test_upload_bounded_stream_rejects_oversized_early(tmp_path):
    cfg = replace(
        get_settings(),
        sqlite_path=str(tmp_path / "upload_cap.db"),
        max_upload_mb=1,
        rate_limit_rpm=0,
    )
    app = create_app(
        settings=cfg,
        store=ActiveNoteStore(DeterministicTestEmbedder(), storage=SQLiteStorage(cfg.sqlite_path), max_upload_mb=1),
        storage=SQLiteStorage(cfg.sqlite_path),
    )
    tc = TestClient(app)
    huge_payload = b"A" * (1024 * 1024 + 512)
    res = tc.post(
        "/api/upload",
        files={"file": ("oversized.txt", huge_payload, "text/plain")},
        headers={"X-Workspace-Id": "ws_cap"},
    )
    assert res.status_code == 413
    assert res.json()["error_type"] == "upload_too_large"


def test_background_job_records_provider_runtime_and_prunes_old_jobs(tmp_path):
    import os
    os.environ["GROQ_API_KEY"] = "test-key-audit"

    def handler(_request: httpx.Request) -> httpx.Response:
        cards = [
            {
                "front": f"Concept question #{i}?",
                "back": f"Grounded answer #{i} [P1].",
                "topic": "Audit Topic",
                "difficulty": "beginner",
                "cited_passage_ids": ["P1"],
            }
            for i in range(1, 8)
        ]
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"flashcards": cards})}}]})

    cfg = replace(get_settings(), sqlite_path=str(tmp_path / "bg_rt.db"), rate_limit_rpm=0)
    db = SQLiteStorage(cfg.sqlite_path)
    store = ActiveNoteStore(DeterministicTestEmbedder(), storage=db)
    store.replace_with_pasted_text(
        filename="notes.txt",
        text="Section 1: Background Tasks\nJobs use ProviderRuntime pooling cleanly.",
        workspace_id="ws_bg_rt",
    )
    app = create_app(
        settings=cfg,
        store=store,
        storage=db,
        groq_http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    tc = TestClient(app)
    res = tc.post(
        "/api/generation/jobs",
        json={
            "target": "flashcards",
            "flashcards": {"topic": "Background Tasks", "count": 5},
        },
        headers={"X-Workspace-Id": "ws_bg_rt"},
    )
    assert res.status_code == 200
    job_id = res.json()["job_id"]

    # Poll until complete
    import time
    for _ in range(40):
        st = tc.get(f"/api/generation/jobs/{job_id}", headers={"X-Workspace-Id": "ws_bg_rt"}).json()
        if st["status"] in ("completed", "partial", "failed"):
            break
        time.sleep(0.05)

    diag = tc.get("/api/diagnostics").json()
    assert len(diag.get("recent_requests") or []) >= 1

    mgr = GenerationJobManager(max_retained_jobs=5)
    for i in range(12):
        jid, _ = mgr.register_job(workspace_id="ws_p", target="quiz", requested_count=5, batch_limit=5)
        mgr.update_job(jid, status="completed")
    assert len(mgr._jobs) <= 5


def test_studio_endpoints_enforce_rate_limiting(tmp_path):
    cfg = replace(get_settings(), sqlite_path=str(tmp_path / "rl.db"), rate_limit_rpm=1)
    db = SQLiteStorage(cfg.sqlite_path)
    store = ActiveNoteStore(DeterministicTestEmbedder(), storage=db)
    store.replace_with_pasted_text(filename="n.txt", text="Alpha beta gamma.", workspace_id="ws_rl")

    def handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"questions": []})}}]})

    app = create_app(
        settings=cfg,
        store=store,
        storage=db,
        groq_http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    tc = TestClient(app)
    r1 = tc.post("/api/quiz/generate", json={"topic": "Alpha", "question_count": 3}, headers={"X-Workspace-Id": "ws_rl"})
    assert r1.status_code in (200, 502)
    r2 = tc.post("/api/quiz/generate", json={"topic": "Alpha", "question_count": 3}, headers={"X-Workspace-Id": "ws_rl"})
    assert r2.status_code == 429


def test_storage_has_study_events_index_and_fast_projection(tmp_path):
    db_path = tmp_path / "idx.db"
    db = SQLiteStorage(str(db_path))
    idxs = {r[0] for r in db._conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()}
    assert "idx_study_events_ws" in idxs

    store = ActiveNoteStore(DeterministicTestEmbedder(), storage=db)
    store.replace_with_pasted_text(filename="n1.txt", text="First document text.", workspace_id="ws_idx")
    docs = db.list_documents("ws_idx", include_passages=False)
    assert len(docs) == 1
    assert docs[0].passages == []
    assert docs[0].passage_count == 1


def test_multilingual_prompt_enforces_target_script_without_altering_english():
    from app.llm import build_groq_messages
    from app.models import Passage

    p = Passage(
        passage_id="P1",
        doc_id="d1",
        filename="n.txt",
        source_type="txt",
        text="Instructors stay in Room 312.",
        location_label="Paragraph 1",
    )
    msgs_en, _, _ = build_groq_messages(question="Where are instructors?", history=[], retrieved=[(p, 1.0)], language="en")
    msgs_te, _, _ = build_groq_messages(question="Where are instructors?", history=[], retrieved=[(p, 1.0)], language="te")
    msgs_hi, _, _ = build_groq_messages(question="Where are instructors?", history=[], retrieved=[(p, 1.0)], language="hi")

    assert "CRITICAL LANGUAGE REQUIREMENT" not in msgs_en[-1]["content"]
    assert "తెలుగు" in msgs_te[-1]["content"] and "CRITICAL LANGUAGE REQUIREMENT" in msgs_te[-1]["content"]
    assert "हिन्दी" in msgs_hi[-1]["content"] and "CRITICAL LANGUAGE REQUIREMENT" in msgs_hi[-1]["content"]


def test_verify_and_build_response_filters_hallucinated_citations():
    from app.llm import verify_and_build_response
    from app.models import Passage

    p1 = Passage(
        passage_id="P1",
        doc_id="d1",
        filename="notes.txt",
        source_type="txt",
        text="Deadlock requires mutual exclusion, hold and wait, no preemption, and circular wait.",
        location_label="Paragraph 1",
    )
    raw = json.dumps({
        "grounded": True,
        "evidence_status": "supported",
        "answer": "Deadlock requires four Coffman conditions [P1]. Also claimed from nowhere [P99].",
        "cited_passage_ids": ["P1", "P99"],
        "suggested_followups": ["What breaks circular wait?", "Compare with notes.txt"],
    })
    resp = verify_and_build_response(
        raw_content=raw,
        retrieved=[(p1, 0.92)],
        doc_id="d1",
        filename="notes.txt",
        model="openai/gpt-oss-20b",
        question="What causes deadlock?",
    )
    assert resp.grounded is True
    assert len(resp.citations) == 1
    assert resp.citations[0].passage_id == "P1"
    assert "[1]" in resp.answer
    assert "P99" in resp.rejected_citation_ids
    assert "[P99]" not in resp.answer


def test_parser_decoding_and_corrupt_pdf_error_paths():
    import pytest
    from app.parser import (
        DocumentParseError,
        NoReadableTextError,
        UnsupportedFileTypeError,
        decode_text_bytes,
        parse_uploaded_file,
    )

    assert decode_text_bytes(b"\xef\xbb\xbfHello") == "Hello"
    assert "caf" in decode_text_bytes(b"caf\xe9")

    with pytest.raises(DocumentParseError):
        parse_uploaded_file(
            doc_id="d_badpdf",
            filename="broken.pdf",
            raw_bytes=b"%PDF-1.4\nnot valid pdf objects %%EOF",
        )

    with pytest.raises(NoReadableTextError):
        parse_uploaded_file(doc_id="d_blank", filename="empty.txt", raw_bytes=b"   \n\t  ")

    with pytest.raises(UnsupportedFileTypeError):
        parse_uploaded_file(doc_id="d_bad", filename="archive.zip", raw_bytes=b"PK\x03\x04")


def test_omega_studio_visual_lesson_and_exam_coach_paths():
    from app.models import Passage
    from app.omega_studio import (
        detect_visual_type,
        generate_exam_coach,
        generate_structured_lesson,
        generate_visual_explanation,
    )

    cfg = get_settings()
    p1 = Passage(
        passage_id="P1",
        doc_id="d_os",
        filename="os.txt",
        source_type="txt",
        text="Circular wait happens when processes wait in a cycle for mutex resources.",
        location_label="Page 2",
    )

    assert detect_visual_type("How does TCP handshake work?") == "tcp_handshake"
    assert detect_visual_type("Explain 3NF normalization") == "db_normalization"
    assert detect_visual_type("Compare TCP vs UDP") == "comparison_table"
    assert detect_visual_type("Binary tree insertion order") == "data_structures"

    def invalid_json_handler(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"choices": [{"message": {"content": "NOT_JSON"}}]})

    bad_client = httpx.Client(transport=httpx.MockTransport(invalid_json_handler))
    vis = generate_visual_explanation(
        settings=cfg,
        question="Circular wait deadlock",
        answer_text="Cycle [1]",
        retrieved=[(p1, 0.9)],
        http_client=bad_client,
    )
    assert vis.visual_type == "os_deadlock"
    assert vis.diagram_spec

    lesson = generate_structured_lesson(
        settings=cfg,
        topic="OS Deadlock",
        visual_hint="auto",
        language="en",
        difficulty="beginner",
        retrieved=[(p1, 0.9)],
        filenames=["os.txt"],
        http_client=bad_client,
    )
    assert len(lesson.steps) >= 1

    def coach_handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content.decode("utf-8"))
        sys_msg = body["messages"][0]["content"]
        if "Exam Answer Evaluator" in sys_msg:
            payload = {
                "score_out_of_10": 8,
                "verdict": "Strong understanding",
                "strengths": ["Named circular wait"],
                "missing_points": ["Mention hold and wait"],
                "improved_outline": "List all 4 Coffman conditions.",
                "cited_passage_ids": ["P1"],
            }
        else:
            payload = {
                "items": [
                    {
                        "question": "Explain circular wait.",
                        "marks": "5",
                        "model_answer": "Processes form a cycle [1].",
                        "key_terms": ["cycle", "mutex"],
                        "cited_passage_ids": ["P1"],
                    }
                ]
            }
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(payload)}}]})

    coach_client = httpx.Client(transport=httpx.MockTransport(coach_handler))
    coach_resp = generate_exam_coach(
        settings=cfg,
        topic="Deadlock",
        coach_mode="five_mark",
        question_prompt="",
        student_answer="",
        language="en",
        retrieved=[(p1, 0.9)],
        http_client=coach_client,
    )
    assert len(coach_resp.items) == 1
    eval_resp = generate_exam_coach(
        settings=cfg,
        topic="Deadlock",
        coach_mode="evaluate_answer",
        question_prompt="Explain deadlock",
        student_answer="Circular wait cycle",
        language="en",
        retrieved=[(p1, 0.9)],
        http_client=coach_client,
    )
    assert eval_resp.evaluation["score_out_of_10"] == 8


def test_active_note_store_lru_bounds_and_lazy_sqlite_rehydration(tmp_path):
    db = SQLiteStorage(str(tmp_path / "lru_rehydrate.db"))
    store = ActiveNoteStore(
        DeterministicTestEmbedder(),
        storage=db,
        max_cached_workspaces=2,
    )

    # Index across 4 distinct workspaces while RAM capacity is bounded to 2.
    d1_alpha = store.replace_with_pasted_text(
        filename="alpha.txt",
        text="Section 1: Fourier Transform\nFourier analysis decomposes signals into sine frequencies.",
        workspace_id="ws_1",
    )
    store.replace_with_pasted_text(
        filename="beta.txt",
        text="Section 1: Sorting\nQuicksort averages O(n log n) comparisons.",
        workspace_id="ws_2",
    )
    store.replace_with_pasted_text(
        filename="gamma.txt",
        text="Section 1: Graph BFS\nBreadth-first search uses a FIFO queue.",
        workspace_id="ws_3",
    )
    store.replace_with_pasted_text(
        filename="delta.txt",
        text="Section 1: Hashing\nOpen addressing probes sequential slots.",
        workspace_id="ws_4",
    )

    assert store.get_cached_workspace_count() <= 2
    assert "ws_1" not in store._docs  # Cold workspace was evicted from RAM cleanly

    # Cold workspace ws_1 must re-hydrate transparently from SQLite & cached embeddings.
    ws1_docs = store.list_documents(workspace_id="ws_1")
    assert [d.doc_id for d in ws1_docs] == [d1_alpha.doc_id]
    primary, hits = store.search(["Fourier frequencies"], workspace_id="ws_1")
    assert primary.doc_id == d1_alpha.doc_id
    assert len(hits) >= 1 and "Fourier" in hits[0][0].text

    # Uploading a second doc to cold/re-hydrated ws_1 preserves d1_alpha too.
    d1_beta = store.replace_with_pasted_text(
        filename="alpha2.txt",
        text="Section 1: Laplace\nLaplace transform generalizes Fourier to complex s-plane.",
        workspace_id="ws_1",
    )
    ws1_all = store.list_documents(workspace_id="ws_1")
    assert {d.doc_id for d in ws1_all} == {d1_alpha.doc_id, d1_beta.doc_id}
    assert store.get_cached_workspace_count() <= 2
    db.close()


def test_stream_groq_chat_429_model_fallback_without_nameerror(monkeypatch):
    from app.llm import stream_groq_chat

    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_dummy_key_for_stream")
    seen_models: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        seen_models.append(body.get("model", ""))
        if len(seen_models) == 1:
            return httpx.Response(429, json={"error": {"message": "Rate limit reached"}})
        sse = (
            'data: {"choices":[{"delta":{"content":"{\\"answer\\":\\"Verified.\\",\\"grounded\\":true,\\"cited_passage_ids\\":[]}"}}]}\n\n'
            "data: [DONE]\n\n"
        )
        return httpx.Response(200, text=sse, headers={"content-type": "text/event-stream"})

    class _StreamFallbackClient(httpx.Client):
        pass

    orig_stream = httpx.Client.stream

    def fake_transport_factory(*args, **kwargs):
        return _StreamFallbackClient(transport=httpx.MockTransport(handler))

    # Exercise internal stream path directly with runtime=None, http_client=None
    monkeypatch.setattr("app.llm.httpx.Client", fake_transport_factory)
    cfg = get_settings()
    events = list(
        stream_groq_chat(
            settings=cfg,
            messages=[{"role": "user", "content": "hi"}],
            model="openai/gpt-oss-20b",
            http_client=None,
            runtime=None,
        )
    )
    assert len(seen_models) == 2
    assert seen_models[0] == "openai/gpt-oss-20b"
    assert seen_models[1] == "openai/gpt-oss-120b"
    assert events[-1][0] == "done"
    del orig_stream


def test_fresh_generation_locks_bounded_and_cache_prune(tmp_path):
    from datetime import datetime, timedelta, timezone
    from app.fresh_generation import FreshGenerationService

    fresh = FreshGenerationService()
    for i in range(620):
        fresh.workspace_lock(f"ws_ephem_{i}", "quiz")
    assert len(fresh._ws_locks) <= 512

    db = SQLiteStorage(str(tmp_path / "cache_prune.db"))
    past_iso = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    db._conn.execute(
        """
        INSERT INTO external_cache (cache_key, provider, query_text, payload_json, expires_at, created_at)
        VALUES ('expired_1', 'openalex', 'q', '{"items":[]}', ?, ?)
        """,
        (past_iso, past_iso),
    )
    db._conn.commit()
    db.set_external_cache("fresh_1", "openalex", "q2", {"items": [1]}, ttl_seconds=1800)

    pruned = db.prune_expired_external_cache()
    assert pruned == 1
    assert db.get_external_cache("expired_1") is None
    assert db.get_external_cache("fresh_1") == {"items": [1]}
    db.close()


def test_cors_headers_preserved_on_auth_errors_and_bearer_fallback(tmp_path):
    from fastapi.testclient import TestClient

    from app.auth import AuthService
    from app.config import get_settings
    from app.main import create_app
    from app.vector_store import ActiveNoteStore
    from tests.conftest import DeterministicTestEmbedder, build_minimal_pdf

    db = SQLiteStorage(str(tmp_path / "cors_auth.db"))
    store = ActiveNoteStore(DeterministicTestEmbedder(), max_passage_chars=400, storage=db)
    auth = AuthService(storage=db, auth_required=True, allow_demo_login=False)
    app = create_app(settings=get_settings(), store=store, storage=db, auth_service=auth)
    client = TestClient(app)

    origin = "https://pdfgpt-oep1.vercel.app"
    # 1. Unauthenticated upload & analytics must still include CORS headers so browser never masks 401 as network failure
    r_up = client.post(
        "/api/upload",
        headers={"Origin": origin},
        files={"file": ("sample.pdf", build_minimal_pdf([["Fact 1"]]), "application/pdf")},
    )
    assert r_up.status_code == 401
    assert r_up.headers.get("access-control-allow-origin") == origin
    assert r_up.headers.get("access-control-allow-credentials") == "true"

    r_an = client.get("/api/analytics", headers={"Origin": origin})
    assert r_an.status_code == 401
    assert r_an.headers.get("access-control-allow-origin") == origin

    # 2. Simulate cross-origin cookie-blocked browser using Bearer session_token fallback
    reg = client.post(
        "/api/auth/register",
        headers={"Origin": origin},
        json={"email": "bearer_user@uni.edu", "password": "BearerPass123", "display_name": "Bearer"},
    )
    assert reg.status_code == 200
    tok = reg.json().get("session_token")
    ws_id = reg.json()["user"]["default_workspace_id"]
    assert tok
    client.cookies.clear()

    up_ok = client.post(
        "/api/upload",
        headers={"Origin": origin, "Authorization": f"Bearer {tok}", "X-Workspace-Id": ws_id},
        files={"file": ("bearer_notes.pdf", build_minimal_pdf([["TCP congestion control uses AIMD."]]), "application/pdf")},
    )
    assert up_ok.status_code == 200
    assert up_ok.json()["filename"] == "bearer_notes.pdf"
    assert client.get("/api/documents", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
    db.close()


def test_async_upload_job_isolation_and_surrogate_pdf_resilience(tmp_path):
    import time as _time
    from fastapi.testclient import TestClient

    from app.auth import AuthService
    from app.config import get_settings
    from app.main import create_app
    from app.parser import _normalize_newlines
    from app.vector_store import ActiveNoteStore
    from tests.conftest import DeterministicTestEmbedder, build_minimal_pdf

    # Lone UTF-16 surrogates from malformed PDF font CMaps must sanitize cleanly before JSON/SQLite writes
    dirty = "Normal text \ud83d lone surrogate tail"
    cleaned = _normalize_newlines(dirty)
    cleaned.encode("utf-8")  # Must not raise UnicodeEncodeError
    assert "Normal text" in cleaned

    db = SQLiteStorage(str(tmp_path / "upload_jobs.db"))
    store = ActiveNoteStore(DeterministicTestEmbedder(), max_passage_chars=400, storage=db)
    auth = AuthService(storage=db, auth_required=True, allow_demo_login=False)
    app = create_app(settings=get_settings(), store=store, storage=db, auth_service=auth)

    c1 = TestClient(app)
    c2 = TestClient(app)
    reg1 = c1.post("/api/auth/register", json={"email": "u1@uni.edu", "password": "UserOne123", "display_name": "U1"}).json()
    reg2 = c2.post("/api/auth/register", json={"email": "u2@uni.edu", "password": "UserTwo123", "display_name": "U2"}).json()
    h1 = {"Authorization": f"Bearer {reg1['session_token']}", "X-CSRF-Token": reg1["csrf_token"]}
    h2 = {"Authorization": f"Bearer {reg2['session_token']}", "X-CSRF-Token": reg2["csrf_token"]}

    # Verify PDF with binary preamble offset before %PDF- (within 4 KB) succeeds cleanly via /api/upload/jobs
    padded_pdf = (b"\x00" * 1500) + build_minimal_pdf([["Page 1: Quicksort average complexity is O(n log n)."], ["Page 2: Merge sort guarantees O(n log n) worst case."]])
    job_res = c1.post(
        "/api/upload/jobs",
        headers=h1,
        files={"file": ("LECTURE.PDF", padded_pdf, "application/pdf")},
    )
    assert job_res.status_code == 202
    job_id = job_res.json()["job_id"]

    # User 2 MUST NOT inspect User 1's upload job
    assert c2.get(f"/api/upload/jobs/{job_id}", headers=h2).status_code == 404

    final_job = None
    for _ in range(50):
        poll = c1.get(f"/api/upload/jobs/{job_id}", headers=h1)
        assert poll.status_code == 200
        final_job = poll.json()
        if final_job["status"] != "running":
            break
        _time.sleep(0.05)

    assert final_job is not None and final_job["status"] == "ready"
    assert final_job["progress_pct"] == 100
    assert final_job["document"]["filename"] == "LECTURE.PDF"
    assert final_job["document"]["passage_count"] == 2
    db.close()
