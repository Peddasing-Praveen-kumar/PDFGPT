from __future__ import annotations

import json
import re
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Optional

import httpx

from .config import Settings
from .llm import GroqServiceError, _LANGUAGE_NAMES, _extract_json_payload, call_groq_chat
from .models import (
    Citation,
    FlashcardItem,
    GenerationJobStatus,
    MindMapEdge,
    MindMapNode,
    MindMapResponse,
    Passage,
    QuizPublicQuestion,
    QuizQuestion,
    QuizQuestionResult,
    QuizSubmitResponse,
    RecoverySessionResponse,
    RecoveryStep,
    StudyNotesResponse,
    TutorResponse,
)
from .provider import current_provider_runtime
from .studio import score_quiz_submission as _base_score_quiz_submission

MAX_FLASHCARD_BATCH = 10
MAX_QUIZ_BATCH = 8
MAX_CONSECUTIVE_EMPTY_BATCHES = 2


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_stem(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", str(text or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _unwrap_passages(retrieved: list[Any]) -> list[tuple[Passage, float]]:
    out: list[tuple[Passage, float]] = []
    for item in retrieved or []:
        if isinstance(item, tuple) and len(item) >= 2:
            out.append((item[0], float(item[1])))
        elif isinstance(item, tuple) and len(item) == 1:
            out.append((item[0], 1.0))
        else:
            out.append((item, 1.0))
    return out


def _build_citation(p: Passage, citation_number: int, score: float = 1.0) -> Citation:
    return Citation(
        citation_number=citation_number,
        passage_id=p.passage_id,
        doc_id=p.doc_id,
        filename=p.filename,
        source_type=p.source_type,
        page_number=p.page_number,
        section_number=p.section_number,
        section_title=p.section_title,
        paragraph_number=p.paragraph_number,
        location_label=p.location_label,
        supporting_text=p.text,
        score=score,
        evidence_verified=True,
    )


def _format_evidence_block(retrieved: list[Any], focus_sections: list[str] | None = None) -> str:
    pairs = _unwrap_passages(retrieved)
    prioritized = [p for p, _score in pairs]
    if focus_sections:
        focus_lower = [s.strip().lower() for s in focus_sections if s and s.strip()]
        if focus_lower:
            matched = [
                p
                for p in prioritized
                if any(
                    f in (p.section_title or "").lower()
                    or f in p.location_label.lower()
                    or f in p.text.lower()
                    for f in focus_lower
                )
            ]
            if matched:
                seen = {p.passage_id for p in matched}
                prioritized = matched + [p for p in prioritized if p.passage_id not in seen]

    blocks = []
    for p in prioritized[:18]:
        sec = f" · {p.section_title}" if p.section_title else ""
        blocks.append(f"[{p.passage_id}] ({p.filename} · {p.location_label}{sec})\n{p.text}")
    return "\n\n".join(blocks)


def _verify_citations(
    cited_ids: list[str],
    retrieved: list[Any],
    *,
    include_citations: bool = True,
) -> tuple[list[str], list[Citation]]:
    if not include_citations:
        return [], []
    pairs = _unwrap_passages(retrieved)
    by_id = {p.passage_id: (p, score) for p, score in pairs}
    valid_ids: list[str] = []
    citations: list[Citation] = []
    seen: set[str] = set()
    for raw_id in cited_ids or []:
        pid = str(raw_id or "").strip().strip("[]")
        if pid in by_id and pid not in seen:
            seen.add(pid)
            p, score = by_id[pid]
            valid_ids.append(pid)
            citations.append(_build_citation(p, len(citations) + 1, score))
    if not citations and pairs:
        top, top_score = pairs[0]
        valid_ids = [top.passage_id]
        citations = [_build_citation(top, 1, top_score)]
    return valid_ids, citations


def generate_flashcards_batched(
    *,
    settings: Settings,
    doc_id: str,
    topic: str,
    count: int,
    language: str,
    retrieved: list[Passage],
    card_style: str = "concept",
    difficulty: str = "mixed",
    include_hints: bool = False,
    include_examples: bool = False,
    include_explanations: bool = True,
    include_citations: bool = True,
    focus_sections: list[str] | None = None,
    existing_fronts: list[str] | None = None,
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    cancel_event: Optional[threading.Event] = None,
    on_progress: Optional[Callable[[list[FlashcardItem], int, int], None]] = None,
    fresh_service: Any = None,
) -> tuple[list[FlashcardItem], dict[str, Any]]:
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    evidence_block = _format_evidence_block(retrieved, focus_sections)
    now = _utc_now()

    seen_stems: set[str] = {_normalize_stem(f) for f in (existing_fronts or []) if _normalize_stem(f)}
    history_entries = fresh_service._prepare_history_entries(existing_fronts or []) if fresh_service else []
    history_vecs = (
        fresh_service._encode_cached([e["text"] for e in history_entries])
        if fresh_service and history_entries
        else None
    )
    cards: list[FlashcardItem] = []
    batches_total = max(1, (count + MAX_FLASHCARD_BATCH - 1) // MAX_FLASHCARD_BATCH)
    batches_completed = 0
    empty_batches = 0
    status = "completed"
    warning_message: Optional[str] = None

    while len(cards) < count:
        if cancel_event is not None and cancel_event.is_set():
            status = "cancelled"
            warning_message = f"Cancelled after generating {len(cards)} of {count} requested flashcards."
            break

        batch_need = min(MAX_FLASHCARD_BATCH, count - len(cards))
        avoid_list = (list(existing_fronts or []) + [c.front for c in cards])[-40:]
        avoid_block = (
            "\nAvoid duplicating or rephrasing these already generated card prompts:\n- "
            + "\n- ".join(avoid_list)
            if avoid_list
            else ""
        )

        prompt = (
            f"Generate EXACTLY {batch_need} unique active-recall flashcards on topic '{topic}' in {lang_label}.\n"
            f"Style: {card_style}. Difficulty: {difficulty}.\n"
            f"Include hints: {include_hints}. Include practical examples: {include_examples}. "
            f"Include concise explanations: {include_explanations}.\n"
            "STRICT GROUNDING RULE: Base every flashcard ONLY on facts present in the verified workshop passages below. "
            "Never invent concepts outside the passages. If fewer distinct concepts exist, return fewer cards cleanly.\n"
            "Return strict JSON: {\"cards\": [{\"front\": \"...\", \"back\": \"...\", "
            "\"difficulty\": \"easy|medium|hard\", \"hint\": \"...\", \"example\": \"...\", "
            "\"explanation\": \"...\", \"card_style\": \"" + card_style + "\", "
            "\"cited_passage_ids\": [\"P1\"]}]}\n"
            f"{avoid_block}\n\n"
            f"VERIFIED WORKSHOP PASSAGES:\n{evidence_block}"
        )

        try:
            raw, _used = call_groq_chat(
                settings=settings,
                messages=[
                    {"role": "system", "content": "Return strict valid JSON only matching the requested flashcard schema."},
                    {"role": "user", "content": prompt},
                ],
                model=model,
                http_client=http_client,
                temperature=0.25 if empty_batches == 0 else min(0.6, 0.25 + empty_batches * 0.16),
                operation="flashcards_batched",
                runtime=current_provider_runtime.get(),
            )
        except GroqServiceError as exc:
            if cards:
                status = "partial"
                warning_message = (
                    f"Returned {len(cards)} of {count} flashcards before service interruption ({exc.error_type})."
                )
                break
            raise

        parsed = _extract_json_payload(raw) or {}
        raw_cards = parsed.get("cards") if isinstance(parsed, dict) else None
        if not isinstance(raw_cards, list):
            raw_cards = []

        added_this_batch = 0
        for item in raw_cards:
            if not isinstance(item, dict) or len(cards) >= count:
                continue
            front = str(item.get("front") or "").strip()
            back = str(item.get("back") or "").strip()
            stem = _normalize_stem(front)
            if not front or not back or not stem or stem in seen_stems:
                continue
            if fresh_service is not None:
                dup = fresh_service.check_duplicate(
                    front,
                    history_entries,
                    module="flashcards",
                    candidate_type=str(item.get("card_style") or card_style),
                    history_vectors=history_vecs,
                )
                if dup.is_duplicate:
                    continue
                new_e = fresh_service._prepare_history_entries([front], [str(item.get("card_style") or card_style)])[0]
                history_entries.append(new_e)
                nv = fresh_service._encode_cached([front])
                if nv is not None:
                    import numpy as np
                    history_vecs = nv if history_vecs is None else np.vstack([history_vecs, nv])
            seen_stems.add(stem)

            raw_cites = item.get("cited_passage_ids")
            cite_ids = [str(c) for c in raw_cites] if isinstance(raw_cites, list) else []
            _, citations = _verify_citations(cite_ids, retrieved, include_citations=include_citations)

            card_diff = str(item.get("difficulty") or (difficulty if difficulty != "mixed" else "medium")).lower()
            if card_diff not in ("easy", "medium", "hard"):
                card_diff = "medium"

            hint_val = str(item.get("hint") or "").strip() if include_hints else None
            example_val = str(item.get("example") or "").strip() if include_examples else None
            expl_val = str(item.get("explanation") or "").strip() if include_explanations else None

            cards.append(
                FlashcardItem(
                    card_id=f"fc_{uuid.uuid4().hex[:10]}",
                    doc_id=doc_id,
                    topic=topic,
                    difficulty=card_diff,
                    front=front,
                    back=back,
                    hint=hint_val or None,
                    example=example_val or None,
                    explanation=expl_val or None,
                    card_style=str(item.get("card_style") or card_style),
                    citations=citations,
                    interval_days=1,
                    ease_factor=2.5,
                    repetitions=0,
                    next_review_at=now,
                )
            )
            added_this_batch += 1

        batches_completed += 1
        if on_progress is not None:
            on_progress(list(cards), batches_completed, batches_total)

        if added_this_batch == 0:
            empty_batches += 1
            if empty_batches >= MAX_CONSECUTIVE_EMPTY_BATCHES:
                status = "partial"
                warning_message = (
                    f"Generated {len(cards)} distinct grounded cards from available note evidence out of {count} requested."
                )
                break
        else:
            empty_batches = 0

        if batches_completed >= batches_total + 2 and len(cards) < count:
            status = "partial"
            warning_message = f"Generated {len(cards)} unique flashcards out of {count} requested."
            break

    meta = {
        "requested_count": count,
        "generated_count": len(cards),
        "status": status,
        "batches_completed": batches_completed,
        "batches_total": max(batches_total, batches_completed),
        "warning_message": warning_message,
    }
    return cards, meta


_EXPANDED_MIXED_TYPES = ["mcq", "multi_select", "true_false", "fill_blank", "short_answer", "scenario", "code"]


def _expand_question_types(requested_types: list[str]) -> list[str]:
    if not requested_types or "mixed" in requested_types:
        return list(_EXPANDED_MIXED_TYPES)
    valid = [t for t in requested_types if t in _EXPANDED_MIXED_TYPES]
    return valid or ["mcq", "true_false", "short_answer"]


def _resolve_option_choice(ans: str, options: list[str]) -> str:
    """Resolve exact option text from text variants or letter/index labels (A/B/1/Option C)."""
    raw = str(ans or "").strip()
    if not raw or not options:
        return raw
    if raw in options:
        return raw
    low = raw.lower()
    exact_ci = next((opt for opt in options if opt.lower() == low), None)
    if exact_ci is not None:
        return exact_ci
    letter_match = re.match(r"^(?:option\s+)?([a-e]|[1-5])(?:[.):\s]+(.*))?$", low)
    if letter_match:
        tok = letter_match.group(1)
        idx_map = {"a": 0, "b": 1, "c": 2, "d": 3, "e": 4, "1": 0, "2": 1, "3": 2, "4": 3, "5": 4}
        idx = idx_map.get(tok)
        if idx is not None and idx < len(options):
            return options[idx]
    return raw


def generate_quiz_batched(
    *,
    settings: Settings,
    topic: str,
    doc_ids: list[str],
    question_count: int,
    difficulty: str,
    question_types: list[str],
    language: str,
    retrieved: list[Passage],
    include_explanations: bool = True,
    include_citations: bool = True,
    focus_sections: list[str] | None = None,
    existing_prompts: list[str] | None = None,
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    cancel_event: Optional[threading.Event] = None,
    on_progress: Optional[Callable[[list[QuizQuestion], int, int], None]] = None,
    fresh_service: Any = None,
) -> tuple[str, list[QuizQuestion], list[QuizPublicQuestion], dict[str, Any]]:
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    evidence_block = _format_evidence_block(retrieved, focus_sections)
    concrete_types = _expand_question_types(question_types)
    quiz_id = f"quiz_{uuid.uuid4().hex[:10]}"

    seen_stems: set[str] = {_normalize_stem(p) for p in (existing_prompts or []) if _normalize_stem(p)}
    history_entries = fresh_service._prepare_history_entries(existing_prompts or []) if fresh_service else []
    history_vecs = (
        fresh_service._encode_cached([e["text"] for e in history_entries])
        if fresh_service and history_entries
        else None
    )
    full_questions: list[QuizQuestion] = []
    public_questions: list[QuizPublicQuestion] = []
    batches_total = max(1, (question_count + MAX_QUIZ_BATCH - 1) // MAX_QUIZ_BATCH)
    batches_completed = 0
    empty_batches = 0
    status = "completed"
    warning_message: Optional[str] = None

    while len(full_questions) < question_count:
        if cancel_event is not None and cancel_event.is_set():
            status = "cancelled"
            warning_message = (
                f"Cancelled after generating {len(full_questions)} of {question_count} requested questions."
            )
            break

        batch_need = min(MAX_QUIZ_BATCH, question_count - len(full_questions))
        avoid_list = (list(existing_prompts or []) + [q.prompt for q in full_questions])[-35:]
        avoid_block = (
            "\nDo NOT repeat or paraphrase these already generated questions:\n- "
            + "\n- ".join(avoid_list)
            if avoid_list
            else ""
        )

        prompt = (
            f"Generate EXACTLY {batch_need} grounded assessment questions on topic '{topic}' in {lang_label}.\n"
            f"Target difficulty: {difficulty}. Allowed question_type values: {', '.join(concrete_types)}.\n"
            "Format rules:\n"
            "- mcq: 4 distinct options in 'options', 1 exact match in 'correct_answer'.\n"
            "- multi_select: 4-5 options in 'options', 'correct_answers' list with 2+ exact correct option strings, 'correct_answer' joined with ' | '.\n"
            "- true_false: options ['True', 'False'], 'correct_answer' is 'True' or 'False'.\n"
            "- fill_blank: prompt contains '____', empty options [], concise exact phrase in 'correct_answer'.\n"
            "- short_answer / scenario / code: empty options [], concise model answer in 'correct_answer'.\n"
            "Include passage IDs ONLY from the passages provided below.\n"
            "Return strict JSON: {\"questions\": [{\"question_type\": \"...\", \"topic\": \"...\", "
            "\"difficulty\": \"easy|medium|hard\", \"prompt\": \"...\", \"options\": [...], "
            "\"correct_answer\": \"...\", \"correct_answers\": [...], \"explanation\": \"...\", "
            "\"cited_passage_ids\": [\"P1\"]}]}\n"
            f"{avoid_block}\n\n"
            f"VERIFIED WORKSHOP PASSAGES:\n{evidence_block}"
        )

        try:
            raw, _used = call_groq_chat(
                settings=settings,
                messages=[
                    {"role": "system", "content": "Return strict valid JSON only matching the quiz schema."},
                    {"role": "user", "content": prompt},
                ],
                model=model,
                http_client=http_client,
                temperature=0.25 if empty_batches == 0 else min(0.6, 0.25 + empty_batches * 0.16),
                operation="quiz_batched",
                runtime=current_provider_runtime.get(),
            )
        except GroqServiceError as exc:
            if full_questions:
                status = "partial"
                warning_message = (
                    f"Returned {len(full_questions)} of {question_count} questions before service error ({exc.error_type})."
                )
                break
            raise

        parsed = _extract_json_payload(raw) or {}
        raw_qs = parsed.get("questions") if isinstance(parsed, dict) else None
        if not isinstance(raw_qs, list):
            raw_qs = []

        added_this_batch = 0
        for item in raw_qs:
            if not isinstance(item, dict) or len(full_questions) >= question_count:
                continue
            q_prompt = str(item.get("prompt") or "").strip()
            stem = _normalize_stem(q_prompt)
            if not q_prompt or not stem or stem in seen_stems:
                continue
            q_type = str(item.get("question_type") or concrete_types[0]).strip().lower()
            if q_type not in _EXPANDED_MIXED_TYPES:
                q_type = concrete_types[0]
            if fresh_service is not None:
                dup = fresh_service.check_duplicate(
                    q_prompt,
                    history_entries,
                    module="quiz",
                    candidate_type=q_type,
                    history_vectors=history_vecs,
                )
                if dup.is_duplicate:
                    continue
                new_e = fresh_service._prepare_history_entries([q_prompt], [q_type])[0]
                history_entries.append(new_e)
                nv = fresh_service._encode_cached([q_prompt])
                if nv is not None:
                    import numpy as np
                    history_vecs = nv if history_vecs is None else np.vstack([history_vecs, nv])
            seen_stems.add(stem)

            options = list(dict.fromkeys(str(o).strip() for o in (item.get("options") or []) if str(o).strip()))
            correct_answers_list = [
                str(a).strip() for a in (item.get("correct_answers") or []) if str(a).strip()
            ]
            correct_ans = str(item.get("correct_answer") or "").strip()

            if q_type == "true_false":
                options = ["True", "False"]
                low_tf = correct_ans.lower()
                if low_tf in ("true", "t", "yes", "a", "1"):
                    correct_ans = "True"
                elif low_tf in ("false", "f", "no", "b", "2"):
                    correct_ans = "False"
                else:
                    correct_ans = ""
            elif q_type == "mcq":
                if len(options) < 2:
                    q_type = "short_answer"
                    options = []
                else:
                    correct_ans = _resolve_option_choice(correct_ans, options)
            elif q_type == "multi_select":
                if len(options) < 2:
                    q_type = "short_answer"
                    options = []
                else:
                    if not correct_answers_list and correct_ans:
                        correct_answers_list = [s.strip() for s in re.split(r"\s*[|;]\s*", correct_ans) if s.strip()]
                    resolved_multi = list(
                        dict.fromkeys(_resolve_option_choice(a, options) for a in correct_answers_list if a)
                    )
                    correct_answers_list = resolved_multi
                    if resolved_multi:
                        correct_ans = " | ".join(resolved_multi)

            if not correct_ans and correct_answers_list:
                correct_ans = " | ".join(correct_answers_list)
            if not correct_ans:
                continue

            explanation = str(item.get("explanation") or "").strip() if include_explanations else ""
            raw_cites = item.get("cited_passage_ids")
            cite_ids = [str(c) for c in raw_cites] if isinstance(raw_cites, list) else []
            valid_ids, citations = _verify_citations(cite_ids, retrieved, include_citations=include_citations)

            q_id = f"q_{uuid.uuid4().hex[:8]}"
            q_diff = str(item.get("difficulty") or difficulty).lower()
            q_topic = str(item.get("topic") or topic).strip() or topic

            full_q = QuizQuestion(
                question_id=q_id,
                question_type=q_type,  # type: ignore[arg-type]
                topic=q_topic,
                difficulty=q_diff,
                prompt=q_prompt,
                options=options,
                correct_answer=correct_ans,
                correct_answers=correct_answers_list,
                explanation=explanation or f"Grounded in verified source ({', '.join(valid_ids) or 'notes'}).",
                cited_passage_ids=valid_ids,
                citations=citations,
            )
            pub_q = QuizPublicQuestion(
                question_id=q_id,
                question_type=q_type,  # type: ignore[arg-type]
                topic=q_topic,
                difficulty=q_diff,
                prompt=q_prompt,
                options=options,
                max_select=len(correct_answers_list) if q_type == "multi_select" else None,
            )
            full_questions.append(full_q)
            public_questions.append(pub_q)
            added_this_batch += 1

        batches_completed += 1
        if on_progress is not None:
            on_progress(list(full_questions), batches_completed, batches_total)

        if added_this_batch == 0:
            empty_batches += 1
            if empty_batches >= MAX_CONSECUTIVE_EMPTY_BATCHES:
                status = "partial"
                warning_message = (
                    f"Generated {len(full_questions)} distinct grounded questions from available notes out of {question_count} requested."
                )
                break
        else:
            empty_batches = 0

        if batches_completed >= batches_total + 2 and len(full_questions) < question_count:
            status = "partial"
            warning_message = (
                f"Generated {len(full_questions)} distinct questions out of {question_count} requested."
            )
            break

    meta = {
        "requested_count": question_count,
        "generated_count": len(full_questions),
        "status": status,
        "batches_completed": batches_completed,
        "batches_total": max(batches_total, batches_completed),
        "warning_message": warning_message,
        "doc_ids": doc_ids,
    }
    return quiz_id, full_questions, public_questions, meta


def _norm_token(text: str) -> str:
    cleaned = re.sub(r"^(the|a|an)\s+", "", str(text or "").strip().lower())
    cleaned = re.sub(r"[^a-z0-9.%+-]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def _parse_multi_answer(val: str | list[str]) -> set[str]:
    if isinstance(val, list):
        return {_norm_token(x) for x in val if _norm_token(x)}
    raw = str(val or "").strip()
    if raw.startswith("[") and raw.endswith("]"):
        try:
            loaded = json.loads(raw)
            if isinstance(loaded, list):
                return {_norm_token(x) for x in loaded if _norm_token(x)}
        except json.JSONDecodeError:
            pass
    parts = re.split(r"\s*(?:\||;|,)\s*", raw)
    return {_norm_token(p) for p in parts if _norm_token(p)}


def score_extended_quiz_submission(
    *,
    settings: Settings,
    quiz: dict[str, Any],
    answers: dict[str, str | list[str]],
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
) -> QuizSubmitResponse:
    """
    Deterministic grading for mcq, multi_select, true_false, fill_blank;
    delegates legacy/open formats cleanly while preserving explicit grading transparency.
    """
    quiz_id = str(quiz.get("quiz_id") or "")
    topic = str(quiz.get("topic") or "Quiz")
    stored_questions = list(quiz.get("questions") or [])
    standard_types = {"mcq", "true_false", "short_answer", "scenario"}
    has_extended = any(q.get("question_type") in {"multi_select", "fill_blank", "code"} for q in stored_questions)
    if not has_extended:
        str_answers = {
            k: (" | ".join(v) if isinstance(v, list) else str(v))
            for k, v in answers.items()
        }
        return _base_score_quiz_submission(
            settings=settings,
            quiz=quiz,
            answers=str_answers,
            model=model,
            http_client=http_client,
        )

    results: list[QuizQuestionResult] = []
    score_sum = 0.0
    correct_count = 0

    for q in stored_questions:
        qid = q["question_id"]
        qtype = q.get("question_type", "mcq")
        raw_student = answers.get(qid, "")
        student_display = " | ".join(raw_student) if isinstance(raw_student, list) else str(raw_student)
        citations = [Citation(**c) for c in (q.get("citations") or [])]

        if qtype == "multi_select":
            expected_list = q.get("correct_answers") or []
            expected_set = (
                {_norm_token(x) for x in expected_list if _norm_token(x)}
                if expected_list
                else _parse_multi_answer(q.get("correct_answer", ""))
            )
            given_set = _parse_multi_answer(raw_student)
            exact = bool(expected_set) and given_set == expected_set
            overlap = len(given_set & expected_set) / len(expected_set) if expected_set and not (given_set - expected_set) else (1.0 if exact else 0.0)
            frac = 1.0 if exact else round(overlap, 2)
            if exact:
                correct_count += 1
            score_sum += frac
            results.append(
                QuizQuestionResult(
                    question_id=qid,
                    question_type=qtype,
                    prompt=q["prompt"],
                    student_answer=student_display,
                    correct_answer=q.get("correct_answer", ""),
                    is_correct=exact,
                    scoring_method="deterministic",
                    score_fraction=frac,
                    explanation=q.get("explanation", ""),
                    feedback=(
                        "Exact multi-select match verified deterministically."
                        if exact
                        else "Deterministic grading checked the unordered set of selected options."
                    ),
                    citations=citations,
                )
            )
        elif qtype == "fill_blank":
            exact = bool(_norm_token(student_display)) and _norm_token(student_display) == _norm_token(
                q.get("correct_answer", "")
            )
            frac = 1.0 if exact else 0.0
            if exact:
                correct_count += 1
            score_sum += frac
            results.append(
                QuizQuestionResult(
                    question_id=qid,
                    question_type=qtype,
                    prompt=q["prompt"],
                    student_answer=student_display,
                    correct_answer=q.get("correct_answer", ""),
                    is_correct=exact,
                    scoring_method="deterministic",
                    score_fraction=frac,
                    explanation=q.get("explanation", ""),
                    feedback=(
                        "Exact fill-in-the-blank answer matched deterministically."
                        if exact
                        else "Deterministic normalized match did not match the expected term."
                    ),
                    citations=citations,
                )
            )
        elif qtype in standard_types:
            proxy_quiz = dict(quiz, questions=[q])
            sub = _base_score_quiz_submission(
                settings=settings,
                quiz=proxy_quiz,
                answers={qid: student_display},
                model=model,
                http_client=http_client,
            )
            res = sub.results[0]
            if res.is_correct:
                correct_count += 1
            score_sum += res.score_fraction
            results.append(res)
        else:
            proxy_q = dict(q, question_type="short_answer")
            proxy_quiz = dict(quiz, questions=[proxy_q])
            sub = _base_score_quiz_submission(
                settings=settings,
                quiz=proxy_quiz,
                answers={qid: student_display},
                model=model,
                http_client=http_client,
            )
            res = sub.results[0]
            res.question_type = qtype
            res.feedback = f"[AI-assisted / rubric evaluation] {res.feedback}"
            if res.is_correct:
                correct_count += 1
            score_sum += res.score_fraction
            results.append(res)

    total = max(1, len(stored_questions))
    score_pct = round((score_sum / total) * 100.0, 1)
    return QuizSubmitResponse(
        attempt_id=f"att_{uuid.uuid4().hex[:10]}",
        quiz_id=quiz_id,
        topic=topic,
        score_pct=score_pct,
        correct_count=correct_count,
        total_count=len(stored_questions),
        results=results,
        created_at=_utc_now(),
    )


def generate_custom_recovery_plan(
    *,
    settings: Settings,
    topic: str,
    doc_ids: list[str],
    filenames: list[str],
    knowledge_level: str,
    duration_minutes: int,
    language: str,
    objective: str,
    retrieved: list[Passage],
    target_steps: Optional[int] = None,
    depth: str = "balanced",
    practice_count: int = 3,
    difficulty: str = "intermediate",
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    fresh_directive: str = "",
    temperature_override: Optional[float] = None,
) -> RecoverySessionResponse:
    step_goal = target_steps or (3 if duration_minutes <= 10 else 5 if duration_minutes <= 30 else 8)
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    evidence_block = _format_evidence_block(retrieved)
    extra_dir = f"\n{fresh_directive}\n" if fresh_directive else ""
    prompt = (
        f"Build a structured {duration_minutes}-minute workshop catch-up roadmap on '{topic}' in {lang_label}.\n"
        f"Knowledge level: {knowledge_level}. Depth: {depth}. Difficulty: {difficulty}. "
        f"Include ~{step_goal} progressive steps and ~{practice_count} total applied practice tasks/checkpoints.\n"
        f"Objective: {objective}{extra_dir}\n"
        "Return strict JSON: {\"prerequisites\": [...], \"essential_topics\": [...], "
        "\"steps\": [{\"step_id\": \"s1\", \"category\": \"Concept|Worked Example|Hands-on Exercise|Checkpoint\", "
        "\"title\": \"...\", \"explanation\": \"...\", \"practical_example\": \"...\", "
        "\"exercise\": \"...\", \"checkpoint_question\": \"...\", \"cited_passage_ids\": [\"P1\"]}], "
        "\"final_assessment_prompt\": \"...\", \"revision_topics\": [...]}\n\n"
        f"VERIFIED WORKSHOP PASSAGES:\n{evidence_block}"
    )
    raw, _used = call_groq_chat(
        settings=settings,
        messages=[
            {"role": "system", "content": "Return strict valid JSON only matching the recovery roadmap schema."},
            {"role": "user", "content": prompt},
        ],
        model=model,
        http_client=http_client,
        temperature=temperature_override if temperature_override is not None else 0.2,
        operation="recovery_custom",
        runtime=current_provider_runtime.get(),
    )
    parsed = _extract_json_payload(raw) or {}
    steps: list[RecoveryStep] = []
    for idx, st in enumerate(parsed.get("steps") or [], start=1):
        if not isinstance(st, dict):
            continue
        c_ids, cits = _verify_citations([str(x) for x in (st.get("cited_passage_ids") or [])], retrieved)
        steps.append(
            RecoveryStep(
                step_id=str(st.get("step_id") or f"step_{idx}"),
                category=str(st.get("category") or "Concept"),
                title=str(st.get("title") or f"Step {idx}"),
                explanation=str(st.get("explanation") or ""),
                practical_example=st.get("practical_example"),
                exercise=st.get("exercise"),
                checkpoint_question=st.get("checkpoint_question"),
                cited_passage_ids=c_ids,
                citations=cits,
            )
        )
    now = _utc_now()
    return RecoverySessionResponse(
        session_id=f"rec_{uuid.uuid4().hex[:10]}",
        topic=topic,
        doc_ids=doc_ids,
        filenames=filenames,
        knowledge_level=knowledge_level,
        duration_minutes=duration_minutes,
        language=language,
        objective=objective,
        prerequisites=[str(x) for x in (parsed.get("prerequisites") or [])],
        essential_topics=[str(x) for x in (parsed.get("essential_topics") or [])],
        steps=steps,
        final_assessment_prompt=str(parsed.get("final_assessment_prompt") or ""),
        revision_topics=[str(x) for x in (parsed.get("revision_topics") or [])],
        completed_steps=[],
        created_at=now,
        updated_at=now,
    )


def generate_custom_mind_map(
    *,
    settings: Settings,
    topic: str,
    doc_ids: list[str],
    retrieved: list[Passage],
    concept_count: int = 10,
    depth: str = "overview",
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    fresh_directive: str = "",
    temperature_override: Optional[float] = None,
) -> MindMapResponse:
    evidence_block = _format_evidence_block(retrieved)
    extra_dir = f"\n{fresh_directive}\n" if fresh_directive else ""
    prompt = (
        f"Build a grounded concept map on '{topic}' with approximately {concept_count} nodes ({depth} depth).\n"
        "Every node MUST map to documented workshop passage IDs or explicitly mark inferred links cleanly.\n"
        f"{extra_dir}"
        "Return strict JSON: {\"nodes\": [{\"id\": \"n1\", \"label\": \"...\", \"summary\": \"...\", "
        "\"level\": \"core|concept|detail\", \"cited_passage_ids\": [\"P1\"]}], "
        "\"edges\": [{\"id\": \"e1\", \"source\": \"n1\", \"target\": \"n2\", \"label\": \"...\", "
        "\"supplementary\": false, \"evidence_kind\": \"documented|inferred\"}]}\n\n"
        f"VERIFIED WORKSHOP PASSAGES:\n{evidence_block}"
    )
    raw, _used = call_groq_chat(
        settings=settings,
        messages=[
            {"role": "system", "content": "Return strict valid JSON only matching the concept map schema."},
            {"role": "user", "content": prompt},
        ],
        model=model,
        http_client=http_client,
        temperature=temperature_override if temperature_override is not None else 0.2,
        operation="mindmap_custom",
        runtime=current_provider_runtime.get(),
    )
    parsed = _extract_json_payload(raw) or {}
    nodes: list[MindMapNode] = []
    valid_node_ids: set[str] = set()
    for idx, n in enumerate((parsed.get("nodes") or [])[:concept_count], start=1):
        if not isinstance(n, dict):
            continue
        nid = str(n.get("id") or f"node_{idx}")
        c_ids, cits = _verify_citations([str(x) for x in (n.get("cited_passage_ids") or [])], retrieved)
        lvl = str(n.get("level") or ("core" if idx == 1 else "concept"))
        if lvl not in ("core", "concept", "detail"):
            lvl = "concept"
        nodes.append(
            MindMapNode(
                id=nid,
                label=str(n.get("label") or f"Concept {idx}"),
                summary=str(n.get("summary") or ""),
                level=lvl,  # type: ignore[arg-type]
                cited_passage_ids=c_ids,
                citations=cits,
            )
        )
        valid_node_ids.add(nid)

    edges: list[MindMapEdge] = []
    for idx, e in enumerate(parsed.get("edges") or [], start=1):
        if not isinstance(e, dict):
            continue
        src = str(e.get("source") or "")
        tgt = str(e.get("target") or "")
        if src in valid_node_ids and tgt in valid_node_ids and src != tgt:
            ek = "inferred" if str(e.get("evidence_kind") or "") == "inferred" else "documented"
            edges.append(
                MindMapEdge(
                    id=str(e.get("id") or f"edge_{idx}"),
                    source=src,
                    target=tgt,
                    label=str(e.get("label") or "relates to"),
                    supplementary=bool(e.get("supplementary", False)),
                    evidence_kind=ek,  # type: ignore[arg-type]
                )
            )
    return MindMapResponse(topic=topic, doc_ids=doc_ids, nodes=nodes, edges=edges)


def generate_custom_study_notes(
    *,
    settings: Settings,
    topic: str,
    doc_ids: list[str],
    filenames: list[str],
    language: str,
    retrieved: list[Passage],
    detail_level: str = "standard",
    format_style: str = "structured",
    include_examples: bool = True,
    include_glossary: bool = True,
    focus_sections: list[str] | None = None,
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    fresh_directive: str = "",
    temperature_override: Optional[float] = None,
) -> StudyNotesResponse:
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    evidence_block = _format_evidence_block(retrieved, focus_sections)
    extra_dir = f"\n{fresh_directive}\n" if fresh_directive else ""
    prompt = (
        f"Create {detail_level} {format_style} study notes on '{topic}' in {lang_label}.\n"
        f"Include examples: {include_examples}. Include definitions/glossary: {include_glossary}.\n"
        f"{extra_dir}"
        "Return strict JSON: {\"one_page_summary\": \"...\", "
        "\"topic_explanations\": [{\"title\": \"...\", \"summary\": \"...\"}], "
        "\"definitions\": [{\"term\": \"...\", \"definition\": \"...\"}], "
        "\"formulas\": [\"...\"], "
        "\"comparisons\": [{\"item_a\": \"...\", \"item_b\": \"...\", \"difference\": \"...\"}], "
        "\"faqs\": [{\"question\": \"...\", \"answer\": \"...\"}], "
        "\"cited_passage_ids\": [\"P1\"]}\n\n"
        f"VERIFIED WORKSHOP PASSAGES:\n{evidence_block}"
    )
    raw, _used = call_groq_chat(
        settings=settings,
        messages=[
            {"role": "system", "content": "Return strict valid JSON only matching the study guide schema."},
            {"role": "user", "content": prompt},
        ],
        model=model,
        http_client=http_client,
        temperature=temperature_override if temperature_override is not None else 0.2,
        operation="study_notes_custom",
        runtime=current_provider_runtime.get(),
    )
    parsed = _extract_json_payload(raw) or {}
    _, cits = _verify_citations([str(x) for x in (parsed.get("cited_passage_ids") or [])], retrieved)
    return StudyNotesResponse(
        topic=topic,
        doc_ids=doc_ids,
        filenames=filenames,
        one_page_summary=str(parsed.get("one_page_summary") or ""),
        topic_explanations=list(parsed.get("topic_explanations") or []),
        definitions=list(parsed.get("definitions") or []) if include_glossary else [],
        formulas=[str(x) for x in (parsed.get("formulas") or [])],
        comparisons=list(parsed.get("comparisons") or []),
        faqs=list(parsed.get("faqs") or []),
        citations=cits,
    )


def generate_custom_tutor_response(
    *,
    settings: Settings,
    question: str,
    mode: str,
    language: str,
    retrieved: list[Passage],
    history: list[Any],
    example_count: int = 1,
    practice_count: int = 0,
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    fresh_directive: str = "",
    temperature_override: Optional[float] = None,
) -> TutorResponse:
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    evidence_block = _format_evidence_block(retrieved)
    hist_lines = [f"{getattr(h, 'role', 'user')}: {getattr(h, 'content', '')}" for h in (history or [])[-6:]]
    extra_dir = f"{fresh_directive}\n\n" if fresh_directive else ""
    prompt = (
        f"Respond in {lang_label} using teaching style '{mode}'.\n"
        f"Include {example_count} grounded example(s) and {practice_count} quick follow-up practice check(s).\n"
        "Cite passages explicitly by [P#] and separate any external intuition cleanly.\n"
        "Return strict JSON: {\"answer\": \"...\", \"cited_passage_ids\": [\"P1\"], \"supplementary_note\": \"...\"}\n\n"
        + extra_dir
        + ("\n".join(hist_lines) + "\n\n" if hist_lines else "")
        + f"STUDENT QUESTION: {question}\n\nVERIFIED WORKSHOP PASSAGES:\n{evidence_block}"
    )
    raw, used_model = call_groq_chat(
        settings=settings,
        messages=[
            {"role": "system", "content": "You are a grounded Workshop AI tutor. Return strict valid JSON only."},
            {"role": "user", "content": prompt},
        ],
        model=model,
        http_client=http_client,
        temperature=temperature_override if temperature_override is not None else 0.2,
        operation="tutor_custom",
        runtime=current_provider_runtime.get(),
    )
    parsed = _extract_json_payload(raw) or {}
    raw_cites = parsed.get("cited_passage_ids") or []
    _, cits = _verify_citations([str(x) for x in raw_cites], retrieved)
    return TutorResponse(
        answer=str(parsed.get("answer") or raw).strip(),
        mode=mode,
        language=language,
        citations=cits,
        supplementary_note=parsed.get("supplementary_note") or None,
        grounded=bool(cits),
        model=used_model,
    )


class GenerationJobManager:
    """Thread-safe cancellable batch-generation coordinator preserving partial verified outputs with bounded retention."""

    def __init__(self, *, max_retained_jobs: int = 80) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, dict[str, Any]] = {}
        self._cancel_events: dict[str, threading.Event] = {}
        self._max_retained_jobs = max(1, int(max_retained_jobs))

    def _prune_jobs_locked(self) -> None:
        if len(self._jobs) <= self._max_retained_jobs:
            return
        now_mono = time.monotonic()
        terminal = [
            jid
            for jid, entry in self._jobs.items()
            if entry["status"].status in ("completed", "partial", "failed", "cancelled")
            or (now_mono - float(entry.get("created_at_mono", now_mono))) > 3600.0
        ]
        while len(self._jobs) > self._max_retained_jobs and terminal:
            oldest = terminal.pop(0)
            self._jobs.pop(oldest, None)
            self._cancel_events.pop(oldest, None)

    def register_job(self, *, workspace_id: str, target: str, requested_count: int, batch_limit: int) -> tuple[str, threading.Event]:
        job_id = f"job_{uuid.uuid4().hex[:10]}"
        cancel_event = threading.Event()
        total_batches = max(1, (requested_count + batch_limit - 1) // batch_limit)
        with self._lock:
            self._cancel_events[job_id] = cancel_event
            self._jobs[job_id] = {
                "workspace_id": workspace_id,
                "created_at_mono": time.monotonic(),
                "status": GenerationJobStatus(
                    job_id=job_id,
                    target=target,  # type: ignore[arg-type]
                    status="running",
                    requested_count=requested_count,
                    generated_count=0,
                    batches_completed=0,
                    batches_total=total_batches,
                    items=[],
                ),
            }
            self._prune_jobs_locked()
        return job_id, cancel_event

    def update_job(
        self,
        job_id: str,
        *,
        status: Optional[str] = None,
        generated_count: Optional[int] = None,
        batches_completed: Optional[int] = None,
        batches_total: Optional[int] = None,
        warning_message: Optional[str] = None,
        items: Optional[list[dict[str, Any]]] = None,
        quiz_id: Optional[str] = None,
        quiz_meta: Optional[dict[str, Any]] = None,
    ) -> None:
        with self._lock:
            entry = self._jobs.get(job_id)
            if not entry:
                return
            st: GenerationJobStatus = entry["status"]
            if status is not None:
                st.status = status  # type: ignore[assignment]
            if generated_count is not None:
                st.generated_count = generated_count
            if batches_completed is not None:
                st.batches_completed = batches_completed
            if batches_total is not None:
                st.batches_total = batches_total
            if warning_message is not None:
                st.warning_message = warning_message
            if items is not None:
                st.items = items
            if quiz_id is not None:
                st.quiz_id = quiz_id
            if quiz_meta is not None:
                st.quiz_meta = quiz_meta
            self._prune_jobs_locked()

    def get_job(self, workspace_id: str, job_id: str) -> Optional[GenerationJobStatus]:
        with self._lock:
            entry = self._jobs.get(job_id)
            if not entry or entry["workspace_id"] != workspace_id:
                return None
            return entry["status"].model_copy(deep=True)

    def cancel_job(self, workspace_id: str, job_id: str) -> Optional[GenerationJobStatus]:
        with self._lock:
            entry = self._jobs.get(job_id)
            if not entry or entry["workspace_id"] != workspace_id:
                return None
            ev = self._cancel_events.get(job_id)
            if ev is not None:
                ev.set()
            st: GenerationJobStatus = entry["status"]
            if st.status == "running":
                st.status = "cancelled"
                st.warning_message = (
                    f"Cancellation requested; saved {st.generated_count} of {st.requested_count} generated items."
                )
            return st.model_copy(deep=True)
