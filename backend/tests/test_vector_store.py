from __future__ import annotations

import pytest

from app.parser import NoReadableTextError
from app.vector_store import ActiveNoteStore

from tests.conftest import DeterministicTestEmbedder, build_minimal_pdf


def test_store_replaces_active_document_and_isolates_search():
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder())

    v1 = (
        "Section 1: Intro\nWelcome to the workshop.\n\n"
        "Section 2: Lab 2\nSubmit results.csv after Lab 2."
    ).encode("utf-8")
    meta1 = store.replace_with_file(filename="v1.txt", raw_bytes=v1)
    assert meta1.filename == "v1.txt"

    doc1, hits1 = store.search(["Which file do I submit after Lab 2?"], top_k=3)
    assert doc1.filename == "v1.txt"
    assert any("results.csv" in p.text for p, _ in hits1)

    v2 = (
        "Section 1: Intro\nWelcome to the workshop.\n\n"
        "Section 2: Lab 2\nSubmit summary.pdf after Lab 2."
    ).encode("utf-8")
    meta2 = store.replace_with_file(filename="v2.txt", raw_bytes=v2)
    assert meta2.filename == "v2.txt"
    assert meta2.doc_id != meta1.doc_id

    doc2, hits2 = store.search(["Which file do I submit after Lab 2?"], top_k=3)
    assert doc2.filename == "v2.txt"
    assert any("summary.pdf" in p.text for p, _ in hits2)
    assert all("results.csv" not in p.text for p, _ in hits2)


def test_failed_replacement_keeps_previous_document_usable():
    store = ActiveNoteStore(embedder=DeterministicTestEmbedder())

    v1 = b"Section 2: Lab 2\nSubmit results.csv after Lab 2."
    meta1 = store.replace_with_file(filename="v1.txt", raw_bytes=v1)

    scanned_pdf = build_minimal_pdf([[]])
    with pytest.raises(NoReadableTextError):
        store.replace_with_file(filename="scanned.pdf", raw_bytes=scanned_pdf)

    active = store.get_active_metadata()
    assert active is not None
    assert active.doc_id == meta1.doc_id
    assert active.filename == "v1.txt"

    _, hits = store.search(["Submit after Lab 2"], top_k=1)
    assert "results.csv" in hits[0][0].text
