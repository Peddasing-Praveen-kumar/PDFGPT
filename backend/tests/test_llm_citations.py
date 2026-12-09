from __future__ import annotations

import json

import httpx
import pytest

from app.config import Settings
from app.llm import GroqServiceError, call_groq_chat, stream_groq_chat, verify_and_build_response
from app.models import Passage


def _sample_retrieved():
    p1 = Passage(
        passage_id="P1",
        doc_id="d1",
        filename="v1.txt",
        source_type="txt",
        text="Welcome to the data workshop.",
        paragraph_number=1,
        section_number=1,
        location_label="Section 1 · Paragraph 1",
    )
    p2 = Passage(
        passage_id="P2",
        doc_id="d1",
        filename="v1.txt",
        source_type="txt",
        text="Submit results.csv after Lab 2.",
        paragraph_number=2,
        section_number=2,
        location_label="Section 2 · Paragraph 2",
    )
    return [(p1, 0.25), (p2, 0.91)]


def test_verify_citations_reads_exact_stored_text_and_rejects_unretrieved_ids():
    retrieved = _sample_retrieved()
    raw = json.dumps(
        {
            "answer": "You should hand in results.csv after Lab 2. [P2] [P99]",
            "grounded": True,
            "cited_passage_ids": ["P2", "P99"],
        }
    )
    resp = verify_and_build_response(
        raw_content=raw,
        retrieved=retrieved,
        doc_id="d1",
        filename="v1.txt",
        model="openai/gpt-oss-20b",
    )
    assert resp.grounded is True
    assert resp.rejected_citation_ids == ["P99"]
    assert "[P99]" not in resp.answer
    assert "[1]" in resp.answer
    assert len(resp.citations) == 1
    assert resp.citations[0].passage_id == "P2"
    assert resp.citations[0].supporting_text == "Submit results.csv after Lab 2."
    assert resp.citations[0].location_label == "Section 2 · Paragraph 2"


def test_verify_appends_inline_marker_when_model_omits_inline_tag():
    retrieved = _sample_retrieved()
    raw = json.dumps(
        {
            "answer": "results.csv",
            "grounded": True,
            "cited_passage_ids": ["P2"],
        }
    )
    resp = verify_and_build_response(
        raw_content=raw,
        retrieved=retrieved,
        doc_id="d1",
        filename="v1.txt",
        model="openai/gpt-oss-20b",
    )
    assert resp.grounded is True
    assert resp.answer == "results.csv [1]"
    assert len(resp.citations) == 1


def test_verify_all_hallucinated_citations_falls_back_to_unverified():
    retrieved = _sample_retrieved()
    raw = json.dumps(
        {
            "answer": "Submit final.zip on Friday. [P42]",
            "grounded": True,
            "cited_passage_ids": ["P42"],
        }
    )
    resp = verify_and_build_response(
        raw_content=raw,
        retrieved=retrieved,
        doc_id="d1",
        filename="v1.txt",
        model="openai/gpt-oss-20b",
    )
    assert resp.grounded is False
    assert resp.citations == []
    assert resp.rejected_citation_ids == ["P42"]


def test_groq_missing_key_raises_distinct_service_error(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.setattr("app.llm.get_groq_api_key", lambda: "")
    cfg = Settings(
        groq_api_base_url="https://api.groq.com/openai/v1",
        groq_model="openai/gpt-oss-20b",
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        allowed_origins=["http://localhost:5173"],
    )
    with pytest.raises(GroqServiceError) as exc_info:
        call_groq_chat(settings=cfg, messages=[{"role": "user", "content": "hi"}])
    assert exc_info.value.error_type == "groq_missing_key"
    assert exc_info.value.status_code == 503


def test_groq_connection_error_raises_groq_unavailable(monkeypatch):
    monkeypatch.setattr("app.llm.get_groq_api_key", lambda: "gsk_test_123")
    cfg = Settings(
        groq_api_base_url="https://api.groq.com/openai/v1",
        groq_model="openai/gpt-oss-20b",
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        allowed_origins=["http://localhost:5173"],
    )

    def _fail_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    client = httpx.Client(transport=httpx.MockTransport(_fail_handler))
    with pytest.raises(GroqServiceError) as exc_info:
        call_groq_chat(settings=cfg, messages=[{"role": "user", "content": "hi"}], http_client=client)
    assert exc_info.value.error_type == "groq_unavailable"
    assert exc_info.value.status_code == 503


def test_groq_long_rate_limit_fails_fast_and_strips_org_id(monkeypatch):
    monkeypatch.setattr("app.llm.get_groq_api_key", lambda: "gsk_test_123")
    cfg = Settings(
        groq_api_base_url="https://api.groq.com/openai/v1",
        groq_model="openai/gpt-oss-20b",
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        allowed_origins=["http://localhost:5173"],
    )
    calls = {"count": 0}

    def _rate_limited(_req: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        return httpx.Response(
            429,
            headers={"retry-after": "450", "x-should-retry": "false"},
            json={
                "error": {
                    "message": "Rate limit reached for model `openai/gpt-oss-20b` in organization `org_secret123` on TPD. Please try again in 7m29.28s."
                }
            },
        )

    client = httpx.Client(transport=httpx.MockTransport(_rate_limited))
    with pytest.raises(GroqServiceError) as exc_info:
        call_groq_chat(settings=cfg, messages=[{"role": "user", "content": "hi"}], http_client=client)
    assert calls["count"] == 1
    assert exc_info.value.status_code == 429
    assert exc_info.value.error_type == "groq_rate_limit"
    assert "7m29.28s" in exc_info.value.message
    assert "org_secret123" not in exc_info.value.message
    assert "top bar" not in exc_info.value.message.lower()


def test_rate_limit_wait_rounds_noisy_decimals_without_stale_hint(monkeypatch):
    monkeypatch.setattr("app.llm.get_groq_api_key", lambda: "gsk_test_123")
    cfg = Settings(
        groq_api_base_url="https://api.groq.com/openai/v1",
        groq_model="openai/gpt-oss-20b",
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        allowed_origins=["http://localhost:5173"],
    )

    def _frac_rate_limit(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(
            429,
            headers={"retry-after": "19.064999999", "x-should-retry": "false"},
            json={"error": {"message": "Rate limit reached. Please try again in 19.064999999s."}},
        )

    client = httpx.Client(transport=httpx.MockTransport(_frac_rate_limit))
    with pytest.raises(GroqServiceError) as exc_info:
        call_groq_chat(settings=cfg, messages=[{"role": "user", "content": "hi"}], http_client=client)
    assert "20s" in exc_info.value.message
    assert "19.064999999s" not in exc_info.value.message
    assert "top bar" not in exc_info.value.message.lower()


def test_stream_empty_content_raises_invalid_response(monkeypatch):
    monkeypatch.setattr("app.llm.get_groq_api_key", lambda: "gsk_test_123")
    cfg = Settings(
        groq_api_base_url="https://api.groq.com/openai/v1",
        groq_model="openai/gpt-oss-20b",
        embedding_model="sentence-transformers/all-MiniLM-L6-v2",
        allowed_origins=["http://localhost:5173"],
    )

    def _empty_stream(_req: httpx.Request) -> httpx.Response:
        sse = (
            'data: {"choices":[{"delta":{"content":""}}]}\n\n'
            "data: [DONE]\n\n"
        )
        return httpx.Response(200, text=sse, headers={"content-type": "text/event-stream"})

    client = httpx.Client(transport=httpx.MockTransport(_empty_stream))
    with pytest.raises(GroqServiceError) as exc_info:
        list(stream_groq_chat(settings=cfg, messages=[{"role": "user", "content": "hi"}], http_client=client))
    assert exc_info.value.error_type == "groq_invalid_response"


def test_verify_citations_normalizes_fullwidth_cjk_brackets():
    retrieved = _sample_retrieved()
    raw = json.dumps(
        {
            "answer": "Submit results.csv after Lab 2 【P2】.",
            "grounded": True,
            "cited_passage_ids": ["P2"],
        }
    )
    resp = verify_and_build_response(
        raw_content=raw,
        retrieved=retrieved,
        doc_id="d1",
        filename="v1.txt",
        model="openai/gpt-oss-20b",
    )
    assert resp.grounded is True
    assert "【P2】" not in resp.answer
    assert resp.answer == "Submit results.csv after Lab 2 [1]."
    assert len(resp.citations) == 1
    assert resp.citations[0].passage_id == "P2"


def test_verify_unescapes_double_escaped_markdown_newlines():
    retrieved = _sample_retrieved()
    raw = json.dumps(
        {
            "answer": r"Summary:\n\n1. Submit results.csv after Lab 2. [P2]\n2. Welcome [P1].",
            "grounded": True,
            "cited_passage_ids": ["P2", "P1"],
        }
    )
    resp = verify_and_build_response(
        raw_content=raw,
        retrieved=retrieved,
        doc_id="d1",
        filename="v1.txt",
        model="openai/gpt-oss-20b",
    )
    assert r"\n" not in resp.answer
    assert "Summary:\n\n1. Submit results.csv after Lab 2. [1]\n2. Welcome [2]." == resp.answer
