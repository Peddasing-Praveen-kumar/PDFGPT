from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from .config import Settings
from .llm import (
    _LANGUAGE_NAMES,
    _extract_json_payload,
    _format_passages_for_prompt,
    build_prompt_passage_map,
    call_groq_chat,
)
from .models import (
    Citation,
    ExamCoachResponse,
    Passage,
    PodcastChapter,
    PodcastResponse,
    StructuredLessonResponse,
    LessonStep,
    VisualSpecResponse,
)
from .studio import _verify_citations_from_ids

ALLOWED_VISUAL_TYPES = {
    "os_deadlock",
    "tcp_handshake",
    "db_normalization",
    "data_structures",
    "network_layers",
    "flowchart",
    "sequence",
    "concept_map",
    "timeline",
    "comparison_table",
    "math_graph",
    "none",
}

ANSWER_MODE_DIRECTIVES = {
    "quick": "ANSWER MODE (Quick Answer): Give a crisp, direct takeaway in 2–4 tight bullet points with inline [P#] citations.",
    "detailed": "ANSWER MODE (Detailed Explanation): Provide deep structured sections (Overview, Core Mechanics, Edge Cases, Examples) with verified [P#] citations.",
    "beginner": "ANSWER MODE (Beginner Mode): Use plain everyday explanations, define technical jargon first, and give one relatable intuitive analogy labeled clearly while preserving [P#] citations.",
    "exam": "ANSWER MODE (Exam Preparation): Emphasize likely test traps, crisp definitions, formulas, and common misconceptions cited to [P#].",
    "five_mark": "ANSWER MODE (Five-Mark Answer): Structure strictly like a high-scoring 5-mark exam answer: Definition -> 4 numbered key points -> Neat concise summary example, citing [P#].",
    "ten_mark": "ANSWER MODE (Ten-Mark Answer): Structure comprehensively for a 10-mark university answer: 1) Definition & Motivation, 2) Architecture/Steps, 3) Worked Example or Case, 4) Advantages & Limitations, 5) Conclusion, citing [P#].",
    "visual": "ANSWER MODE (Visual Explanation): Structure around visual flow/steps and describe the entities, transitions, or comparison rows clearly so an accompanying diagram maps directly to each step, citing [P#].",
    "step_by_step": "ANSWER MODE (Step-by-Step Learning): Present strictly numbered sequential steps (Step 1, Step 2, ...) building one concept at a time with checkpoints, citing [P#].",
    "interview": "ANSWER MODE (Interview Preparation): Present a 30-second crisp verbal pitch followed by key follow-up probes and edge cases an interviewer would ask, citing [P#].",
}


def enrich_chat_mode_instructions(messages: list[dict[str, str]], answer_mode: str = "default") -> None:
    """Append mode-specific formatting directives safely to the system prompt."""
    directive = ANSWER_MODE_DIRECTIVES.get(str(answer_mode or "default").lower())
    if directive and messages and messages[0].get("role") == "system":
        messages[0]["content"] += f"\n{directive}"


def detect_visual_type(text: str, preferred: str = "auto") -> str:
    """Select an educational visual category safely from topic/question keywords."""
    pref = str(preferred or "auto").strip().lower()
    if pref != "auto" and pref in ALLOWED_VISUAL_TYPES:
        return pref

    low = str(text or "").lower()
    if any(k in low for k in ("deadlock", "circular wait", "hold and wait", "banker", "mutex")):
        return "os_deadlock"
    if any(k in low for k in ("three-way", "3-way", "handshake", "syn-ack", "syn ack", "tcp connection")):
        return "tcp_handshake"
    if any(k in low for k in ("normaliz", "1nf", "2nf", "3nf", "bcnf", "functional dependenc")):
        return "db_normalization"
    if any(
        k in low
        for k in (
            "binary tree",
            "bst",
            "linked list",
            "stack",
            "queue",
            "hashing",
            "hash table",
            "sorting",
            "bubble sort",
            "binary search",
            "bfs",
            "dfs",
            "array",
        )
    ):
        return "data_structures"
    if any(k in low for k in ("osi model", "tcp/ip", "encapsulation", "routing", "subnet", "cidr", "protocol layer")):
        return "network_layers"
    if any(k in low for k in (" vs ", "compare", "comparison", "difference between", "pros and cons", "tradeoff")):
        return "comparison_table"
    if any(k in low for k in ("timeline", "history", "evolution", "phase", "milestone")):
        return "timeline"
    if any(k in low for k in ("sequence", "request", "response", "client", "server", "api flow", "protocol")):
        return "sequence"
    if any(k in low for k in ("equation", "regression", "slope", "plot", "quadratic", "function graph", "curve")):
        return "math_graph"
    if any(k in low for k in ("hierarchy", "concept map", "architecture", "components", "overview")):
        return "concept_map"
    return "flowchart"


def build_default_diagram_spec(
    visual_type: str,
    topic: str,
    retrieved: list[tuple[Passage, float]],
) -> dict[str, Any]:
    """Build verified structural specification for the allowlisted React visual registry."""
    passages = [p for p, _score in (retrieved or [])]
    first_excerpt = (passages[0].text[:120] + "...") if passages else topic

    if visual_type == "os_deadlock":
        return {
            "preset": "os_deadlock",
            "processes": ["P1", "P2"],
            "resources": ["R1", "R2"],
            "initial_state": {
                "R1_held_by": "P1",
                "R1_wanted_by": "P2",
                "R2_held_by": "P2",
                "R2_wanted_by": "P1",
            },
            "note": "Students can release R1 or R2 interactively to break circular wait.",
        }

    if visual_type == "tcp_handshake":
        return {
            "preset": "tcp_handshake",
            "client": "Student Client",
            "server": "Workshop Server",
            "packets": [
                {"step": 1, "label": "SYN (seq = x)", "direction": "c2s", "client_state": "SYN_SENT", "server_state": "LISTEN"},
                {"step": 2, "label": "SYN-ACK (seq = y, ack = x+1)", "direction": "s2c", "client_state": "SYN_SENT", "server_state": "SYN_RCVD"},
                {"step": 3, "label": "ACK (ack = y+1)", "direction": "c2s", "client_state": "ESTABLISHED", "server_state": "ESTABLISHED"},
            ],
        }

    if visual_type == "db_normalization":
        return {
            "preset": "db_normalization",
            "stages": ["UNF", "1NF", "2NF", "3NF"],
            "topic": topic,
        }

    if visual_type == "data_structures":
        low = topic.lower()
        sub = "bst" if ("tree" in low or "bst" in low) else "stack" if "stack" in low else "queue" if "queue" in low else "hash" if "hash" in low else "sort" if "sort" in low else "array"
        return {
            "preset": "data_structures",
            "structure": sub,
            "values": [14, 27, 42, 63, 81],
        }

    if visual_type == "network_layers":
        return {
            "preset": "network_layers",
            "model_kind": "osi",
            "highlight_layer": 3,
        }

    if visual_type == "comparison_table":
        rows = []
        for idx, p in enumerate(passages[:4], start=1):
            label = p.section_title or f"Passage {idx}"
            rows.append([label[:40], p.location_label, p.text[:95].strip()])
        if not rows:
            rows = [["Core Concept", "Notes", first_excerpt]]
        return {
            "columns": ["Concept / Section", "Source Location", "Key Note Evidence"],
            "rows": rows,
        }

    if visual_type == "sequence":
        return {
            "actors": ["Student Query", "Hybrid RAG Engine", "Verified Notes"],
            "messages": [
                {"from": "Student Query", "to": "Hybrid RAG Engine", "label": topic[:48]},
                {"from": "Hybrid RAG Engine", "to": "Verified Notes", "label": f"Retrieve {len(passages)} passages"},
                {"from": "Verified Notes", "to": "Student Query", "label": first_excerpt[:60]},
            ],
        }

    if visual_type == "timeline":
        events = []
        for idx, p in enumerate(passages[:5], start=1):
            events.append({
                "phase": f"Stage {idx}",
                "title": (p.section_title or p.location_label)[:48],
                "detail": p.text[:110].strip(),
            })
        if not events:
            events = [{"phase": "Stage 1", "title": topic[:48], "detail": first_excerpt}]
        return {"events": events}

    if visual_type == "math_graph":
        points = [{"x": x, "y": round(0.45 * (x * x) - 1.2 * x + 6, 2), "baseline": round(2.2 * x + 3, 2)} for x in range(0, 8)]
        return {
            "x_label": "Input Step (x)",
            "y_label": "Measured Metric f(x)",
            "series_a": topic[:36],
            "series_b": "Linear Baseline",
            "points": points,
        }

    # Flowchart or Concept Map derived safely from retrieved chunks
    nodes = [{"id": "n0", "label": topic[:46], "kind": "root"}]
    edges = []
    for idx, p in enumerate(passages[:5], start=1):
        nid = f"n{idx}"
        lbl = (p.section_title or p.text.split(".")[0])[:48].strip()
        nodes.append({"id": nid, "label": lbl or f"Concept {idx}", "kind": "step"})
        edges.append({"source": "n0" if idx == 1 else f"n{idx - 1}", "target": nid, "label": p.location_label[:24]})
    if len(nodes) == 1:
        nodes.append({"id": "n1", "label": first_excerpt[:46], "kind": "step"})
        edges.append({"source": "n0", "target": "n1", "label": "Grounded step"})
    return {"nodes": nodes, "edges": edges}


def _sanitize_spec(visual_type: str, raw_spec: Any, fallback_spec: dict[str, Any]) -> dict[str, Any]:
    """Strict allowlist sanitization for generated diagram JSON (never passes raw code or HTML)."""
    if not isinstance(raw_spec, dict) or not raw_spec:
        return fallback_spec
    if visual_type in {"os_deadlock", "tcp_handshake", "db_normalization", "data_structures", "network_layers"}:
        merged = dict(fallback_spec)
        if "highlight_layer" in raw_spec and isinstance(raw_spec["highlight_layer"], int):
            merged["highlight_layer"] = max(1, min(7, raw_spec["highlight_layer"]))
        if "structure" in raw_spec and isinstance(raw_spec["structure"], str):
            merged["structure"] = raw_spec["structure"][:24].lower()
        return merged

    if visual_type == "comparison_table":
        cols = raw_spec.get("columns")
        rows = raw_spec.get("rows")
        if isinstance(cols, list) and isinstance(rows, list) and cols and rows:
            clean_cols = [str(c)[:50] for c in cols[:5]]
            clean_rows = [[str(cell)[:140] for cell in r[: len(clean_cols)]] for r in rows[:8] if isinstance(r, list)]
            if clean_rows:
                return {"columns": clean_cols, "rows": clean_rows}
        return fallback_spec

    if visual_type == "sequence":
        actors = raw_spec.get("actors")
        msgs = raw_spec.get("messages")
        if isinstance(actors, list) and isinstance(msgs, list) and actors and msgs:
            return {
                "actors": [str(a)[:36] for a in actors[:5]],
                "messages": [
                    {
                        "from": str(m.get("from", ""))[:36],
                        "to": str(m.get("to", ""))[:36],
                        "label": str(m.get("label", ""))[:80],
                    }
                    for m in msgs[:8]
                    if isinstance(m, dict)
                ]
                or fallback_spec["messages"],
            }
        return fallback_spec

    if visual_type == "timeline":
        events = raw_spec.get("events")
        if isinstance(events, list) and events:
            clean = [
                {
                    "phase": str(ev.get("phase", f"Step {i + 1}"))[:28],
                    "title": str(ev.get("title", ""))[:64],
                    "detail": str(ev.get("detail", ""))[:160],
                }
                for i, ev in enumerate(events[:7])
                if isinstance(ev, dict)
            ]
            if clean:
                return {"events": clean}
        return fallback_spec

    if visual_type == "math_graph":
        pts = raw_spec.get("points")
        if isinstance(pts, list) and len(pts) >= 2:
            clean_pts = []
            for idx, pt in enumerate(pts[:20]):
                if isinstance(pt, dict) and isinstance(pt.get("x"), (int, float)) and isinstance(pt.get("y"), (int, float)):
                    clean_pts.append({
                        "x": pt["x"],
                        "y": pt["y"],
                        "baseline": pt.get("baseline") if isinstance(pt.get("baseline"), (int, float)) else None,
                    })
                elif isinstance(pt, (int, float)):
                    clean_pts.append({"x": idx, "y": pt})
            if len(clean_pts) >= 2:
                return {
                    "x_label": str(raw_spec.get("x_label", "x"))[:32],
                    "y_label": str(raw_spec.get("y_label", "y"))[:32],
                    "series_a": str(raw_spec.get("series_a", "Model"))[:36],
                    "series_b": str(raw_spec.get("series_b", "Reference"))[:36],
                    "points": clean_pts,
                }
        return fallback_spec

    nodes = raw_spec.get("nodes")
    edges = raw_spec.get("edges")
    if isinstance(nodes, list) and nodes:
        clean_nodes = []
        valid_ids = set()
        for idx, n in enumerate(nodes[:10]):
            if isinstance(n, dict) and n.get("label"):
                nid = str(n.get("id") or f"n{idx}")[:20]
                valid_ids.add(nid)
                clean_nodes.append({
                    "id": nid,
                    "label": str(n.get("label"))[:56],
                    "kind": str(n.get("kind", "step"))[:20],
                })
        if clean_nodes:
            clean_edges = []
            if isinstance(edges, list):
                for e in edges[:12]:
                    if isinstance(e, dict) and str(e.get("source")) in valid_ids and str(e.get("target")) in valid_ids:
                        clean_edges.append({
                            "source": str(e["source"]),
                            "target": str(e["target"]),
                            "label": str(e.get("label", ""))[:32],
                        })
            return {"nodes": clean_nodes, "edges": clean_edges or fallback_spec.get("edges", [])}
    return fallback_spec


def generate_visual_explanation(
    *,
    settings: Settings,
    question: str,
    answer_text: str,
    retrieved: list[tuple[Passage, float]],
    preferred_type: str = "auto",
    language: str = "en",
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
) -> VisualSpecResponse:
    """Determine optimal safe visual structure from question + notes using Groq JSON."""
    vtype = detect_visual_type(f"{question} {answer_text[:280]}", preferred=preferred_type)
    fallback_spec = build_default_diagram_spec(vtype, question[:80], retrieved)
    if vtype == "none":
        return VisualSpecResponse(
            visual_type="none",
            title=question[:60],
            summary="Plain textual answer selected.",
            diagram_spec={},
            grounded_from_notes=bool(retrieved),
            model=model or settings.groq_model,
        )

    ref_map, reverse_map = build_prompt_passage_map(retrieved)
    passages_block = _format_passages_for_prompt(retrieved, reverse_map) if retrieved else "No retrieved notes."
    lang_label = _LANGUAGE_NAMES.get(language, "English")

    system_prompt = (
        "You are Workshop AI's Visual Specification Engine.\n"
        f"Convert the workshop question and notes into a structured JSON visual spec in {lang_label}.\n"
        "Return ONLY valid JSON (never executable code or HTML):\n"
        "{\n"
        '  "visual_type": "os_deadlock"|"tcp_handshake"|"db_normalization"|"data_structures"|"network_layers"|"flowchart"|"sequence"|"concept_map"|"timeline"|"comparison_table"|"math_graph",\n'
        '  "title": string,\n'
        '  "summary": string,\n'
        '  "diagram_spec": object\n'
        "}\n"
        "For flowchart/concept_map include {nodes:[{id,label,kind}], edges:[{source,target,label}]}.\n"
        "For comparison_table include {columns:[...], rows:[[...]]}.\n"
        "For sequence include {actors:[...], messages:[{from,to,label}]}.\n"
        "For timeline include {events:[{phase,title,detail}]}.\n"
        "For math_graph include {x_label,y_label,series_a,series_b,points:[{x,y,baseline}]}.\n"
    )
    user_prompt = (
        f"Question: {question}\n"
        f"Answer snippet: {answer_text[:600]}\n"
        f"Preferred visual type hint: {vtype}\n\n"
        f"Retrieved Passages:\n{passages_block}"
    )

    used_model = (model or settings.groq_model).strip()
    try:
        raw, used_model = call_groq_chat(
            settings=settings,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            model=model,
            http_client=http_client,
            operation="omega_visual",
            temperature=0.1,
            json_mode=True,
        )
        parsed = _extract_json_payload(raw)
        if isinstance(parsed, dict):
            chosen_type = str(parsed.get("visual_type") or vtype).lower()
            if chosen_type not in ALLOWED_VISUAL_TYPES or chosen_type == "none":
                chosen_type = vtype
            type_fallback = build_default_diagram_spec(chosen_type, question[:80], retrieved)
            clean_spec = _sanitize_spec(chosen_type, parsed.get("diagram_spec"), type_fallback)
            return VisualSpecResponse(
                visual_type=chosen_type,  # type: ignore[arg-type]
                title=str(parsed.get("title") or question[:72]),
                summary=str(parsed.get("summary") or "Interactive educational diagram grounded in your notes."),
                diagram_spec=clean_spec,
                grounded_from_notes=bool(retrieved),
                model=used_model,
            )
    except Exception:
        pass

    return VisualSpecResponse(
        visual_type=vtype,  # type: ignore[arg-type]
        title=question[:72] or "Concept Visual",
        summary="Deterministic visual model synthesized from retrieved workshop evidence.",
        diagram_spec=fallback_spec,
        grounded_from_notes=bool(retrieved),
        model=used_model,
    )


def _build_default_steps_for_visual(
    visual_type: str,
    topic: str,
    retrieved: list[tuple[Passage, float]],
    ref_map: dict[str, tuple[Passage, float]],
) -> list[LessonStep]:
    top_refs = list(ref_map.keys())[:2]
    top_cits = _verify_citations_from_ids(top_refs, ref_map)

    if visual_type == "os_deadlock":
        raw_steps = [
            ("step_1", "Process Ownership", "Process P1 acquires Resource R1 exclusively, while Process P2 acquires Resource R2.", "P1 holds R1 · P2 holds R2", ["P1", "P2", "R1", "R2"], {"phase": "hold"}),
            ("step_2", "Blocking Resource Requests", "Neither process releases what it holds; instead, P1 requests R2 and P2 requests R1.", "Hold-and-Wait formed between R1 and R2", ["P1", "R2", "P2", "R1"], {"phase": "wait"}),
            ("step_3", "Circular Wait Deadlock", "Because P1 -> R2 -> P2 -> R1 forms a closed cycle, both processes remain blocked forever until one resource is released.", "Circular wait cycle active (try releasing R1 or R2!)", ["P1", "P2", "R1", "R2", "cycle"], {"phase": "deadlock"}),
        ]
    elif visual_type == "tcp_handshake":
        raw_steps = [
            ("step_1", "Step 1: SYN", "The client begins the TCP three-way handshake by sending a SYN packet with its initial sequence number.", "Client -> Server: SYN (seq = x)", ["SYN", "client"], {"active_packet": 1}),
            ("step_2", "Step 2: SYN-ACK", "The server responds with SYN-ACK, acknowledging x+1 and announcing its own sequence number y.", "Server -> Client: SYN-ACK (ack = x+1)", ["SYN-ACK", "server"], {"active_packet": 2}),
            ("step_3", "Step 3: ACK Established", "Finally the client sends ACK (y+1), moving both endpoints cleanly into the ESTABLISHED connection state.", "Client -> Server: ACK -> ESTABLISHED", ["ACK", "client", "server"], {"active_packet": 3}),
        ]
    elif visual_type == "db_normalization":
        raw_steps = [
            ("step_1", "Unnormalized Repeating Groups", "Examine the initial relational table where multi-valued cells store comma-separated entries.", "UNF table shows repeating values", ["UNF"], {"stage": 0}),
            ("step_2", "First Normal Form (1NF)", "Split repeating values into atomic single-valued rows with a composite primary key.", "1NF ensures atomic columns", ["1NF"], {"stage": 1}),
            ("step_3", "Second Normal Form (2NF)", "Remove partial dependencies so non-key attributes depend on the entire primary key.", "2NF separates course/student tables", ["2NF"], {"stage": 2}),
            ("step_4", "Third Normal Form (3NF)", "Eliminate transitive dependencies so every non-key attribute depends solely on its key.", "3NF yields clean normalized relations", ["3NF"], {"stage": 3}),
        ]
    else:
        passages = [p for p, _ in (retrieved or [])]
        raw_steps = []
        for idx, p in enumerate(passages[:4], start=1):
            first_sent = p.text.split(".")[0].strip()
            title = (p.section_title or p.location_label)[:52]
            raw_steps.append((
                f"step_{idx}",
                f"Concept {idx}: {title}",
                f"{first_sent}. Let us connect this directly to {topic}.",
                p.location_label,
                [f"n{idx}"],
                {"focus_node": f"n{idx}", "stage": idx - 1},
            ))
        if not raw_steps:
            raw_steps = [
                ("step_1", f"Introduction to {topic}", f"Let us walk through {topic} step by step with visual intuition.", topic, ["n0"], {"focus_node": "n0", "stage": 0}),
            ]

    return [
        LessonStep(
            step_id=sid,
            title=title,
            narration=narr,
            visual_caption=cap,
            active_elements=els,
            highlight_state=state,
            duration_hint_sec=max(6, min(18, len(narr.split()) // 2 + 4)),
            cited_passage_ids=top_refs,
            citations=top_cits,
        )
        for sid, title, narr, cap, els, state in raw_steps
    ]


def generate_structured_lesson(
    *,
    settings: Settings,
    topic: str,
    visual_hint: str,
    language: str,
    difficulty: str,
    retrieved: list[tuple[Passage, float]],
    filenames: list[str],
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    fresh_directive: str = "",
    temperature_override: Optional[float] = None,
) -> StructuredLessonResponse:
    """Generate a step-synchronized audio-visual interactive lesson anchored to workshop notes."""
    visual_type = detect_visual_type(topic, preferred=visual_hint)
    ref_map, reverse_map = build_prompt_passage_map(retrieved)
    passages_block = _format_passages_for_prompt(retrieved, reverse_map) if retrieved else ""
    fallback_spec = build_default_diagram_spec(visual_type, topic, retrieved)
    fallback_steps = _build_default_steps_for_visual(visual_type, topic, retrieved, ref_map)
    lang_label = _LANGUAGE_NAMES.get(language, "English")

    system_prompt = (
        "You are Workshop AI's Synchronized Audio-Visual Lesson Designer.\n"
        f"Produce a concise, speakable multi-step lesson in {lang_label} grounded strictly in the provided passages.\n"
        "Each step must have a unique step_id ('step_1', 'step_2', ...) and natural spoken `narration` (2-3 crisp sentences max per step).\n"
        "Return ONLY valid JSON matching:\n"
        "{\n"
        '  "title": string,\n'
        '  "introduction": string,\n'
        '  "visual_type": "os_deadlock"|"tcp_handshake"|"db_normalization"|"data_structures"|"network_layers"|"flowchart"|"sequence"|"concept_map"|"timeline"|"comparison_table"|"math_graph",\n'
        '  "diagram_spec": object,\n'
        '  "steps": [\n'
        '    {"step_id": "step_1", "title": string, "narration": string, "visual_caption": string, "active_elements": [string], "highlight_state": object, "cited_passage_ids": [string]}\n'
        "  ],\n"
        '  "examples": [string],\n'
        '  "interactive_questions": [{"question": string, "answer": string}],\n'
        '  "summary": string,\n'
        '  "practice_exercise": string\n'
        "}"
    )
    extra_dir = f"\n{fresh_directive}\n" if fresh_directive else ""
    user_prompt = (
        f"Topic: {topic}\n"
        f"Difficulty: {difficulty}\n"
        f"Visual hint: {visual_type}{extra_dir}\n"
        f"Notes:\n{passages_block or 'General study framing (notes have limited direct coverage).'}"
    )

    used_model = (model or settings.groq_model).strip()
    all_citations: list[Citation] = []
    try:
        raw, used_model = call_groq_chat(
            settings=settings,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            model=model,
            http_client=http_client,
            operation="omega_lesson",
            temperature=temperature_override if temperature_override is not None else 0.15,
            json_mode=True,
        )
        parsed = _extract_json_payload(raw)
        if isinstance(parsed, dict) and isinstance(parsed.get("steps"), list) and parsed["steps"]:
            chosen_vt = str(parsed.get("visual_type") or visual_type).lower()
            if chosen_vt not in ALLOWED_VISUAL_TYPES or chosen_vt == "none":
                chosen_vt = visual_type
            type_fb = build_default_diagram_spec(chosen_vt, topic, retrieved)
            clean_spec = _sanitize_spec(chosen_vt, parsed.get("diagram_spec"), type_fb)
            steps_out: list[LessonStep] = []
            for idx, st in enumerate(parsed["steps"][:8], start=1):
                if not isinstance(st, dict):
                    continue
                narr = str(st.get("narration") or "").strip()
                if not narr:
                    continue
                cits = _verify_citations_from_ids(st.get("cited_passage_ids", []), ref_map)
                for c in cits:
                    if not any(existing.passage_id == c.passage_id and existing.doc_id == c.doc_id for existing in all_citations):
                        all_citations.append(c)
                hs = st.get("highlight_state")
                if not isinstance(hs, dict):
                    hs = {"stage": idx - 1}
                elif "stage" not in hs:
                    hs["stage"] = idx - 1
                steps_out.append(
                    LessonStep(
                        step_id=str(st.get("step_id") or f"step_{idx}"),
                        title=str(st.get("title") or f"Step {idx}"),
                        narration=narr,
                        visual_caption=str(st.get("visual_caption") or st.get("title") or "")[:120],
                        active_elements=[str(el)[:32] for el in (st.get("active_elements") or [])][:6],
                        highlight_state=hs,
                        duration_hint_sec=max(5, min(20, len(narr.split()) // 2 + 4)),
                        cited_passage_ids=[c.passage_id for c in cits],
                        citations=cits,
                    )
                )
            if steps_out:
                return StructuredLessonResponse(
                    lesson_id=f"lsn_{uuid.uuid4().hex[:10]}",
                    title=str(parsed.get("title") or topic),
                    topic=topic,
                    language=language,
                    introduction=str(parsed.get("introduction") or f"Guided interactive walkthrough of {topic}."),
                    visual_type=chosen_vt,  # type: ignore[arg-type]
                    diagram_spec=clean_spec,
                    steps=steps_out,
                    examples=[str(ex) for ex in (parsed.get("examples") or [])[:4]],
                    interactive_questions=[
                        {"question": str(q.get("question", "")), "answer": str(q.get("answer", ""))}
                        for q in (parsed.get("interactive_questions") or [])[:3]
                        if isinstance(q, dict) and q.get("question")
                    ],
                    summary=str(parsed.get("summary") or f"Completed core walkthrough of {topic}."),
                    practice_exercise=str(parsed.get("practice_exercise") or f"Explain {topic} aloud in 3 key points."),
                    source_filenames=filenames,
                    citations=all_citations or fallback_steps[0].citations,
                    grounded=bool(retrieved),
                    model=used_model,
                )
    except Exception:
        pass

    return StructuredLessonResponse(
        lesson_id=f"lsn_{uuid.uuid4().hex[:10]}",
        title=f"Visual Lesson: {topic}",
        topic=topic,
        language=language,
        introduction=f"Synchronized interactive lesson covering {topic} using uploaded materials.",
        visual_type=visual_type,  # type: ignore[arg-type]
        diagram_spec=fallback_spec,
        steps=fallback_steps,
        examples=[fallback_steps[0].visual_caption] if fallback_steps else [],
        interactive_questions=[
            {
                "question": f"What is the critical condition demonstrated in {topic}?",
                "answer": fallback_steps[-1].narration if fallback_steps else topic,
            }
        ],
        summary=f"Reviewed {len(fallback_steps)} visual stages for {topic}.",
        practice_exercise=f"Interact with the {visual_type.replace('_', ' ')} diagram and test a change.",
        source_filenames=filenames,
        citations=fallback_steps[0].citations if fallback_steps else [],
        grounded=bool(retrieved),
        model=used_model,
    )


def generate_exam_coach(
    *,
    settings: Settings,
    topic: str,
    coach_mode: str,
    question_prompt: str,
    student_answer: str,
    language: str,
    retrieved: list[tuple[Passage, float]],
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    fresh_directive: str = "",
    temperature_override: Optional[float] = None,
) -> ExamCoachResponse:
    """Exam Coach: 5-mark/10-mark model answers, important questions, viva prep, and answer evaluation."""
    ref_map, reverse_map = build_prompt_passage_map(retrieved)
    passages_block = _format_passages_for_prompt(retrieved, reverse_map) if retrieved else "No passages."
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    used_model = (model or settings.groq_model).strip()

    if coach_mode == "evaluate_answer":
        sys_prompt = (
            "You are Workshop AI's Exam Answer Evaluator.\n"
            f"Evaluate the student's written exam answer in {lang_label} strictly against the provided workshop notes.\n"
            'Return ONLY valid JSON: {"score_out_of_10": number, "verdict": string, "strengths": [string], "missing_points": [string], "improved_outline": string, "cited_passage_ids": [string]}'
        )
        usr_prompt = (
            f"Topic: {topic}\nExam Question: {question_prompt}\nStudent Answer:\n{student_answer}\n\nNotes:\n{passages_block}"
        )
        raw, used_model = call_groq_chat(
            settings=settings,
            messages=[{"role": "system", "content": sys_prompt}, {"role": "user", "content": usr_prompt}],
            model=model,
            http_client=http_client,
            operation="omega_exam_eval",
            temperature=0.1,
            json_mode=True,
        )
        parsed = _extract_json_payload(raw) or {}
        cits = _verify_citations_from_ids(parsed.get("cited_passage_ids", []), ref_map)
        if not cits:
            cits = _verify_citations_from_ids(list(ref_map.keys())[:2], ref_map)
        eval_obj = {
            "score_out_of_10": parsed.get("score_out_of_10", 7),
            "verdict": str(parsed.get("verdict") or "AI-assisted rubric evaluation complete."),
            "strengths": [str(s) for s in (parsed.get("strengths") or [])[:4]],
            "missing_points": [str(s) for s in (parsed.get("missing_points") or [])[:4]],
            "improved_outline": str(parsed.get("improved_outline") or ""),
            "evaluation_badge": "AI-assisted rubric evaluation",
        }
        return ExamCoachResponse(coach_mode=coach_mode, topic=topic, evaluation=eval_obj, citations=cits, model=used_model)

    mode_desc = {
        "important_questions": "Top likely examination questions with concise rubric cues",
        "five_mark": "Structured 5-Mark university answers (Definition, 4 Core Points, Diagram/Example cue)",
        "ten_mark": "Comprehensive 10-Mark long-form answers (Motivation, Deep Breakdown, Worked Case, Conclusion)",
        "viva": "Oral Viva Examination Q&A prompts with crisp examiner follow-up probes",
    }.get(coach_mode, "Exam Preparation Questions")

    sys_prompt = (
        f"You are Workshop AI's Exam Coach generating {mode_desc} in {lang_label} grounded strictly in the provided notes.\n"
        'Return ONLY valid JSON: {"items": [{"question": string, "marks": string, "model_answer": string, "key_terms": [string], "cited_passage_ids": [string]}]}'
    )
    extra_dir = f"\n{fresh_directive}\n" if fresh_directive else ""
    raw, used_model = call_groq_chat(
        settings=settings,
        messages=[
            {"role": "system", "content": sys_prompt},
            {"role": "user", "content": f"Topic: {topic}\nMode: {coach_mode}{extra_dir}\nNotes:\n{passages_block}"},
        ],
        model=model,
        http_client=http_client,
        operation="omega_exam_coach",
        temperature=temperature_override if temperature_override is not None else 0.15,
        json_mode=True,
    )
    parsed = _extract_json_payload(raw) or {}
    items = []
    all_cits: list[Citation] = []
    for raw_item in (parsed.get("items") or [])[:5]:
        if not isinstance(raw_item, dict):
            continue
        cits = _verify_citations_from_ids(raw_item.get("cited_passage_ids", []), ref_map)
        for c in cits:
            if not any(x.passage_id == c.passage_id and x.doc_id == c.doc_id for x in all_cits):
                all_cits.append(c)
        items.append({
            "question": str(raw_item.get("question") or f"Explain {topic}."),
            "marks": str(raw_item.get("marks") or ("5 Marks" if coach_mode == "five_mark" else "10 Marks" if coach_mode == "ten_mark" else "Viva")),
            "model_answer": str(raw_item.get("model_answer") or ""),
            "key_terms": [str(k) for k in (raw_item.get("key_terms") or [])[:5]],
        })
    if not all_cits:
        all_cits = _verify_citations_from_ids(list(ref_map.keys())[:2], ref_map)
    return ExamCoachResponse(coach_mode=coach_mode, topic=topic, items=items, citations=all_cits, model=used_model)


def generate_podcast_script(
    *,
    settings: Settings,
    topic: str,
    style: str,
    duration_minutes: int,
    language: str,
    retrieved: list[tuple[Passage, float]],
    model: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
    fresh_directive: str = "",
    temperature_override: Optional[float] = None,
) -> PodcastResponse:
    """Generate chaptered audio summary scripts strictly from notes with single-voice honesty."""
    ref_map, reverse_map = build_prompt_passage_map(retrieved)
    passages_block = _format_passages_for_prompt(retrieved, reverse_map)
    lang_label = _LANGUAGE_NAMES.get(language, "English")
    chapters_target = max(3, min(6, duration_minutes))

    sys_prompt = (
        "You are Workshop AI's Narrated Study Briefing Scriptwriter.\n"
        f"Generate a chaptered {chapters_target}-part spoken audio study briefing in {lang_label} grounded strictly in the uploaded notes.\n"
        "Use natural spoken sentences suitable for text-to-speech playback.\n"
        'Return ONLY valid JSON: {"title": string, "chapters": [{"chapter_id": string, "title": string, "speaker": string, "narration": string, "cited_passage_ids": [string]}]}'
    )
    extra_dir = f"\n{fresh_directive}\n" if fresh_directive else ""
    raw, used_model = call_groq_chat(
        settings=settings,
        messages=[
            {"role": "system", "content": sys_prompt},
            {"role": "user", "content": f"Topic: {topic}\nStyle: {style}\nTarget duration: ~{duration_minutes} minutes{extra_dir}\nNotes:\n{passages_block}"},
        ],
        model=model,
        http_client=http_client,
        operation="omega_podcast",
        temperature=temperature_override if temperature_override is not None else 0.2,
        json_mode=True,
    )
    parsed = _extract_json_payload(raw) or {}
    chapters_out: list[PodcastChapter] = []
    all_cits: list[Citation] = []
    for idx, ch in enumerate((parsed.get("chapters") or [])[:6], start=1):
        if not isinstance(ch, dict) or not ch.get("narration"):
            continue
        narr = str(ch["narration"]).strip()
        cits = _verify_citations_from_ids(ch.get("cited_passage_ids", []), ref_map)
        for c in cits:
            if not any(x.passage_id == c.passage_id and x.doc_id == c.doc_id for x in all_cits):
                all_cits.append(c)
        chapters_out.append(
            PodcastChapter(
                chapter_id=str(ch.get("chapter_id") or f"ch_{idx}"),
                title=str(ch.get("title") or f"Chapter {idx}"),
                speaker=str(ch.get("speaker") or "Workshop Narrator"),
                narration=narr,
                duration_hint_sec=max(10, len(narr.split()) // 2),
                cited_passage_ids=[c.passage_id for c in cits],
            )
        )
    if not all_cits:
        all_cits = _verify_citations_from_ids(list(ref_map.keys())[:2], ref_map)
    full_transcript = "\n\n".join(f"[{c.title}] {c.narration}" for c in chapters_out)
    return PodcastResponse(
        podcast_id=f"pod_{uuid.uuid4().hex[:10]}",
        title=str(parsed.get("title") or f"Audio Briefing: {topic}"),
        topic=topic,
        language=language,
        chapters=chapters_out,
        full_transcript=full_transcript,
        citations=all_cits,
        model=used_model,
    )


def compute_omega_analytics_metrics(
    *,
    recoveries: list[dict[str, Any]],
    attempts: list[dict[str, Any]],
    topic_perf: list[dict[str, Any]],
    cards: list[Any],
    events: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute genuine, non-fabricated DB intelligence metrics for Overview & Analytics."""
    completed_recoveries = sum(
        1
        for r in recoveries
        if r.get("steps") and len(r.get("completed_steps", [])) >= len(r.get("steps", []))
    )
    completed_sessions_count = completed_recoveries + len(attempts)

    strong_topics = [tp["topic"] for tp in topic_perf if float(tp.get("quiz_avg_pct", 0.0)) >= 75.0]
    mastered_topics_count = len(strong_topics)

    voice_tutor_sessions_count = sum(
        1 for ev in events if str(ev.get("event_type", "")).startswith("voice_tutor")
    )

    # Genuine calendar-day streak from recorded study events / attempts / recoveries
    activity_dates: set[str] = set()
    for row in list(events) + list(attempts) + list(recoveries):
        ts = str(row.get("created_at") or row.get("updated_at") or "").strip()
        if len(ts) >= 10 and ts[4] == "-" and ts[7] == "-":
            activity_dates.add(ts[:10])

    streak_days = 0
    if activity_dates:
        sorted_dates = sorted(activity_dates, reverse=True)
        try:
            latest_dt = datetime.strptime(sorted_dates[0], "%Y-%m-%d").date()
            today_dt = datetime.now(timezone.utc).date()
            if (today_dt - latest_dt).days <= 1:
                streak_days = 1
                cur = latest_dt
                date_set = set(sorted_dates)
                while True:
                    prev_str = (cur.fromordinal(cur.toordinal() - 1)).strftime("%Y-%m-%d")
                    if prev_str in date_set:
                        streak_days += 1
                        cur = cur.fromordinal(cur.toordinal() - 1)
                    else:
                        break
        except ValueError:
            streak_days = 0

    total_steps = sum(len(r.get("steps", [])) for r in recoveries)
    done_steps = sum(len(r.get("completed_steps", [])) for r in recoveries)
    rem_steps = max(0, total_steps - done_steps)
    due_cards = sum(1 for c in cards if getattr(c, "repetitions", 0) == 0)
    est_minutes = rem_steps * 5 + due_cards * 1
    forecast = (
        f"Estimated ~{est_minutes} min remaining based on {rem_steps} open recovery steps & {due_cards} unreviewed cards (estimate)."
        if (rem_steps + due_cards) > 0
        else None
    )

    return {
        "completed_sessions_count": completed_sessions_count,
        "mastered_topics_count": mastered_topics_count,
        "strong_topics": strong_topics,
        "study_streak_days": streak_days,
        "voice_tutor_sessions_count": voice_tutor_sessions_count,
        "mastery_formula": "65% Recorded Quiz Average + 35% Recovery & Flashcard Completion (strictly database-backed)",
        "completion_forecast_estimate": forecast,
    }
