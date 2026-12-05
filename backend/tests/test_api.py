from __future__ import annotations

import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.vector_store import ActiveNoteStore

from tests.conftest import DeterministicTestEmbedder, build_minimal_pdf

SAMPLES_DIR = Path(__file__).resolve().parents[2] / "samples"


def _make_fake_groq_client():
    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        messages = body["messages"]
        user_msg = messages[-1]["content"]
        question_part = user_msg.split("Student question:", 1)[-1].lower()

        # Inspect student question + retrieved passages deterministically
        if "when is it due" in question_part:
            reply = {
                "answer": "The uploaded notes don't specify a deadline for submitting the Lab 2 file.",
                "grounded": False,
                "cited_passage_ids": [],
            }
        elif "instructors" in question_part or "troubleshooting" in question_part:
            pid = _find_pid(user_msg, "Room 312")
            reply = {
                "answer": f"Instructors are available in Room 312 for troubleshooting. [{pid}]",
                "grounded": True,
                "cited_passage_ids": [pid],
            }
        elif "second exercise" in question_part or "lab 2" in question_part:
            if "Submit results.csv after Lab 2." in user_msg:
                pid = _find_pid(user_msg, "Submit results.csv after Lab 2.")
                reply = {
                    "answer": f"You need to hand in results.csv after Lab 2. [{pid}]",
                    "grounded": True,
                    "cited_passage_ids": [pid],
                }
            elif "Submit summary.pdf after Lab 2." in user_msg:
                pid = _find_pid(user_msg, "Submit summary.pdf after Lab 2.")
                reply = {
                    "answer": f"You need to hand in summary.pdf after Lab 2. [{pid}]",
                    "grounded": True,
                    "cited_passage_ids": [pid],
                }
            else:
                reply = {
                    "answer": "The uploaded notes don't specify that detail.",
                    "grounded": False,
                    "cited_passage_ids": [],
                }
        else:
            reply = {
                "answer": "The uploaded notes don't specify that detail.",
                "grounded": False,
                "cited_passage_ids": [],
            }

        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": json.dumps(reply)}}]},
        )

    return httpx.Client(transport=httpx.MockTransport(handler))


def _find_pid(prompt: str, needle: str) -> str:
    import re

    for block in prompt.split("\n\n"):
        if needle in block:
            m = re.search(r"\[((?:D\d+-)?P\d+)\]", block)
            if m:
                return m.group(1)
    return "P1"


def test_end_to_end_upload_replace_followup_and_failure_isolation(monkeypatch):
    monkeypatch.setattr("app.llm.get_groq_api_key", lambda: "gsk_test_key")
    monkeypatch.setattr("app.main.get_groq_api_key", lambda: "gsk_test_key")

    store = ActiveNoteStore(embedder=DeterministicTestEmbedder())
    cfg = Settings(
        groq_api_base_url="https://api.groq.com/openai/v1",
        groq_model="openai/gpt-oss-20b",
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        allowed_origins=["http://localhost:5173"],
    )
    app = create_app(settings=cfg, store=store, groq_http_client=_make_fake_groq_client())
    client = TestClient(app)

    # 1. Health check reports key configured without exposing secret
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["default_groq_model"] == "openai/gpt-oss-20b"
    assert health["groq_key_configured"] is True
    assert "gsk_test_key" not in json.dumps(health)

    # 2. Upload Version 1 sample handout
    v1_bytes = (SAMPLES_DIR / "workshop_handout_v1.txt").read_bytes()
    up1 = client.post("/api/upload", files={"file": ("workshop_handout_v1.txt", v1_bytes, "text/plain")})
    assert up1.status_code == 200
    doc1 = up1.json()
    assert doc1["filename"] == "workshop_handout_v1.txt"
    assert doc1["status"] == "ready"

    # 3. Ask Q1 against Version 1
    chat1 = client.post(
        "/api/chat",
        json={"question": "Which file do I hand in after the second exercise?", "history": [], "doc_id": doc1["doc_id"]},
    )
    assert chat1.status_code == 200
    ans1 = chat1.json()
    assert "results.csv" in ans1["answer"]
    assert ans1["grounded"] is True
    assert len(ans1["citations"]) == 1
    assert ans1["citations"][0]["filename"] == "workshop_handout_v1.txt"
    assert "Submit results.csv after Lab 2." in ans1["citations"][0]["supporting_text"]

    # 4. Attempt failed replacement (image-only/scanned PDF) -> keeps Version 1 usable!
    scanned = build_minimal_pdf([[]])
    bad_up = client.post("/api/upload", files={"file": ("scanned.pdf", scanned, "application/pdf")})
    assert bad_up.status_code == 422
    assert bad_up.json()["error_type"] == "no_readable_text"
    still_active = client.get("/api/document").json()
    assert still_active["doc_id"] == doc1["doc_id"]

    # 5. Replace with Version 2 sample handout
    v2_bytes = (SAMPLES_DIR / "workshop_handout_v2.txt").read_bytes()
    up2 = client.post("/api/upload", files={"file": ("workshop_handout_v2.txt", v2_bytes, "text/plain")})
    assert up2.status_code == 200
    doc2 = up2.json()
    assert doc2["doc_id"] != doc1["doc_id"]

    # 6. Ask identical question against Version 2 -> changes to summary.pdf and cites Version 2
    q_text = "Which file do I hand in after the second exercise?"
    chat2 = client.post(
        "/api/chat",
        json={"question": q_text, "history": [], "doc_id": doc2["doc_id"]},
    )
    assert chat2.status_code == 200
    ans2 = chat2.json()
    assert "summary.pdf" in ans2["answer"]
    assert "results.csv" not in ans2["answer"]
    assert ans2["citations"][0]["filename"] == "workshop_handout_v2.txt"
    assert "Submit summary.pdf after Lab 2." in ans2["citations"][0]["supporting_text"]

    # 7. Follow-up question "When is it due?"
    chat3 = client.post(
        "/api/chat",
        json={
            "question": "When is it due?",
            "history": [
                {"role": "user", "content": q_text},
                {"role": "assistant", "content": ans2["answer"]},
            ],
            "doc_id": doc2["doc_id"],
        },
    )
    assert chat3.status_code == 200
    ans3 = chat3.json()
    assert ans3["grounded"] is False
    assert ans3["citations"] == []
    assert "deadline" in ans3["answer"].lower()

    # 8. Teammate's new question + configurable model ID
    chat4 = client.post(
        "/api/chat",
        json={
            "question": "Where are the instructors for live troubleshooting?",
            "history": [],
            "doc_id": doc2["doc_id"],
            "model": "openai/gpt-oss-120b",
        },
    )
    assert chat4.status_code == 200
    ans4 = chat4.json()
    assert ans4["model"] == "openai/gpt-oss-120b"
    assert ans4["grounded"] is True
    assert "Room 312" in ans4["citations"][0]["supporting_text"]

    # 9. Stale doc_id check returns 409
    stale_chat = client.post(
        "/api/chat",
        json={"question": "Any question?", "history": [], "doc_id": doc1["doc_id"]},
    )
    assert stale_chat.status_code == 409
    assert stale_chat.json()["error_type"] == "stale_document"

    # 10. Upload text-based PDF sample and verify page number citation
    pdf_bytes = (SAMPLES_DIR / "workshop_handout_v1.pdf").read_bytes()
    up_pdf = client.post(
        "/api/upload",
        files={"file": ("workshop_handout_v1.pdf", pdf_bytes, "application/pdf")},
    )
    assert up_pdf.status_code == 200
    pdf_doc = up_pdf.json()
    assert pdf_doc["source_type"] == "pdf"
    assert pdf_doc["page_count"] == 2
    chat_pdf = client.post(
        "/api/chat",
        json={
            "question": "Which file do I hand in after the second exercise?",
            "history": [],
            "doc_id": pdf_doc["doc_id"],
        },
    )
    assert chat_pdf.status_code == 200
    pdf_ans = chat_pdf.json()
    assert pdf_ans["citations"][0]["page_number"] == 2
    assert pdf_ans["citations"][0]["location_label"] == "Page 2"

    # 11. Paste notes fallback endpoint
    pasted = client.post(
        "/api/upload-text",
        json={
            "filename": "Pasted Notes.txt",
            "text": "Section 1: Backup\nSubmit results.csv after Lab 2.",
        },
    )
    assert pasted.status_code == 200
    assert pasted.json()["source_type"] == "pasted"
