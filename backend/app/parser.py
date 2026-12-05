from __future__ import annotations

import io
import re
from typing import Literal

from pypdf import PdfReader

from .models import Passage


class DocumentParseError(Exception):
    """Base error raised when an uploaded handout cannot be parsed."""


class NoReadableTextError(DocumentParseError):
    """Raised when a PDF or TXT handout contains no extractable text."""


class UnsupportedFileTypeError(DocumentParseError):
    """Raised when the uploaded file is not a PDF or TXT file."""


_SECTION_HEADER_RE = re.compile(
    r"^(?:#{1,6}\s+(?P<md_title>.+)|"
    r"(?:Section|Part|Module|Unit|Chapter)\s+(?P<sec_num>\d+)\s*(?:[:.\-—]\s*(?P<sec_title>.*))?)$",
    re.IGNORECASE,
)


def _normalize_newlines(text: str) -> str:
    return text.replace("\r\n", "\n").replace("\r", "\n")


def _split_long_block_preserving_text(block: str, max_chars: int) -> list[str]:
    """Split a long block into shorter passages without altering the underlying wording."""
    cleaned = block.strip()
    if len(cleaned) <= max_chars:
        return [cleaned] if cleaned else []

    # Try splitting on sentence boundaries or newlines while keeping exact slices.
    spans = list(re.finditer(r"[^\n.!?]+(?:[.!?]+(?=\s|$)|\n|$)", cleaned))
    if not spans:
        spans = []

    pieces: list[str] = []
    chunk_start = 0
    last_good_end = 0

    for match in spans:
        end = match.end()
        candidate = cleaned[chunk_start:end].strip()
        if len(candidate) <= max_chars:
            last_good_end = end
            continue

        if last_good_end > chunk_start:
            piece = cleaned[chunk_start:last_good_end].strip()
            if piece:
                pieces.append(piece)
            chunk_start = last_good_end
            while chunk_start < len(cleaned) and cleaned[chunk_start].isspace():
                chunk_start += 1
            last_good_end = end
            # If single sentence itself exceeds max_chars, hard-split at whitespace boundaries.
            if len(cleaned[chunk_start:end].strip()) > max_chars:
                sub = cleaned[chunk_start:end].strip()
                pieces.extend(_hard_split_at_spaces(sub, max_chars))
                chunk_start = end
                while chunk_start < len(cleaned) and cleaned[chunk_start].isspace():
                    chunk_start += 1
                last_good_end = chunk_start
        else:
            # Single sentence longer than max_chars from chunk_start
            sub = cleaned[chunk_start:end].strip()
            pieces.extend(_hard_split_at_spaces(sub, max_chars))
            chunk_start = end
            while chunk_start < len(cleaned) and cleaned[chunk_start].isspace():
                chunk_start += 1
            last_good_end = chunk_start

    if chunk_start < len(cleaned):
        tail = cleaned[chunk_start:].strip()
        if tail:
            if len(tail) > max_chars:
                pieces.extend(_hard_split_at_spaces(tail, max_chars))
            else:
                pieces.append(tail)

    return pieces


def _hard_split_at_spaces(text: str, max_chars: int) -> list[str]:
    out: list[str] = []
    idx = 0
    n = len(text)
    while idx < n:
        if n - idx <= max_chars:
            part = text[idx:].strip()
            if part:
                out.append(part)
            break
        cut = text.rfind(" ", idx, idx + max_chars + 1)
        if cut <= idx:
            cut = idx + max_chars
        part = text[idx:cut].strip()
        if part:
            out.append(part)
        idx = cut
        while idx < n and text[idx].isspace():
            idx += 1
    return out


def _detect_section(block: str, running_section_num: int | None) -> tuple[int | None, str | None]:
    first_line = block.strip().splitlines()[0].strip()
    m = _SECTION_HEADER_RE.match(first_line)
    if not m:
        return None, None
    if m.group("md_title"):
        next_num = (running_section_num or 0) + 1
        return next_num, m.group("md_title").strip()
    sec_num = int(m.group("sec_num"))
    sec_title = (m.group("sec_title") or "").strip() or first_line
    return sec_num, sec_title


def parse_text_notes(
    *,
    doc_id: str,
    filename: str,
    raw_text: str,
    source_type: Literal["txt", "pasted"] = "txt",
    max_chars: int = 550,
) -> tuple[list[Passage], int]:
    """Split TXT or pasted notes into short passages preserving exact text and section/paragraph numbers."""
    normalized = _normalize_newlines(raw_text)
    if not normalized.strip():
        raise NoReadableTextError(
            "The notes contain no readable text. Please upload a non-empty TXT or text-based PDF, or paste your notes."
        )

    blocks = [b.strip() for b in re.split(r"\n\s*\n", normalized.strip()) if b.strip()]
    # If the file is a single long block separated only by single newlines, split by lines into logical paragraphs
    if len(blocks) == 1 and len(blocks[0]) > max_chars and "\n" in blocks[0]:
        blocks = [line.strip() for line in blocks[0].splitlines() if line.strip()]

    passages: list[Passage] = []
    current_section_num: int | None = None
    current_section_title: str | None = None
    paragraph_num = 0
    passage_counter = 0

    for block in blocks:
        sec_num, sec_title = _detect_section(block, current_section_num)
        if sec_num is not None:
            current_section_num = sec_num
            current_section_title = sec_title

        paragraph_num += 1
        chunks = _split_long_block_preserving_text(block, max_chars=max_chars)
        for chunk in chunks:
            passage_counter += 1
            if current_section_num is not None:
                location_label = f"Section {current_section_num} · Paragraph {paragraph_num}"
            else:
                location_label = f"Paragraph {paragraph_num}"

            passages.append(
                Passage(
                    passage_id=f"P{passage_counter}",
                    doc_id=doc_id,
                    filename=filename,
                    source_type=source_type,
                    text=chunk,
                    page_number=None,
                    section_number=current_section_num,
                    section_title=current_section_title,
                    paragraph_number=paragraph_num,
                    location_label=location_label,
                )
            )

    if not passages:
        raise NoReadableTextError(
            "The notes contain no readable text. Please upload a non-empty TXT or text-based PDF, or paste your notes."
        )

    return passages, paragraph_num


def parse_pdf_notes(
    *,
    doc_id: str,
    filename: str,
    raw_bytes: bytes,
    max_chars: int = 550,
) -> tuple[list[Passage], int]:
    """Extract text page-by-page from a PDF and split into short passages with page numbers."""
    try:
        reader = PdfReader(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise DocumentParseError(
            "Could not read this PDF file. Please verify the file is a valid text-based PDF or paste the notes."
        ) from exc

    if reader.is_encrypted:
        try:
            decrypted = reader.decrypt("")
            if not decrypted:
                raise DocumentParseError(
                    "This PDF is password-protected. Please upload an unlocked text-based PDF or paste the notes."
                )
        except DocumentParseError:
            raise
        except Exception as exc:
            raise DocumentParseError(
                "This PDF is password-protected or unreadable. Please upload a text-based PDF or paste the notes."
            ) from exc

    total_pages = len(reader.pages)
    if total_pages == 0:
        raise NoReadableTextError(
            "This PDF contains no readable text. Please upload a text-based PDF or paste the notes."
        )

    passages: list[Passage] = []
    passage_counter = 0

    for page_idx, page in enumerate(reader.pages, start=1):
        try:
            extracted = page.extract_text() or ""
        except Exception:
            extracted = ""

        normalized = _normalize_newlines(extracted).strip()
        if not normalized:
            continue

        blocks = [b.strip() for b in re.split(r"\n\s*\n", normalized) if b.strip()]
        if len(blocks) == 1 and len(blocks[0]) > max_chars and "\n" in blocks[0]:
            # Group single-newline lines into short paragraph-sized blocks when pypdf collapses blank lines
            lines = [ln.strip() for ln in blocks[0].splitlines() if ln.strip()]
            grouped: list[str] = []
            buf: list[str] = []
            buf_len = 0
            for ln in lines:
                added_len = len(ln) + (1 if buf else 0)
                if buf and buf_len + added_len > max_chars:
                    grouped.append("\n".join(buf))
                    buf = [ln]
                    buf_len = len(ln)
                else:
                    buf.append(ln)
                    buf_len += added_len
            if buf:
                grouped.append("\n".join(buf))
            blocks = grouped

        page_para_num = 0
        for block in blocks:
            page_para_num += 1
            chunks = _split_long_block_preserving_text(block, max_chars=max_chars)
            for chunk in chunks:
                passage_counter += 1
                passages.append(
                    Passage(
                        passage_id=f"P{passage_counter}",
                        doc_id=doc_id,
                        filename=filename,
                        source_type="pdf",
                        text=chunk,
                        page_number=page_idx,
                        section_number=None,
                        section_title=None,
                        paragraph_number=page_para_num,
                        location_label=f"Page {page_idx}",
                    )
                )

    if not passages:
        raise NoReadableTextError(
            "This PDF contains no readable text (it may be scanned or image-only). You can upload a text-based PDF or paste the notes."
        )

    return passages, total_pages


def decode_text_bytes(raw_bytes: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return raw_bytes.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw_bytes.decode("utf-8", errors="replace")


def parse_uploaded_file(
    *,
    doc_id: str,
    filename: str,
    raw_bytes: bytes,
    max_chars: int = 550,
) -> tuple[list[Passage], Literal["pdf", "txt"], int | None, int | None]:
    """Dispatch PDF vs TXT parsing and return (passages, source_type, page_count, paragraph_count)."""
    lower_name = (filename or "").lower().strip()
    if lower_name.endswith(".pdf"):
        passages, page_count = parse_pdf_notes(
            doc_id=doc_id,
            filename=filename,
            raw_bytes=raw_bytes,
            max_chars=max_chars,
        )
        return passages, "pdf", page_count, None
    if lower_name.endswith(".txt"):
        text = decode_text_bytes(raw_bytes)
        passages, paragraph_count = parse_text_notes(
            doc_id=doc_id,
            filename=filename,
            raw_text=text,
            source_type="txt",
            max_chars=max_chars,
        )
        return passages, "txt", None, paragraph_count
    raise UnsupportedFileTypeError(
        "Only text-based PDF (.pdf) and plain text (.txt) files are supported. You can also paste your notes directly."
    )
