from __future__ import annotations

from dataclasses import replace
import json
from pathlib import Path

from fastapi.testclient import TestClient

from tests.conftest import DeterministicTestEmbedder

from app.config import get_settings
from app.evaluation import RAG_EVAL_CASES
from app.main import create_app
from app.parser import parse_text_notes
from app.retrieval import classify_question_intent, generate_document_starter_questions
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore


def test_phase2_code_and_table_header_preservation():
    table_text = (
        "Section 1: Experiment Benchmarks\n"
        "| Run | Optimizer | Learning Rate | Validation R2 | Notes |\n"
        "| --- | --- | --- | --- | --- |\n"
        + "\n".join(
            f"| R{i} | AdamW | 0.00{i} | 0.{80 + (i % 15)} | Checkpoint model_{i}.pt saved cleanly with standard seed configuration |"
            for i in range(1, 14)
        )
        + "\n\nSection 2: Preprocessing Code\n"
        "```python\n"
        "import pandas as pd\n"
        "df = pd.read_csv('auto-mpg.csv')\n"
        "df = df.dropna(subset=['horsepower'])\n"
        "print(df.shape)\n"
        "```"
    )
    passages, _ = parse_text_notes(
        doc_id="doc_p2",
        filename="ml_lab.txt",
        raw_text=table_text,
        max_chars=320,
    )
    table_chunks = [p.text for p in passages if "| R" in p.text]
    assert len(table_chunks) >= 2
    # Continuation chunks repeat column headers so numeric rows keep table meaning
    assert all("| Run | Optimizer |" in chunk for chunk in table_chunks)

    code_chunks = [p.text for p in passages if "dropna(subset=['horsepower'])" in p.text]
    assert len(code_chunks) == 1
    assert "import pandas as pd" in code_chunks[0]


def test_phase2_intent_classification_and_grounded_starters(tmp_path: Path):
    assert classify_question_intent("How is missing data removed? Show code syntax") == "code"
    assert classify_question_intent("Compare Lab 1 and Lab 2 outputs") == "comparison"
    assert classify_question_intent("Summarize the key topics in this handout") == "summary"
    assert classify_question_intent("What steps configure OSPF on Router R1?") == "steps"
    assert classify_question_intent("Which room are instructors in?") == "fact"

    storage = SQLiteStorage(str(tmp_path / "p2.db"))
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    app = create_app(settings=replace(get_settings(), rate_limit_rpm=0), store=store, storage=storage)

    cn_text = (
        "Lab 1: IPv4 Subnetting and CIDR Mask Table\n"
        "Calculate usable hosts per /26 block.\n\n"
        "Lab 2: Dynamic Routing with OSPF Area 0\n"
        "Run router ospf 10 on Area 0."
    )
    client = TestClient(app)
    uploaded = client.post(
        "/api/upload-text",
        json={"filename": "CN_Lab_Manual.txt", "text": cn_text},
    ).json()

    resp = client.get(f"/api/documents/{uploaded['doc_id']}/suggestions")
    assert resp.status_code == 200
    sugs = resp.json()["suggestions"]
    assert len(sugs) >= 2
    joined = " ".join(sugs).lower()
    assert "cn_lab_manual.txt" in joined
    # Must NOT hallucinate generic deliverables wording when notes don't mention deliverables!
    assert "exercise deliverables" not in joined

    starters = generate_document_starter_questions([], "empty.txt")
    assert starters == []


def test_phase2_eval_dataset_size_and_week8_regression(tmp_path: Path, monkeypatch):
    assert len(RAG_EVAL_CASES) >= 50

    monkeypatch.setenv("GROQ_API_KEY", "gsk_phase2_dummy")
    import httpx

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8"))
        q = body["messages"][-1]["content"]
        if "free fire" in q.lower():
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "answer": "The uploaded notes do not contain information about Free Fire.",
                                        "grounded": False,
                                        "evidence_status": "insufficient",
                                        "cited_passage_ids": [],
                                        "suggested_followups": ["What is covered in Step 3?"],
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
                                    "answer": "```python\ndf = df.dropna(subset=['horsepower'])\n```\nThis removes missing rows [P2].",
                                    "grounded": True,
                                    "evidence_status": "supported",
                                    "cited_passage_ids": ["P2"],
                                    "suggested_followups": ["What is df.shape after dropna?"],
                                }
                            )
                        }
                    }
                ]
            },
        )

    storage = SQLiteStorage(str(tmp_path / "w8.db"))
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    app = create_app(
        settings=replace(get_settings(), rate_limit_rpm=0),
        store=store,
        groq_http_client=httpx.Client(transport=httpx.MockTransport(handler)),
        storage=storage,
    )
    client = TestClient(app)
    client.post(
        "/api/upload-text",
        json={
            "filename": "WEEk-8(Linear-D4).txt",
            "text": (
                "Step 1: Load auto-mpg.csv\nLoad pandas dataframe.\n\n"
                "Step 3: Drop missing horsepower\ndf = df.dropna(subset=['horsepower'])\nResulting df.shape is (392, 9)."
            ),
        },
    )

    r_hp = client.post("/api/chat", json={"question": "How is missing horsepower removed?"}).json()
    assert r_hp["grounded"] is True
    assert "dropna" in r_hp["answer"]
    assert len(r_hp["citations"]) >= 1

    r_ff = client.post("/api/chat", json={"question": "what is free fire"}).json()
    assert r_ff["grounded"] is False
    assert r_ff["evidence_status"] == "insufficient"
    assert r_ff["citations"] == []

    ds = client.get("/api/eval/dataset").json()
    assert ds["dataset_size"] >= 50
