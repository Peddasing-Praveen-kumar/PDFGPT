from __future__ import annotations

import json
import re
from typing import Any, Optional

import httpx

from .config import Settings, get_groq_api_key
from .models import ChatResponse, ChatTurn, Citation, Passage


class GroqServiceError(Exception):
    """Raised when the Groq API is missing credentials, unreachable, or returns an upstream failure."""

    def __init__(self, *, error_type: str, message: str, status_code: int = 503) -> None:
        super().__init__(message)
        self.error_type = error_type
        self.message = message
        self.status_code = status_code


_CITATION_TOKEN_RE = re.compile(r"\[([pP]\d+)\]")


def _format_passages_for_prompt(retrieved: list[tuple[Passage, float]]) -> str:
    blocks: list[str] = []
    for passage, _score in retrieved:
        blocks.append(
            f"[{passage.passage_id}] ({passage.filename} — {passage.location_label})\n{passage.text}"
        )
    return "\n\n".join(blocks)


def _extract_json_payload(raw_content: str) -> Optional[dict[str, Any]]:
    text = (raw_content or "").strip()
    if not text:
        return None

    # Strip optional markdown code fences if a model wraps JSON.
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
        text = text.strip()

    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        try:
            parsed = json.loads(text[start : end + 1])
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            return None
    return None


def _normalize_passage_id(token: str) -> str:
    cleaned = str(token).strip().strip("[]").strip()
    if re.fullmatch(r"[pP]\d+", cleaned):
        return f"P{cleaned[1:]}"
    return cleaned


def verify_and_build_response(
    *,
    raw_content: str,
    retrieved: list[tuple[Passage, float]],
    doc_id: str,
    filename: str,
    model: str,
) -> ChatResponse:
    """
    Parse model output and enforce strict citation verification against retrieved passages.
    All quotation text and metadata in returned Citations are read directly from stored passages.
    """
    retrieved_map: dict[str, tuple[Passage, float]] = {
        passage.passage_id: (passage, score) for passage, score in retrieved
    }
    retrieved_ids = [passage.passage_id for passage, _ in retrieved]

    parsed = _extract_json_payload(raw_content)
    if parsed is not None and isinstance(parsed.get("answer"), str):
        raw_answer = parsed["answer"].strip()
        raw_grounded = bool(parsed.get("grounded", False))
        raw_cited = parsed.get("cited_passage_ids", [])
        if not isinstance(raw_cited, list):
            raw_cited = []
    else:
        raw_answer = (raw_content or "").strip()
        inline_found = _CITATION_TOKEN_RE.findall(raw_answer)
        raw_cited = inline_found
        raw_grounded = len(inline_found) > 0

    # Collect candidate citation IDs in order: inline markers first, then cited_passage_ids list.
    candidates: list[str] = []
    for match in _CITATION_TOKEN_RE.finditer(raw_answer):
        norm = _normalize_passage_id(match.group(1))
        if norm not in candidates:
            candidates.append(norm)
    for item in raw_cited:
        norm = _normalize_passage_id(str(item))
        if norm and norm not in candidates:
            candidates.append(norm)

    verified_ids: list[str] = []
    rejected_ids: list[str] = []
    for cid in candidates:
        if cid in retrieved_map:
            verified_ids.append(cid)
        else:
            rejected_ids.append(cid)

    # Map verified passage IDs to clean sequential citation numbers [1], [2], ...
    id_to_num: dict[str, int] = {cid: idx for idx, cid in enumerate(verified_ids, start=1)}

    def _replace_marker(match: re.Match[str]) -> str:
        norm = _normalize_passage_id(match.group(1))
        if norm in id_to_num:
            return f"[{id_to_num[norm]}]"
        # Strip unverified/hallucinated passage ID markers completely.
        return ""

    clean_answer = _CITATION_TOKEN_RE.sub(_replace_marker, raw_answer)
    clean_answer = re.sub(r"[ \t]{2,}", " ", clean_answer).replace(" .", ".").replace(" ,", ",").strip()

    # If model claimed grounded or cited invalid IDs with zero valid citations left, do not present as grounded.
    if not verified_ids:
        if rejected_ids and raw_grounded:
            clean_answer = (
                "I could not verify a supporting passage in the retrieved workshop notes for that question. "
                "Please try rephrasing or checking another section of your handout."
            )
        return ChatResponse(
            answer=clean_answer or "The uploaded notes don't specify that detail.",
            grounded=False,
            citations=[],
            retrieved_passage_ids=retrieved_ids,
            rejected_citation_ids=rejected_ids,
            doc_id=doc_id,
            filename=filename,
            model=model,
        )

    citations: list[Citation] = []
    for cid in verified_ids:
        passage, score = retrieved_map[cid]
        citations.append(
            Citation(
                citation_number=id_to_num[cid],
                passage_id=passage.passage_id,
                filename=passage.filename,
                source_type=passage.source_type,
                page_number=passage.page_number,
                section_number=passage.section_number,
                section_title=passage.section_title,
                paragraph_number=passage.paragraph_number,
                location_label=passage.location_label,
                # Read verbatim from the stored notes!
                supporting_text=passage.text,
                score=round(float(score), 4),
            )
        )

    if citations and not re.search(r"\[\d+\]", clean_answer):
        suffix = " ".join(f"[{c.citation_number}]" for c in citations)
        clean_answer = f"{clean_answer} {suffix}".strip()

    return ChatResponse(
        answer=clean_answer,
        grounded=True,
        citations=citations,
        retrieved_passage_ids=retrieved_ids,
        rejected_citation_ids=rejected_ids,
        doc_id=doc_id,
        filename=filename,
        model=model,
    )


def build_groq_messages(
    *,
    question: str,
    history: list[ChatTurn],
    retrieved: list[tuple[Passage, float]],
    max_history_turns: int = 8,
) -> list[dict[str, str]]:
    system_prompt = (
        "You are a careful assistant for a student asking questions about their uploaded workshop notes.\n"
        "Answer ONLY from the retrieved passages provided below. Each passage has an ID like [P1], [P2].\n\n"
        "Strict rules:\n"
        "1. Use ONLY facts explicitly present in the retrieved passages. Never invent facts or pull from outside knowledge.\n"
        "2. Use the recent conversation history ONLY to resolve follow-up references (such as 'it', 'that file', or 'the second exercise'), "
        "then verify the actual facts strictly against the retrieved passages.\n"
        "3. If the retrieved passages do not specify the answer (for example, no deadline, date, grade, or detail is mentioned), "
        "set \"grounded\": false, \"cited_passage_ids\": [], and state plainly what the uploaded notes do not specify "
        "(e.g., \"The uploaded notes don't specify a deadline.\").\n"
        "4. When the passages DO support the answer, set \"grounded\": true, include inline markers like [P1] inside \"answer\", "
        "and list ONLY the cited passage IDs in \"cited_passage_ids\".\n"
        "5. Respond ONLY with a valid JSON object matching:\n"
        "{\"answer\": string, \"grounded\": boolean, \"cited_passage_ids\": [string, ...]}"
    )

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]

    recent_history = history[-max_history_turns:] if max_history_turns > 0 else []
    for turn in recent_history:
        if turn.content.strip():
            messages.append({"role": turn.role, "content": turn.content.strip()})

    passages_block = _format_passages_for_prompt(retrieved)
    user_prompt = (
        f"Retrieved workshop note passages:\n\n{passages_block}\n\n"
        f"Student question: {question.strip()}\n\n"
        "Return JSON with keys \"answer\", \"grounded\", and \"cited_passage_ids\"."
    )
    messages.append({"role": "user", "content": user_prompt})
    return messages


def call_groq_chat(
    *,
    settings: Settings,
    messages: list[dict[str, str]],
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
) -> tuple[str, str]:
    """Call Groq OpenAI-compatible chat completions endpoint and return (raw_content, used_model)."""
    api_key = get_groq_api_key()
    if not api_key:
        raise GroqServiceError(
            error_type="groq_missing_key",
            message=(
                "GROQ_API_KEY is not set on the backend. Add your key to .env (or backend/.env) "
                "and retry your question."
            ),
            status_code=503,
        )

    selected_model = (model or "").strip() or settings.groq_model
    url = f"{settings.groq_api_base_url}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload: dict[str, Any] = {
        "model": selected_model,
        "messages": messages,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
    }

    owns_client = http_client is None
    client = http_client or httpx.Client(timeout=httpx.Timeout(30.0, connect=10.0))
    try:
        response = _post_with_json_fallback(client, url, headers, payload)
    except httpx.TimeoutException as exc:
        raise GroqServiceError(
            error_type="groq_timeout",
            message="The Groq API timed out while generating an answer. Please try again.",
            status_code=504,
        ) from exc
    except httpx.RequestError as exc:
        raise GroqServiceError(
            error_type="groq_unavailable",
            message="Could not connect to the Groq API. Check your network connection and try again.",
            status_code=503,
        ) from exc
    finally:
        if owns_client:
            client.close()

    if response.status_code in (401, 403):
        raise GroqServiceError(
            error_type="groq_auth_error",
            message="Groq API authentication failed. Verify GROQ_API_KEY on the backend.",
            status_code=502,
        )
    if response.status_code == 429:
        raise GroqServiceError(
            error_type="groq_rate_limit",
            message="Groq API rate limit reached. Wait a moment and retry your question.",
            status_code=503,
        )
    if response.status_code >= 500:
        raise GroqServiceError(
            error_type="groq_unavailable",
            message=f"Groq API is temporarily unavailable (HTTP {response.status_code}). Please try again.",
            status_code=503,
        )
    if response.status_code >= 400:
        detail = _extract_groq_error_message(response)
        raise GroqServiceError(
            error_type="groq_bad_request",
            message=f"Groq API error (HTTP {response.status_code}): {detail}",
            status_code=502,
        )

    try:
        data = response.json()
        content = data["choices"][0]["message"]["content"]
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        raise GroqServiceError(
            error_type="groq_invalid_response",
            message="Groq API returned an unexpected response format. Please retry.",
            status_code=502,
        ) from exc

    if not isinstance(content, str) or not content.strip():
        raise GroqServiceError(
            error_type="groq_invalid_response",
            message="Groq API returned an empty response. Please retry.",
            status_code=502,
        )

    return content, selected_model


def _post_with_json_fallback(
    client: httpx.Client,
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any],
) -> httpx.Response:
    resp = client.post(url, headers=headers, json=payload)
    if resp.status_code == 400 and "response_format" in resp.text.lower():
        fallback_payload = {k: v for k, v in payload.items() if k != "response_format"}
        return client.post(url, headers=headers, json=fallback_payload)
    return resp


def _extract_groq_error_message(response: httpx.Response) -> str:
    try:
        body = response.json()
        if isinstance(body, dict) and isinstance(body.get("error"), dict):
            return str(body["error"].get("message") or response.text[:200])
    except ValueError:
        pass
    return response.text[:200] or "Unknown upstream error"
