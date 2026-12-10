from __future__ import annotations

import io
import re
from collections import Counter
from typing import Literal, Optional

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
    r"(?:Section|Part|Module|Unit|Chapter|Exercise|Lab|Week|Task)\s+(?P<sec_num>\d+)\s*(?:[:.\-—]\s*(?P<sec_title>.*))?)$",
    re.IGNORECASE,
)
_STEP_HEADER_RE = re.compile(r"^(Step\s+\d+\s*(?:[:.\-—]\s*.+)?)$", re.IGNORECASE)
_PRIVATE_USE_BULLET_RE = re.compile(r"^[\ue000-\uf8ff]+\s*", re.MULTILINE)
_PRIVATE_USE_ANY_RE = re.compile(r"[\ue000-\uf8ff]+")


def _normalize_newlines(text: str) -> str:
    cleaned = text.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n")
    # Replace lone UTF-16 surrogates from malformed PDF font CMaps so JSON/SQLite UTF-8 never crashes.
    cleaned = cleaned.encode("utf-8", errors="replace").decode("utf-8")
    cleaned = _PRIVATE_USE_BULLET_RE.sub("- ", cleaned)
    return _PRIVATE_USE_ANY_RE.sub(" ", cleaned)


def _split_table_preserving_header(block: str, max_chars: int) -> list[str]:
    """Split a Markdown/pipe table across chunks while repeating its column header on each continuation."""
    lines = [ln.rstrip() for ln in block.splitlines() if ln.strip()]
    header_idx = next((idx for idx, ln in enumerate(lines) if ln.count("|") >= 2), -1)
    if header_idx == -1 or len(lines) - header_idx < 3:
        return _split_long_lines_preserving_indent(block, max_chars)

    preamble = lines[:header_idx]
    header = lines[header_idx]
    next_idx = header_idx + 1
    has_sep = bool(re.match(r"^\s*\|?[\s:\-|]+\|[\s:\-|]*$", lines[next_idx]))
    table_header_lines = lines[header_idx : next_idx + 1] if has_sep else [header]
    prefix_text = "\n".join(table_header_lines)
    body_lines = lines[header_idx + len(table_header_lines) :]

    chunks: list[str] = []
    cur = list(preamble) + list(table_header_lines)
    cur_len = len("\n".join(cur))
    limit = max(max_chars, len(prefix_text) + 140)
    for row in body_lines:
        row_cost = len(row) + 1
        has_rows = len(cur) > (len(preamble) + len(table_header_lines) if not chunks else len(table_header_lines))
        if has_rows and cur_len + row_cost > limit:
            chunks.append("\n".join(cur))
            cur = list(table_header_lines) + [row]
            cur_len = len(prefix_text) + row_cost
        else:
            cur.append(row)
            cur_len += row_cost
    if cur:
        chunks.append("\n".join(cur))
    return chunks or [block]


def _is_code_block(text: str) -> bool:
    if "```" in text:
        return True
    lines = [ln for ln in text.splitlines() if ln.strip()]
    if len(lines) < 2:
        return False
    code_hits = sum(
        1
        for ln in lines
        if re.match(
            r"^\s*(?:import\s|from\s|def\s|class\s|for\s|while\s|if\s|return\s|df[\.\[\s=]|plt\.|router[>#]|switch[>#]|#include|int\s+main|SELECT\s)",
            ln,
            re.IGNORECASE,
        )
        or ln.startswith("    ")
    )
    return code_hits >= 2


def _is_pipe_table_block(text: str) -> bool:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if len(lines) < 3:
        return False
    pipe_lines = sum(1 for ln in lines if ln.count("|") >= 2)
    return pipe_lines >= 3


def _split_long_block_preserving_text(block: str, max_chars: int) -> list[str]:
    """Split a long block into shorter passages without breaking code blocks or table headers."""
    cleaned = block.strip()
    if not cleaned:
        return []
    if _is_code_block(cleaned):
        if len(cleaned) <= max_chars + 160:
            return [cleaned]
        return _split_long_lines_preserving_indent(cleaned, max_chars + 120)
    if _is_pipe_table_block(cleaned):
        if len(cleaned) <= max_chars + 160:
            return [cleaned]
        return _split_table_preserving_header(cleaned, max_chars + 80)
    if len(cleaned) <= max_chars:
        return [cleaned]

    spans = list(re.finditer(r"[^\n.!?]+(?:[.!?]+(?=\s|$)|\n|$)", cleaned))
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
            if len(cleaned[chunk_start:end].strip()) > max_chars:
                sub = cleaned[chunk_start:end].strip()
                pieces.extend(_hard_split_at_spaces(sub, max_chars))
                chunk_start = end
                while chunk_start < len(cleaned) and cleaned[chunk_start].isspace():
                    chunk_start += 1
                last_good_end = chunk_start
        else:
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


def _detect_section(block: str, running_section_num: Optional[int]) -> tuple[Optional[int], Optional[str]]:
    for raw_ln in block.strip().splitlines()[:6]:
        line = raw_ln.strip()
        if not line:
            continue
        m = _SECTION_HEADER_RE.match(line)
        if m:
            if m.group("md_title"):
                next_num = (running_section_num or 0) + 1
                return next_num, m.group("md_title").strip()
            sec_num = int(m.group("sec_num"))
            sec_title = (m.group("sec_title") or "").strip() or line
            return sec_num, sec_title
    return None, None


def _detect_step_subtitle(block: str) -> Optional[str]:
    for raw_ln in block.splitlines()[:3]:
        ln = raw_ln.strip()
        if not ln:
            continue
        m = _STEP_HEADER_RE.match(ln)
        if m:
            return m.group(1).strip()
    return None


def _split_long_lines_preserving_indent(raw_block: str, max_chars: int) -> list[str]:
    """Split an un-paragraphed multi-line block into bounded chunks while keeping code indentation and Step headers intact."""
    lines = [ln.rstrip() for ln in raw_block.splitlines() if ln.strip()]
    grouped: list[str] = []
    buf: list[str] = []
    buf_len = 0
    for ln in lines:
        stripped = ln.strip()
        is_step_boundary = bool(
            _STEP_HEADER_RE.match(stripped) or _SECTION_HEADER_RE.match(stripped)
        )
        added_len = len(ln) + (1 if buf else 0)
        if buf and ((is_step_boundary and buf_len >= 120) or buf_len + added_len > max_chars):
            grouped.append("\n".join(buf))
            buf = [ln]
            buf_len = len(ln)
        else:
            buf.append(ln)
            buf_len += added_len
    if buf:
        grouped.append("\n".join(buf))
    return grouped


def _strip_repeated_pdf_boilerplate(raw_pages: list[str]) -> list[str]:
    """Remove identical tiny header/footer lines repeated on >= 3 pages (only when >= 4 pages exist)."""
    if len(raw_pages) < 4:
        return raw_pages
    edge_counts: Counter[str] = Counter()
    for page in raw_pages:
        lines = [ln.strip() for ln in page.splitlines() if ln.strip()]
        if not lines:
            continue
        for edge in {lines[0], lines[-1]}:
            if len(edge) <= 80:
                edge_counts[edge] += 1

    boilerplate = {ln for ln, cnt in edge_counts.items() if cnt >= max(3, len(raw_pages) // 2)}
    if not boilerplate:
        return raw_pages

    cleaned_pages: list[str] = []
    for page in raw_pages:
        lines = page.splitlines()
        kept = [ln for ln in lines if ln.strip() not in boilerplate]
        cleaned_pages.append("\n".join(kept))
    return cleaned_pages


def _try_optional_ocr(raw_bytes: bytes) -> list[str]:
    """Optional OCR fallback when ENABLE_OCR=true and pytesseract + pdf2image are installed."""
    try:
        from pdf2image import convert_from_bytes  # type: ignore
        import pytesseract  # type: ignore
    except ImportError:
        return []

    try:
        images = convert_from_bytes(raw_bytes)
        return [pytesseract.image_to_string(img) or "" for img in images]
    except Exception:
        return []


def parse_text_notes(
    *,
    doc_id: str,
    filename: str,
    raw_text: str,
    source_type: Literal["txt", "pasted"] = "txt",
    max_chars: int = 550,
    version: int = 1,
) -> tuple[list[Passage], int]:
    """Split TXT or pasted notes into short passages preserving exact text and section/paragraph numbers."""
    normalized = _normalize_newlines(raw_text)
    if not normalized.strip():
        raise NoReadableTextError(
            "The notes contain no readable text. Please upload a non-empty TXT or text-based PDF, or paste your notes."
        )

    blocks = [b.strip("\r\n") for b in re.split(r"\n\s*\n", normalized.strip("\r\n")) if b.strip()]
    if len(blocks) == 1 and len(blocks[0]) > max_chars and "\n" in blocks[0]:
        blocks = _split_long_lines_preserving_indent(blocks[0], max_chars)

    passages: list[Passage] = []
    current_section_num: Optional[int] = None
    current_section_title: Optional[str] = None
    paragraph_num = 0
    passage_counter = 0

    for block in blocks:
        sec_num, sec_title = _detect_section(block, current_section_num)
        if sec_num is not None:
            current_section_num = sec_num
            current_section_title = sec_title
        else:
            step_sub = _detect_step_subtitle(block)
            if step_sub and current_section_num is None:
                current_section_title = step_sub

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
                    doc_title=filename,
                    version=version,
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
    version: int = 1,
    enable_ocr: bool = False,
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

    raw_pages: list[str] = []
    for page in reader.pages:
        try:
            extracted = page.extract_text() or ""
        except Exception:
            extracted = ""
        raw_pages.append(_normalize_newlines(extracted).strip())

    ocr_used = False
    if not any(raw_pages) and enable_ocr:
        ocr_pages = _try_optional_ocr(raw_bytes)
        if any(p.strip() for p in ocr_pages):
            raw_pages = [_normalize_newlines(p).strip() for p in ocr_pages]
            ocr_used = True

    cleaned_pages = _strip_repeated_pdf_boilerplate(raw_pages)

    passages: list[Passage] = []
    passage_counter = 0
    running_section_num: Optional[int] = None
    running_section_title: Optional[str] = None

    for page_idx, normalized in enumerate(cleaned_pages, start=1):
        if not normalized.strip():
            continue

        blocks = [b.strip("\r\n") for b in re.split(r"\n\s*\n", normalized) if b.strip()]
        if len(blocks) == 1 and len(blocks[0]) > max_chars and "\n" in blocks[0]:
            blocks = _split_long_lines_preserving_indent(blocks[0], max_chars)

        page_para_num = 0
        for block in blocks:
            sec_num, sec_title = _detect_section(block, running_section_num)
            if sec_num is not None:
                running_section_num = sec_num
                running_section_title = sec_title
            else:
                step_sub = _detect_step_subtitle(block)
                if step_sub:
                    running_section_title = step_sub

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
                        section_number=running_section_num,
                        section_title=running_section_title,
                        paragraph_number=page_para_num,
                        location_label=f"Page {page_idx}",
                        doc_title=filename,
                        version=version,
                        ocr_extracted=ocr_used,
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
    version: int = 1,
    enable_ocr: bool = False,
) -> tuple[list[Passage], Literal["pdf", "txt"], Optional[int], Optional[int]]:
    """Dispatch PDF vs TXT parsing and return (passages, source_type, page_count, paragraph_count)."""
    lower_name = (filename or "").lower().strip()
    if lower_name.endswith(".pdf"):
        passages, page_count = parse_pdf_notes(
            doc_id=doc_id,
            filename=filename,
            raw_bytes=raw_bytes,
            max_chars=max_chars,
            version=version,
            enable_ocr=enable_ocr,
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
            version=version,
        )
        return passages, "txt", None, paragraph_count
    raise UnsupportedFileTypeError(
        "Only text-based PDF (.pdf) and plain text (.txt) files are supported. You can also paste your notes directly."
    )
