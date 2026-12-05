from __future__ import annotations

from pathlib import Path

from app.vector_store import ActiveNoteStore, SentenceTransformerEmbedder

SAMPLES_DIR = Path(__file__).resolve().parents[2] / "samples"


def test_real_all_minilm_and_faiss_retrieval_on_sample_handouts():
    embedder = SentenceTransformerEmbedder("sentence-transformers/all-MiniLM-L6-v2")
    store = ActiveNoteStore(embedder=embedder)

    # 1. Version 1 TXT
    v1_bytes = (SAMPLES_DIR / "workshop_handout_v1.txt").read_bytes()
    meta1 = store.replace_with_file(filename="workshop_handout_v1.txt", raw_bytes=v1_bytes)
    assert meta1.passage_count == 5

    _, hits1 = store.search(["Which file do I hand in after the second exercise?"], top_k=6)
    top_texts_v1 = [p.text for p, _ in hits1]
    assert any("Submit results.csv after Lab 2." in t for t in top_texts_v1)

    # 2. Replace with Version 2 TXT -> no Version 1 text remains
    v2_bytes = (SAMPLES_DIR / "workshop_handout_v2.txt").read_bytes()
    meta2 = store.replace_with_file(filename="workshop_handout_v2.txt", raw_bytes=v2_bytes)
    assert meta2.passage_count == 5

    _, hits2 = store.search(
        [
            "When is it due?",
            "Which file do I hand in after the second exercise?\nWhen is it due?",
        ],
        top_k=6,
    )
    top_texts_v2 = [p.text for p, _ in hits2]
    assert any("Submit summary.pdf after Lab 2." in t for t in top_texts_v2)
    assert all("results.csv" not in t for t in top_texts_v2)

    # 3. Text-based PDF sample preserves page numbers
    pdf_bytes = (SAMPLES_DIR / "workshop_handout_v1.pdf").read_bytes()
    meta_pdf = store.replace_with_file(filename="workshop_handout_v1.pdf", raw_bytes=pdf_bytes)
    assert meta_pdf.source_type == "pdf"
    assert meta_pdf.page_count == 2
    _, pdf_hits = store.search(["Which file do I hand in after Lab 2?"], top_k=3)
    lab2_passage = next(p for p, _ in pdf_hits if "Submit results.csv after Lab 2." in p.text)
    assert lab2_passage.page_number == 2
    assert lab2_passage.location_label == "Page 2"
