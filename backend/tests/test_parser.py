from __future__ import annotations

import pytest

from app.parser import (
    NoReadableTextError,
    UnsupportedFileTypeError,
    parse_pdf_notes,
    parse_text_notes,
    parse_uploaded_file,
)

from tests.conftest import build_minimal_pdf


def test_parse_txt_preserves_exact_text_and_sections():
    raw = (
        "Workshop Handout — Version 1\n\n"
        "Section 1: Setup\n"
        "Install Python before the workshop.\n\n"
        "Section 2: Lab 2 Submission\n"
        "Submit results.csv after Lab 2. Keep headers lowercase."
    )
    passages, para_count = parse_text_notes(
        doc_id="doc1",
        filename="workshop_v1.txt",
        raw_text=raw,
        source_type="txt",
    )
    assert para_count == 3
    assert len(passages) == 3
    assert passages[2].filename == "workshop_v1.txt"
    assert passages[2].section_number == 2
    assert passages[2].paragraph_number == 3
    assert passages[2].location_label == "Section 2 · Paragraph 3"
    assert "Submit results.csv after Lab 2. Keep headers lowercase." in passages[2].text


def test_parse_pdf_preserves_page_numbers_and_exact_text():
    pdf_bytes = build_minimal_pdf(
        [
            ["Workshop Page One", "Install dependencies in Lab 1."],
            ["Workshop Page Two", "Submit results.csv after Lab 2."],
        ]
    )
    passages, page_count = parse_pdf_notes(
        doc_id="pdf1",
        filename="handout.pdf",
        raw_bytes=pdf_bytes,
    )
    assert page_count == 2
    assert len(passages) == 2
    assert passages[0].page_number == 1
    assert passages[0].location_label == "Page 1"
    assert "Install dependencies in Lab 1." in passages[0].text
    assert passages[1].page_number == 2
    assert passages[1].location_label == "Page 2"
    assert "Submit results.csv after Lab 2." in passages[1].text


def test_scanned_pdf_with_no_text_raises_clear_error():
    empty_pdf = build_minimal_pdf([[]])
    with pytest.raises(NoReadableTextError) as exc_info:
        parse_uploaded_file(doc_id="pdf_empty", filename="scanned.pdf", raw_bytes=empty_pdf)
    msg = str(exc_info.value).lower()
    assert "no readable text" in msg
    assert "text-based pdf" in msg
    assert "paste" in msg


def test_unsupported_extension_raises_error():
    with pytest.raises(UnsupportedFileTypeError):
        parse_uploaded_file(doc_id="bad", filename="notes.docx", raw_bytes=b"hello")
