from __future__ import annotations

import hashlib
import ipaddress
import re
import threading
import time
import urllib.parse
try:
    import defusedxml.ElementTree as ET
except ImportError:
    import xml.etree.ElementTree as ET  # nosec B405 - fallback guarded by <!DOCTYPE / <!ENTITY rejection
from typing import Any, Callable, Optional

import httpx

from .models import Passage
from .storage import SQLiteStorage

ALLOWED_EXTERNAL_HOSTS: frozenset[str] = frozenset(
    {
        "api.crossref.org",
        "api.openalex.org",
        "export.arxiv.org",
        "openlibrary.org",
        "api.dictionaryapi.dev",
    }
)
ALLOWED_EXTERNAL_PROVIDERS: tuple[str, ...] = ("crossref", "openalex", "arxiv", "openlibrary")
MAX_EXTERNAL_RESPONSE_BYTES = 2 * 1024 * 1024  # 2 MB hard cap
POLITE_USER_AGENT = "WorkshopAI/6.0 (Educational Study Companion; mailto:workshop-ai-polite@example.org)"

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_DICT_WORD_RE = re.compile(r"^[A-Za-z][A-Za-z\-]{1,40}$")
_ARXIV_ATOM_NS = "{http://www.w3.org/2005/Atom}"

_ARXIV_LOCK = threading.Lock()
_LAST_ARXIV_CALL_MONO = 0.0
ARXIV_MIN_DELAY_SECONDS = 3.0


class UnsafeExternalUrlError(ValueError):
    """Raised when an outbound URL fails the strict SSRF allowlist validation."""


def validate_external_url(raw_url: str) -> str:
    """
    Strictly allow only HTTPS requests to vetted public API hosts.
    Rejects non-HTTPS schemes, userinfo (@), custom ports, raw IPs, localhost, and private/internal hosts.
    """
    candidate = (raw_url or "").strip()
    parsed = urllib.parse.urlparse(candidate)
    if parsed.scheme != "https":
        raise UnsafeExternalUrlError("Only HTTPS URLs are permitted for external research APIs.")
    if parsed.username or parsed.password or "@" in parsed.netloc:
        raise UnsafeExternalUrlError("Userinfo is forbidden in external API URLs.")
    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        raise UnsafeExternalUrlError("Missing external host.")
    if parsed.port is not None:
        raise UnsafeExternalUrlError("Custom ports are forbidden for public API endpoints.")
    if host in ("localhost", "localhost.localdomain") or host.endswith(".local") or host.endswith(".internal"):
        raise UnsafeExternalUrlError(f"Blocked internal host '{host}'.")
    try:
        ipaddress.ip_address(host)
        raise UnsafeExternalUrlError(f"Raw IP targets are forbidden ('{host}').")
    except ValueError:
        pass
    if host not in ALLOWED_EXTERNAL_HOSTS:
        raise UnsafeExternalUrlError(f"Host '{host}' is not in the vetted Public APIs allowlist.")
    return candidate


def _clean_untrusted_text(raw: Optional[str], max_len: int = 420) -> str:
    text = _HTML_TAG_RE.sub(" ", str(raw or ""))
    text = text.replace("<", " ").replace(">", " ")
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_len:
        return text[:max_len].rstrip() + "…"
    return text


def _safe_https_get(
    url: str,
    *,
    headers: Optional[dict[str, str]] = None,
    http_client: Optional[httpx.Client] = None,
    timeout_s: float = 10.0,
) -> httpx.Response:
    safe_url = validate_external_url(url)
    req_headers = {"User-Agent": POLITE_USER_AGENT, **(headers or {})}
    owns = http_client is None
    client = http_client or httpx.Client(
        timeout=httpx.Timeout(timeout_s, connect=5.0),
        follow_redirects=False,
    )
    try:
        resp = client.get(safe_url, headers=req_headers, follow_redirects=False)
        if 300 <= resp.status_code < 400:
            raise UnsafeExternalUrlError("External redirects are blocked to prevent SSRF pivot attacks.")
        if len(resp.content) > MAX_EXTERNAL_RESPONSE_BYTES:
            raise ValueError("External API response exceeded safe 2 MB size cap.")
        return resp
    finally:
        if owns:
            client.close()


def _reconstruct_openalex_abstract(inv_index: Any) -> str:
    if not isinstance(inv_index, dict):
        return ""
    pos_words: list[tuple[int, str]] = []
    for word, positions in inv_index.items():
        if not isinstance(word, str) or not isinstance(positions, list):
            continue
        for pos in positions[:8]:
            if isinstance(pos, int) and 0 <= pos < 120:
                pos_words.append((pos, word))
    pos_words.sort(key=lambda item: item[0])
    return _clean_untrusted_text(" ".join(w for _, w in pos_words))


def _query_crossref(query: str, limit: int, http_client: Optional[httpx.Client]) -> list[dict[str, Any]]:
    encoded_q = urllib.parse.quote_plus(query)
    url = (
        f"https://api.crossref.org/works?query={encoded_q}&rows={limit}"
        "&select=DOI,title,author,issued,container-title,abstract,URL"
    )
    resp = _safe_https_get(url, http_client=http_client)
    if resp.status_code != 200:
        return []
    items = (resp.json().get("message") or {}).get("items") or []
    out: list[dict[str, Any]] = []
    for item in items:
        raw_title = item.get("title")
        title = _clean_untrusted_text(raw_title[0] if isinstance(raw_title, list) and raw_title else raw_title, 220)
        if not title:
            continue
        doi = str(item.get("DOI") or "").strip().lower() or None
        authors = [
            f"{a.get('given', '')} {a.get('family', '')}".strip()
            for a in (item.get("author") or [])[:4]
            if isinstance(a, dict)
        ]
        date_parts = ((item.get("issued") or {}).get("date-parts") or [[None]])[0]
        year = date_parts[0] if date_parts else None
        venue_list = item.get("container-title") or []
        venue = _clean_untrusted_text(venue_list[0] if isinstance(venue_list, list) and venue_list else "", 120) or None
        link = f"https://doi.org/{doi}" if doi else str(item.get("URL") or "").strip() or None
        out.append(
            {
                "source_kind": "external",
                "provider": "crossref",
                "canonical_id": doi or f"crossref:{hashlib.sha1(title.encode(), usedforsecurity=False).hexdigest()[:10]}",
                "doi": doi,
                "title": title,
                "authors": [a for a in authors if a],
                "year": year,
                "venue": venue,
                "url": link,
                "summary": _clean_untrusted_text(item.get("abstract") or "") or None,
                "unverified_external": True,
            }
        )
    return out


def _query_openalex(query: str, limit: int, http_client: Optional[httpx.Client]) -> list[dict[str, Any]]:
    encoded_q = urllib.parse.quote_plus(query)
    url = (
        f"https://api.openalex.org/works?search={encoded_q}&per-page={limit}"
        "&select=id,doi,title,publication_year,authorships,primary_location,abstract_inverted_index"
    )
    resp = _safe_https_get(url, http_client=http_client)
    if resp.status_code != 200:
        return []
    items = resp.json().get("results") or []
    out: list[dict[str, Any]] = []
    for item in items:
        title = _clean_untrusted_text(item.get("title"), 220)
        if not title:
            continue
        raw_doi = str(item.get("doi") or "").strip().lower()
        doi = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", raw_doi) if raw_doi else None
        authors = [
            _clean_untrusted_text((au.get("author") or {}).get("display_name"), 60)
            for au in (item.get("authorships") or [])[:4]
            if isinstance(au, dict)
        ]
        source = ((item.get("primary_location") or {}).get("source") or {}).get("display_name")
        link = f"https://doi.org/{doi}" if doi else str(item.get("id") or "").strip() or None
        out.append(
            {
                "source_kind": "external",
                "provider": "openalex",
                "canonical_id": doi or str(item.get("id") or ""),
                "doi": doi,
                "title": title,
                "authors": [a for a in authors if a],
                "year": item.get("publication_year"),
                "venue": _clean_untrusted_text(source, 120) or None,
                "url": link,
                "summary": _reconstruct_openalex_abstract(item.get("abstract_inverted_index")) or None,
                "unverified_external": True,
            }
        )
    return out


def _query_arxiv(
    query: str,
    limit: int,
    http_client: Optional[httpx.Client],
    *,
    enforce_spacing: bool = True,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> list[dict[str, Any]]:
    global _LAST_ARXIV_CALL_MONO
    encoded_q = urllib.parse.quote_plus(query)
    url = f"https://export.arxiv.org/api/query?search_query=all:{encoded_q}&start=0&max_results={limit}"

    with _ARXIV_LOCK:
        if enforce_spacing:
            elapsed = time.monotonic() - _LAST_ARXIV_CALL_MONO
            if _LAST_ARXIV_CALL_MONO > 0 and elapsed < ARXIV_MIN_DELAY_SECONDS:
                sleep_fn(ARXIV_MIN_DELAY_SECONDS - elapsed)
        resp = _safe_https_get(url, http_client=http_client, timeout_s=12.0)
        _LAST_ARXIV_CALL_MONO = time.monotonic()

    if resp.status_code != 200:
        return []
    xml_text = resp.text or ""
    if "<!DOCTYPE" in xml_text.upper() or "<!ENTITY" in xml_text.upper():
        return []
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        return []

    out: list[dict[str, Any]] = []
    for entry in root.findall(f"{_ARXIV_ATOM_NS}entry")[:limit]:
        title = _clean_untrusted_text(entry.findtext(f"{_ARXIV_ATOM_NS}title"), 220)
        if not title:
            continue
        raw_id = (entry.findtext(f"{_ARXIV_ATOM_NS}id") or "").strip()
        published = (entry.findtext(f"{_ARXIV_ATOM_NS}published") or "")[:4]
        authors = [
            _clean_untrusted_text(a.findtext(f"{_ARXIV_ATOM_NS}name"), 60)
            for a in entry.findall(f"{_ARXIV_ATOM_NS}author")[:4]
        ]
        summary = _clean_untrusted_text(entry.findtext(f"{_ARXIV_ATOM_NS}summary"), 420)
        arxiv_id = raw_id.rsplit("/abs/", 1)[-1] if "/abs/" in raw_id else raw_id
        out.append(
            {
                "source_kind": "external",
                "provider": "arxiv",
                "canonical_id": f"arxiv:{arxiv_id}",
                "doi": None,
                "title": title,
                "authors": [a for a in authors if a],
                "year": int(published) if published.isdigit() else None,
                "venue": "arXiv Preprint",
                "url": raw_id or None,
                "summary": summary or None,
                "unverified_external": True,
            }
        )
    return out


def _query_openlibrary(query: str, limit: int, http_client: Optional[httpx.Client]) -> list[dict[str, Any]]:
    encoded_q = urllib.parse.quote_plus(query)
    url = (
        f"https://openlibrary.org/search.json?q={encoded_q}&limit={limit}"
        "&fields=key,title,author_name,first_publish_year,isbn,edition_count"
    )
    resp = _safe_https_get(url, http_client=http_client)
    if resp.status_code != 200:
        return []
    docs = resp.json().get("docs") or []
    out: list[dict[str, Any]] = []
    for d in docs[:limit]:
        title = _clean_untrusted_text(d.get("title"), 220)
        if not title:
            continue
        key = str(d.get("key") or "").strip()
        authors = [_clean_untrusted_text(a, 60) for a in (d.get("author_name") or [])[:4]]
        editions = d.get("edition_count")
        summary = f"Book catalog entry · {editions} edition(s)" if editions else "Open Library book record"
        out.append(
            {
                "source_kind": "external",
                "provider": "openlibrary",
                "canonical_id": f"openlibrary:{key or hashlib.sha1(title.encode(), usedforsecurity=False).hexdigest()[:8]}",
                "doi": None,
                "title": title,
                "authors": [a for a in authors if a],
                "year": d.get("first_publish_year"),
                "venue": "Open Library",
                "url": f"https://openlibrary.org{key}" if key.startswith("/") else None,
                "summary": summary,
                "unverified_external": True,
            }
        )
    return out


def _deduplicate_results(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen_keys: set[str] = set()
    deduped: list[dict[str, Any]] = []
    for item in items:
        doi = (item.get("doi") or "").strip().lower()
        title_norm = re.sub(r"[^a-z0-9]+", "", (item.get("title") or "").lower())[:90]
        dedup_key = f"doi:{doi}" if doi else f"title:{title_norm}"
        if not title_norm or dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)
        deduped.append(item)
    return deduped


def search_public_research(
    *,
    query: str,
    providers: Optional[list[str]] = None,
    limit: int = 5,
    storage: Optional[SQLiteStorage] = None,
    http_client: Optional[httpx.Client] = None,
    enforce_arxiv_delay: bool = True,
) -> dict[str, Any]:
    clean_q = re.sub(r"\s+", " ", (query or "").strip())[:160]
    if not clean_q:
        raise ValueError("Research query must not be empty.")
    capped_limit = max(1, min(10, int(limit)))

    requested = [p.strip().lower() for p in (providers or ["crossref", "openalex"]) if p and p.strip()]
    selected = [p for p in requested if p in ALLOWED_EXTERNAL_PROVIDERS] or ["crossref", "openalex"]

    cache_key = f"research::{'+'.join(sorted(selected))}::{capped_limit}::{clean_q.lower()}"
    if storage is not None:
        cached = storage.get_external_cache(cache_key)
        if cached is not None:
            cached["cache_hit"] = True
            return cached

    raw_items: list[dict[str, Any]] = []
    provider_status: dict[str, str] = {}
    for prov in selected:
        try:
            if prov == "crossref":
                hits = _query_crossref(clean_q, capped_limit, http_client)
            elif prov == "openalex":
                hits = _query_openalex(clean_q, capped_limit, http_client)
            elif prov == "arxiv":
                hits = _query_arxiv(clean_q, capped_limit, http_client, enforce_spacing=enforce_arxiv_delay)
            elif prov == "openlibrary":
                hits = _query_openlibrary(clean_q, capped_limit, http_client)
            else:
                hits = []
            raw_items.extend(hits)
            provider_status[prov] = "ok"
        except Exception:
            provider_status[prov] = "unavailable"

    results = _deduplicate_results(raw_items)
    payload: dict[str, Any] = {
        "query": clean_q,
        "providers_checked": selected,
        "provider_status": provider_status,
        "total_results": len(results),
        "results": results,
        "cache_hit": False,
        "notice": "External public API metadata/abstracts — verify claims directly against uploaded workshop notes.",
    }
    if storage is not None and results:
        storage.set_external_cache(cache_key, ",".join(selected), clean_q, payload, ttl_seconds=1800)
    return payload


def lookup_glossary_term(
    *,
    term: str,
    passages: list[Passage],
    enable_dictionary_api: bool = True,
    storage: Optional[SQLiteStorage] = None,
    http_client: Optional[httpx.Client] = None,
) -> dict[str, Any]:
    """
    Resolve a technical term using active uploaded workshop notes FIRST,
    and optionally fall back to Free Dictionary API metadata for plain English terms.
    """
    clean_term = re.sub(r"\s+", " ", (term or "").strip())[:80]
    if not clean_term:
        raise ValueError("Glossary term must not be empty.")

    pattern = re.compile(rf"\b{re.escape(clean_term)}\b", re.IGNORECASE)
    note_hits: list[dict[str, Any]] = []
    for p in passages:
        if pattern.search(p.text or "") or (p.section_title and pattern.search(p.section_title)):
            note_hits.append(
                {
                    "passage_id": p.passage_id,
                    "doc_id": p.doc_id,
                    "filename": p.filename,
                    "location_label": p.location_label,
                    "section_title": p.section_title,
                    "excerpt": p.text,
                }
            )
            if len(note_hits) >= 4:
                break

    dictionary_entries: list[dict[str, Any]] = []
    dict_source = "not_queried"
    if enable_dictionary_api and _DICT_WORD_RE.fullmatch(clean_term):
        cache_key = f"dict::{clean_term.lower()}"
        cached_dict = storage.get_external_cache(cache_key) if storage is not None else None
        if cached_dict is not None:
            dictionary_entries = cached_dict.get("entries", [])
            dict_source = "dictionaryapi_cached"
        else:
            url = f"https://api.dictionaryapi.dev/api/v2/entries/en/{urllib.parse.quote(clean_term.lower())}"
            try:
                resp = _safe_https_get(url, http_client=http_client)
                if resp.status_code == 200:
                    raw_entries = resp.json()
                    if isinstance(raw_entries, list):
                        for entry in raw_entries[:2]:
                            for meaning in (entry.get("meanings") or [])[:3]:
                                pos = str(meaning.get("partOfSpeech") or "")
                                for def_item in (meaning.get("definitions") or [])[:2]:
                                    defn = _clean_untrusted_text(def_item.get("definition"), 280)
                                    if defn:
                                        dictionary_entries.append(
                                            {
                                                "part_of_speech": pos,
                                                "definition": defn,
                                                "example": _clean_untrusted_text(def_item.get("example"), 180) or None,
                                            }
                                        )
                        dict_source = "dictionaryapi_live"
                        if storage is not None and dictionary_entries:
                            storage.set_external_cache(
                                cache_key,
                                "dictionaryapi",
                                clean_term,
                                {"entries": dictionary_entries},
                                ttl_seconds=86400,
                            )
                else:
                    dict_source = "not_found"
            except Exception:
                dict_source = "unavailable"

    return {
        "term": clean_term,
        "grounded_in_notes": len(note_hits) > 0,
        "note_citations": note_hits,
        "dictionary_entries": dictionary_entries,
        "dictionary_source": dict_source,
    }
