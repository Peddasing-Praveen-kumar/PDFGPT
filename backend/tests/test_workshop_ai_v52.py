from __future__ import annotations

from dataclasses import replace
import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from tests.conftest import DeterministicTestEmbedder, build_minimal_pdf

from app.config import Settings, get_settings
from app.llm import verify_and_build_response
from app.main import create_app
from app.models import ChatTurn, Passage
from app.parser import parse_pdf_notes, parse_text_notes
from app.retrieval import build_retrieval_queries
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore


WEEK8_PAGE_1 = """Date:02-10-26
a.Implement a Simple Linear Regression model to predict continuous output (e.g., house prices).
Exercise 8
Step 1 :Import the required Libraries
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.linear_model import LinearRegression
Step 2 :Load dataset
url = "https://example.invalid/mpg.csv"
df = pd.read_csv(url)
df.shape
(398, 9)
print(df.isna().sum())
horsepower      6
Google Account
24501A0000 STUDENT USER
student@example.edu"""

WEEK8_PAGE_2 = """Step 3:Drop Missing values
df = df.dropna(subset=['horsepower'])
df.shape
(392, 9)
Step 4:Define features (X) and target (y)
X = df[['horsepower']]
y = df['mpg']
Step 5:Split into train and test sets
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
Step 6:Create and train the model
model = LinearRegression()
model.fit(X_train, y_train)
Step 7:Make predictions
y_pred = model.predict(X_test)
array([29.38688782, 21.90741463, 30.85026301, 29.22429057, 26.62273468,
28.41130436, 12.96456625, 28.41130436, 25.15935949, 32.63883268,
9.71262139, 23.04559533, 15.4035249, 28.41130436, 18.98066425])"""

WEEK8_PAGE_3 = """Step 8:Print model parameters and evaluate
print("Mean Squared Error:", mean_squared_error(y_test, y_pred))
print("R2 Score:", r2_score(y_test, y_pred))
Coefficient (slope): -0.16259724322918453
Intercept: 40.606097600118346
Mean Squared Error: 22.153237123863413
R2 Score: 0.5659681822256185
Step 9:Visualization
def plot_regression(model, X, y):
    plt.scatter(X, y, color='blue', label='Actual data')
    plt.plot(X, model.predict(X), color='red', label='Regression Line')
    plt.legend()
    plt.show()"""


def _make_settings(tmp_path: Path, **overrides) -> Settings:
    base = get_settings()
    defaults = dict(
        groq_model="openai/gpt-oss-20b",
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        lightweight_mode=True,
        enable_hybrid_retrieval=True,
        enable_reranker=True,
        enable_cross_encoder=False,
        max_upload_mb=15,
        rate_limit_rpm=120,
        sqlite_path=str(tmp_path / "test_v52.db"),
    )
    defaults.update(overrides)
    return replace(base, **defaults)


def test_v52_week8_pdf_parser_steps_and_indentation():
    pdf_bytes = build_minimal_pdf(
        [WEEK8_PAGE_1.splitlines(), WEEK8_PAGE_2.splitlines(), WEEK8_PAGE_3.splitlines()]
    )
    passages, page_count = parse_pdf_notes(
        doc_id="doc_w8",
        filename="WEEk-8(Linear-D4).pdf",
        raw_bytes=pdf_bytes,
        max_chars=550,
    )
    assert page_count == 3
    all_text = "\n".join(p.text for p in passages)
    assert any(p.section_number == 8 for p in passages)
    assert any(p.section_title and "Step 3" in p.section_title for p in passages)
    # Indentation inside def plot_regression body must stay preserved across PDF line grouping.
    plot_passages = [p for p in passages if "plt.plot(" in p.text]
    assert len(plot_passages) >= 1
    assert "    plt.plot(" in plot_passages[0].text

    # Private-use PDF icon glyphs (e.g. \ue80d) must be stripped while keeping section header detection intact.
    txt_passages, _ = parse_text_notes(
        doc_id="doc_txt_pua",
        filename="pua_check.txt",
        raw_text="Exercise 8\ue80d\nStep 3:Drop Missing values\ndf = df.dropna(subset=['horsepower'])",
    )
    assert "\ue80d" not in txt_passages[0].text
    assert txt_passages[0].section_number == 8


def test_v52_retrieval_ranking_under_summary_history_and_noise_demotion():
    pdf_bytes = build_minimal_pdf(
        [WEEK8_PAGE_1.splitlines(), WEEK8_PAGE_2.splitlines(), WEEK8_PAGE_3.splitlines()]
    )
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder())
    store.replace_with_file(
        filename="WEEk-8(Linear-D4).pdf",
        raw_bytes=pdf_bytes,
    )

    history = [
        ChatTurn(role="user", content="Summarize key points in WEEk-8(Linear-D4).pdf"),
        ChatTurn(role="assistant", content="Overview of Exercise 8 Linear Regression."),
    ]
    queries = build_retrieval_queries("Ask about how to handle missing horsepower values.", history)
    # Self-contained follow-up should NOT inject 'WEEk-8' filename noise from prior turn.
    assert not any("WEEk-8" in q for q in queries)

    _, hits = store.search(queries, top_k=5, retrieval_mode="hybrid_rerank")
    top_ids_and_text = [p.text for p, _ in hits]
    assert any("df.dropna(" in txt and "horsepower" in txt for txt in top_ids_and_text), (
        f"Expected Step 3 dropna passage inside top-5, got: {top_ids_and_text}"
    )
    # Step 3 passage must outrank raw float prediction dumps and account banners.
    dropna_rank = next(i for i, (p, _) in enumerate(hits) if "dropna" in p.text)
    for i, (p, _) in enumerate(hits):
        if "29.38688782" in p.text or "Google Account" in p.text:
            assert dropna_rank < i

    # Meanwhile genuine pronoun follow-up MUST still expand history context.
    pronoun_queries = build_retrieval_queries("Which format does it require?", history)
    assert len(pronoun_queries) >= 2


def test_v52_llm_code_indentation_and_natural_followup_cleanup():
    sample_passage = Passage(
        passage_id="P1",
        doc_id="d1",
        filename="WEEk-8(Linear-D4).pdf",
        source_type="pdf",
        page_number=2,
        location_label="Page 2",
        section_title="Step 3:Drop Missing values",
        text="Step 3:Drop Missing values\ndf = df.dropna(subset=['horsepower'])\ndf.shape\n(392, 9)",
    )
    raw_json = json.dumps(
        {
            "answer": (
                "### Handling Missing Values\n\n"
                "Drop rows missing `horsepower` [P1]:\n\n"
                "```python\n"
                "def clean(df):\n"
                "    return df.dropna(subset=['horsepower'])\n"
                "```"
            ),
            "grounded": True,
            "evidence_status": "supported",
            "cited_passage_ids": ["P1"],
            "suggested_followups": [
                "Ask about how many rows remain after cleaning.",
                "How is the regression line plotted?",
            ],
        }
    )
    resp = verify_and_build_response(
        raw_content=raw_json,
        retrieved=[(sample_passage, 0.9)],
        doc_id="d1",
        filename="WEEk-8(Linear-D4).pdf",
        model="openai/gpt-oss-20b",
        question="How are missing horsepower values handled?",
    )
    assert resp.grounded is True
    # Indentation inside fenced Python code MUST NOT be collapsed.
    assert "    return df.dropna(subset=['horsepower'])" in resp.answer
    # Meta-instruction "Ask about..." must be rewritten into a clean student question.
    assert all(not f.lower().startswith("ask about") for f in resp.suggested_followups)
    assert any("how many rows remain after cleaning?" in f.lower() for f in resp.suggested_followups)
    assert all(f.endswith("?") for f in resp.suggested_followups)


def test_v52_api_chat_summary_coverage_abstention_and_bounded_retry(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_dummy_key_for_v52_suite")
    calls = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        body = json.loads(request.content.decode("utf-8"))
        user_msg = body["messages"][-1]["content"]

        # Extract valid passage IDs actually sent to Groq in this call.
        if "what is free fire" in user_msg.lower():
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
                                        "suggested_followups": [],
                                    }
                                )
                            }
                        }
                    ]
                },
            )

        if "summarize key points" in user_msg.lower():
            # Verify summary call actually receives Steps 3 AND 9 (wide coverage).
            assert "Step 3" in user_msg and "plt.scatter" in user_msg
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "answer": "### Overview\n1. Import & load data [P1]\n2. Clean missing rows [P4]\n3. Plot [P8]",
                                        "grounded": True,
                                        "evidence_status": "supported",
                                        "cited_passage_ids": ["P1"],
                                        "suggested_followups": [
                                            "Ask about how missing horsepower values are handled."
                                        ],
                                    }
                                )
                            }
                        }
                    ]
                },
            )

        # Simulate bounded evidence retry scenario when keyword 'matplotlib' triggers first-pass abstention:
        if "simulate retry edge" in user_msg.lower() and calls["count"] == 1:
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "answer": "Not found in initial top set.",
                                        "grounded": False,
                                        "evidence_status": "insufficient",
                                        "cited_passage_ids": [],
                                        "suggested_followups": [],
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
                                    "answer": "Missing horsepower values are dropped using `df.dropna(subset=['horsepower'])`, leaving `(392, 9)` rows [P1].",
                                    "grounded": True,
                                    "evidence_status": "supported",
                                    "cited_passage_ids": ["P1"],
                                    "suggested_followups": ["What is the R2 score?"],
                                }
                            )
                        }
                    }
                ]
            },
        )

    transport = httpx.MockTransport(handler)
    client_http = httpx.Client(transport=transport)
    cfg = _make_settings(tmp_path)
    storage = SQLiteStorage(cfg.sqlite_path)
    store = ActiveNoteStore(
        embedder=DeterministicTestEmbedder(),
        max_passage_chars=cfg.max_passage_chars,
        storage=storage,
    )
    app = create_app(
        settings=cfg,
        store=store,
        groq_http_client=client_http,
        storage=storage,
    )

    with TestClient(app) as tc:
        pdf_bytes = build_minimal_pdf(
            [WEEK8_PAGE_1.splitlines(), WEEK8_PAGE_2.splitlines(), WEEK8_PAGE_3.splitlines()]
        )
        up = tc.post(
            "/api/upload",
            files={"file": ("WEEk-8(Linear-D4).pdf", pdf_bytes, "application/pdf")},
        )
        assert up.status_code == 200
        doc_id = up.json()["doc_id"]

        # 1. Summary receives multi-page coverage & normalizes "Ask about..." followup
        r_sum = tc.post(
            "/api/chat",
            json={"question": "Summarize key points in WEEk-8(Linear-D4).pdf", "doc_id": doc_id},
        )
        assert r_sum.status_code == 200
        d_sum = r_sum.json()
        assert d_sum["grounded"] is True
        assert all(not f.lower().startswith("ask about") for f in d_sum["suggested_followups"])

        # 2. Unanswerable off-topic query makes 0 retry calls (stays strict insufficient)
        prev_calls = calls["count"]
        r_off = tc.post(
            "/api/chat",
            json={"question": "what is free fire", "doc_id": doc_id},
        )
        assert r_off.status_code == 200
        assert r_off.json()["grounded"] is False
        assert calls["count"] == prev_calls + 1

        # 3. Missing-horsepower query answers grounded cleanly
        r_hp = tc.post(
            "/api/chat",
            json={
                "question": "How are missing horsepower values handled?",
                "doc_id": doc_id,
                "history": [
                    {"role": "user", "content": "Summarize key points in WEEk-8(Linear-D4).pdf"},
                    {"role": "assistant", "content": d_sum["answer"]},
                ],
            },
        )
        assert r_hp.status_code == 200
        assert r_hp.json()["grounded"] is True
        assert "dropna" in r_hp.json()["answer"]

        # 4. Bounded evidence retry fires AT MOST ONCE when unretrieved keyword matches exist
        calls["count"] = 0
        r_retry = tc.post(
            "/api/chat",
            json={
                "question": "Simulate retry edge for horsepower matplotlib scatter",
                "doc_id": doc_id,
            },
        )
        assert r_retry.status_code == 200
        assert calls["count"] <= 2
