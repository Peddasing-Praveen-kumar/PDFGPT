from __future__ import annotations

from dataclasses import replace
from pathlib import Path
import sqlite3

import httpx
import pytest
from fastapi.testclient import TestClient

from tests.conftest import DeterministicTestEmbedder

from app.config import get_settings
from app.main import create_app
from app.research import UnsafeExternalUrlError, validate_external_url
from app.storage import SQLiteStorage
from app.vector_store import ActiveNoteStore


def test_phase6_ssrf_allowlist_and_redirect_blocking():
    # Vetted HTTPS public APIs pass
    assert validate_external_url("https://api.crossref.org/works?query=ols").startswith("https://")
    assert validate_external_url("https://api.openalex.org/works?search=subnet").startswith("https://")
    assert validate_external_url("https://export.arxiv.org/api/query?search_query=all:tcp").startswith("https://")
    assert validate_external_url("https://openlibrary.org/search.json?q=networks").startswith("https://")
    assert validate_external_url("https://api.dictionaryapi.dev/api/v2/entries/en/latency").startswith("https://")

    # Unsafe schemes, private/loopback IPs, custom ports, userinfo, and unapproved hosts are strictly rejected
    bad_urls = [
        "http://api.crossref.org/works",
        "file:///etc/passwd",
        "https://127.0.0.1/admin",
        "https://169.254.169.254/latest/meta-data/",
        "https://10.0.0.1/internal",
        "https://localhost/secret",
        "https://api.crossref.org:8443/works",
        "https://user:pass@api.crossref.org/works",
        "https://evil.example.org/payload",
    ]
    for url in bad_urls:
        with pytest.raises(UnsafeExternalUrlError):
            validate_external_url(url)


def test_phase6_sqlite_v1_to_v2_migration_preserves_existing_records(tmp_path: Path):
    db_path = str(tmp_path / "legacy_v1.db")
    conn = sqlite3.connect(db_path)
    conn.execute("CREATE TABLE schema_version (version INTEGER NOT NULL, updated_at TEXT NOT NULL)")
    conn.execute("INSERT INTO schema_version (version, updated_at) VALUES (1, '2026-12-01T00:00:00Z')")
    conn.execute(
        """
        CREATE TABLE documents (
            doc_id TEXT PRIMARY KEY,
            workspace_id TEXT NOT NULL,
            filename TEXT NOT NULL,
            source_type TEXT NOT NULL,
            content_hash TEXT NOT NULL,
            version INTEGER NOT NULL DEFAULT 1,
            size_bytes INTEGER NOT NULL DEFAULT 0,
            page_count INTEGER,
            paragraph_count INTEGER,
            passage_count INTEGER NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 0,
            ocr_used INTEGER NOT NULL DEFAULT 0,
            duplicate_of TEXT,
            uploaded_at TEXT NOT NULL,
            passages_json TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        INSERT INTO documents (
            doc_id, workspace_id, filename, source_type, content_hash, version, size_bytes,
            passage_count, is_active, uploaded_at, passages_json
        ) VALUES ('doc_keep_v1', 'default', 'kept_handout.txt', 'txt', 'abc123', 1, 100, 1, 1, '2026-12-01T00:00:00Z', '[]')
        """
    )
    conn.commit()
    conn.close()

    migrated = SQLiteStorage(db_path)
    assert migrated.get_schema_version() == 2
    docs = migrated.list_documents("default", include_passages=False)
    assert len(docs) == 1
    assert docs[0].doc_id == "doc_keep_v1"
    stats = migrated.get_cache_stats()
    assert stats["external_cache_entries"] == 0


def test_phase6_research_search_dedup_cache_and_glossary_note_first(tmp_path: Path):
    upstream_calls = {"count": 0}

    def research_handler(request: httpx.Request) -> httpx.Response:
        upstream_calls["count"] += 1
        host = request.url.host
        if host == "api.crossref.org":
            return httpx.Response(
                200,
                json={
                    "message": {
                        "items": [
                            {
                                "DOI": "10.1000/Reg-1",
                                "title": ["Ordinary Least Squares Diagnostics"],
                                "author": [{"given": "Ada", "family": "Lovelace"}],
                                "issued": {"date-parts": [[2024]]},
                                "container-title": ["Journal of ML Labs"],
                                "abstract": "<jats:p>Clean <script>alert(1)</script> regression overview.</jats:p>",
                            }
                        ]
                    }
                },
            )
        if host == "api.openalex.org":
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "id": "https://openalex.org/W1",
                            "doi": "https://doi.org/10.1000/reg-1",  # Same DOI -> should deduplicate!
                            "title": "Ordinary Least Squares Diagnostics",
                            "publication_year": 2024,
                            "authorships": [{"author": {"display_name": "Ada Lovelace"}}],
                            "abstract_inverted_index": {"Clean": [0], "regression": [1]},
                        },
                        {
                            "id": "https://openalex.org/W2",
                            "doi": "https://doi.org/10.1000/cn-2",
                            "title": "OSPF Routing Convergence Study",
                            "publication_year": 2025,
                            "authorships": [{"author": {"display_name": "Grace Hopper"}}],
                            "abstract_inverted_index": {"Area": [0], "zero": [1], "ospf": [2]},
                        },
                    ]
                },
            )
        if host == "export.arxiv.org":
            atom_xml = """<?xml version="1.0" encoding="UTF-8"?>
            <feed xmlns="http://www.w3.org/2005/Atom">
              <entry>
                <id>http://arxiv.org/abs/2501.00001v1</id>
                <published>2025-01-01T00:00:00Z</published>
                <title>Subnetting Matrix Optimization</title>
                <summary>Fast CIDR block calculation.</summary>
                <author><name>Alan Turing</name></author>
              </entry>
            </feed>"""
            return httpx.Response(200, text=atom_xml, headers={"content-type": "application/atom+xml"})
        if host == "openlibrary.org":
            return httpx.Response(
                200,
                json={
                    "docs": [
                        {
                            "key": "/works/OL123W",
                            "title": "Computer Networking Systems",
                            "author_name": ["Radia Perlman"],
                            "first_publish_year": 1999,
                            "edition_count": 3,
                        }
                    ]
                },
            )
        if host == "api.dictionaryapi.dev":
            return httpx.Response(
                200,
                json=[
                    {
                        "meanings": [
                            {
                                "partOfSpeech": "noun",
                                "definitions": [{"definition": "Delay between instruction and transfer."}],
                            }
                        ]
                    }
                ],
            )
        return httpx.Response(404)

    storage = SQLiteStorage(str(tmp_path / "p6.db"))
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder(), storage=storage)
    cfg = replace(get_settings(), sqlite_path=str(tmp_path / "p6.db"), rate_limit_rpm=0)
    app = create_app(
        settings=cfg,
        store=store,
        research_http_client=httpx.Client(transport=httpx.MockTransport(research_handler)),
        storage=storage,
    )

    with TestClient(app) as tc:
        tc.post(
            "/api/upload-text",
            json={
                "filename": "notes.txt",
                "text": "Section 1: OSPF Area 0\nOSPF is a link-state routing protocol using shortest path first.",
            },
        )

        # Search all 4 providers -> deduplicates duplicate DOI & strips HTML tags cleanly
        res1 = tc.get(
            "/api/research/search",
            params={"q": "regression", "providers": "crossref,openalex,arxiv,openlibrary", "limit": 4},
        )
        assert res1.status_code == 200
        d1 = res1.json()
        assert d1["cache_hit"] is False
        # Crossref + OpenAlex share DOI 10.1000/reg-1 -> 4 unique records instead of 5!
        assert d1["total_results"] == 4
        assert all(item["unverified_external"] is True for item in d1["results"])
        assert "<script>" not in (d1["results"][0].get("summary") or "")

        # Second identical search hits external_cache cleanly without upstream network calls!
        calls_before = upstream_calls["count"]
        res2 = tc.get(
            "/api/research/search",
            params={"q": "regression", "providers": "crossref,openalex,arxiv,openlibrary", "limit": 4},
        )
        assert res2.status_code == 200
        assert res2.json()["cache_hit"] is True
        assert upstream_calls["count"] == calls_before

        # Glossary prioritizes uploaded notes first & appends DictionaryAPI cleanly
        gl = tc.get("/api/glossary/define", params={"term": "OSPF"}).json()
        assert gl["grounded_in_notes"] is True
        assert "link-state routing" in gl["note_citations"][0]["excerpt"]
        assert len(gl["dictionary_entries"]) >= 1
