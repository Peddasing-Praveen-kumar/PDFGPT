from __future__ import annotations

import faiss  # noqa: F401  # Load FAISS native DLL before other C-extensions on Windows
import json
import os
import threading
import time
import uuid
from contextlib import asynccontextmanager
from typing import Any, Optional

import httpx
from fastapi import FastAPI, File, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from starlette.concurrency import run_in_threadpool

from .config import Settings, get_groq_api_key, get_settings
from .evaluation import RAG_EVAL_CASES, run_retrieval_benchmark
from .llm import (
    GroqServiceError,
    build_groq_messages,
    call_groq_chat,
    stream_groq_chat,
    verify_and_build_response,
)
from .models import (
    AnalyticsSummary,
    ChatRequest,
    ChatResponse,
    ChatTurn,
    DocumentMetadata,
    DocumentRenameRequest,
    FeedbackRequest,
    FlashcardGenerateRequest,
    FlashcardItem,
    FlashcardReviewRequest,
    HealthResponse,
    MindMapGenerateRequest,
    MindMapResponse,
    PasteNotesRequest,
    QuizGenerateRequest,
    QuizGenerateResponse,
    QuizSubmitRequest,
    QuizSubmitResponse,
    RecoveryProgressUpdate,
    RecoveryRequest,
    RecoverySessionResponse,
    StudyNotesGenerateRequest,
    StudyNotesResponse,
    TutorRequest,
    TutorResponse,
)
from .parser import DocumentParseError, NoReadableTextError, UnsupportedFileTypeError
from .retrieval import build_retrieval_queries, is_broad_summary_query
from .security import (
    InvalidUploadContentError,
    RateLimitExceededError,
    SlidingWindowRateLimiter,
    UploadTooLargeError,
    validate_workspace_id,
)
from .storage import SQLiteStorage
from .studio import (
    apply_spaced_repetition,
    generate_flashcards,
    generate_mind_map,
    generate_quiz,
    generate_recovery_plan,
    generate_study_notes,
    generate_tutor_response,
    score_quiz_submission,
)
from .vector_store import (
    ActiveNoteStore,
    NoActiveDocumentError,
    SentenceTransformerEmbedder,
    StaleDocumentError,
)


def _error_response(status_code: int, error_type: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error_type": error_type, "message": message},
    )


def create_app(
    *,
    settings: Optional[Settings] = None,
    store: Optional[ActiveNoteStore] = None,
    groq_http_client: Optional[httpx.Client] = None,
    storage: Optional[SQLiteStorage] = None,
) -> FastAPI:
    cfg = settings or get_settings()
    if store is not None:
        db = storage or store._storage
        embedder = store._embedder
        note_store = store
    else:
        db = storage or SQLiteStorage(cfg.sqlite_path or ":memory:")
        embedder = SentenceTransformerEmbedder(cfg.embedding_model)
        note_store = ActiveNoteStore(
            embedder=embedder,
            max_passage_chars=cfg.max_passage_chars,
            storage=db,
            max_upload_mb=cfg.max_upload_mb,
            enable_cross_encoder=cfg.enable_cross_encoder,
            enable_ocr=cfg.enable_ocr,
        )

    rate_limiter = SlidingWindowRateLimiter(max_requests_per_minute=cfg.rate_limit_rpm)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if isinstance(embedder, SentenceTransformerEmbedder) and os.getenv("SKIP_EMBEDDER_WARMUP", "").strip() != "1":
            def _bg_warmup() -> None:
                try:
                    embedder.warmup()
                except Exception:
                    pass

            threading.Thread(target=_bg_warmup, daemon=True).start()
        yield

    app = FastAPI(
        title="Workshop AI — Intelligent Learning & Knowledge Recovery API",
        version="3.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_origin_regex=r"https://.*\.vercel\.app",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.settings = cfg
    app.state.note_store = note_store
    app.state.storage = db

    def _ws(x_workspace_id: Optional[str]) -> str:
        return validate_workspace_id(x_workspace_id)

    def _check_rate_limit(request: Request, bucket: str) -> Optional[JSONResponse]:
        client_host = request.client.host if request.client else "local"
        try:
            rate_limiter.check(f"{client_host}:{bucket}")
            return None
        except RateLimitExceededError as exc:
            return _error_response(429, "rate_limited", str(exc))

    def _effective_retrieval_mode(requested: str) -> str:
        if not cfg.enable_hybrid_retrieval:
            return "faiss"
        if requested == "hybrid_rerank" and not cfg.enable_reranker:
            return "hybrid"
        return requested

    @app.get("/api/health", response_model=HealthResponse)
    def health(x_workspace_id: Optional[str] = Header(default=None)) -> HealthResponse:
        ws = _ws(x_workspace_id)
        docs = note_store.list_documents(workspace_id=ws, include_passages=False)
        return HealthResponse(
            status="ok",
            embedding_model=cfg.embedding_model,
            default_groq_model=cfg.groq_model,
            groq_key_configured=bool(get_groq_api_key()),
            active_document=note_store.get_active_metadata(include_passages=True, workspace_id=ws),
            lightweight_mode=cfg.lightweight_mode,
            enable_hybrid_retrieval=cfg.enable_hybrid_retrieval,
            enable_cross_encoder=cfg.enable_cross_encoder,
            document_count=len(docs),
        )

    @app.get("/api/document", response_model=Optional[DocumentMetadata])
    def get_document(x_workspace_id: Optional[str] = Header(default=None)) -> Optional[DocumentMetadata]:
        ws = _ws(x_workspace_id)
        return note_store.get_active_metadata(include_passages=True, workspace_id=ws)

    # ---------- Document Library Routes ----------

    @app.get("/api/documents", response_model=list[DocumentMetadata])
    def list_documents(
        include_passages: bool = Query(default=False),
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> list[DocumentMetadata]:
        return note_store.list_documents(workspace_id=_ws(x_workspace_id), include_passages=include_passages)

    @app.get("/api/documents/{doc_id}", response_model=DocumentMetadata)
    def get_document_by_id(
        doc_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> DocumentMetadata | JSONResponse:
        doc = note_store.get_document(doc_id, workspace_id=_ws(x_workspace_id))
        if doc is None:
            return _error_response(404, "document_not_found", "Document not found.")
        return doc

    @app.post("/api/documents/{doc_id}/activate", response_model=DocumentMetadata)
    def activate_document(
        doc_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> DocumentMetadata | JSONResponse:
        doc = note_store.activate_document(doc_id, workspace_id=_ws(x_workspace_id))
        if doc is None:
            return _error_response(404, "document_not_found", "Document not found.")
        return doc

    @app.patch("/api/documents/{doc_id}", response_model=DocumentMetadata)
    def rename_document(
        doc_id: str,
        payload: DocumentRenameRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> DocumentMetadata | JSONResponse:
        doc = note_store.rename_document(doc_id, payload.filename, workspace_id=_ws(x_workspace_id))
        if doc is None:
            return _error_response(404, "document_not_found", "Document not found.")
        return doc

    @app.delete("/api/documents/{doc_id}")
    def delete_document(
        doc_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> JSONResponse:
        ws = _ws(x_workspace_id)
        deleted = note_store.delete_document(doc_id, workspace_id=ws)
        if not deleted:
            return _error_response(404, "document_not_found", "Document not found.")
        active = note_store.get_active_metadata(include_passages=True, workspace_id=ws)
        return JSONResponse(
            status_code=200,
            content={"deleted": True, "doc_id": doc_id, "active_document": active.model_dump() if active else None},
        )

    @app.post("/api/upload", response_model=DocumentMetadata)
    async def upload_handout(
        request: Request,
        file: UploadFile = File(...),
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> DocumentMetadata | JSONResponse:
        rl = _check_rate_limit(request, "upload")
        if rl is not None:
            return rl

        filename = (file.filename or "").strip() or "workshop_notes.txt"
        raw_bytes = await file.read()
        if not raw_bytes:
            return _error_response(
                422,
                "no_readable_text",
                "The uploaded file is empty. Upload a text-based PDF or TXT file, or paste your notes.",
            )

        try:
            return await run_in_threadpool(
                note_store.replace_with_file,
                filename=filename,
                raw_bytes=raw_bytes,
                workspace_id=_ws(x_workspace_id),
            )
        except UploadTooLargeError as exc:
            return _error_response(413, "upload_too_large", str(exc))
        except InvalidUploadContentError as exc:
            return _error_response(400, "invalid_file_content", str(exc))
        except UnsupportedFileTypeError as exc:
            return _error_response(400, "unsupported_file", str(exc))
        except NoReadableTextError as exc:
            return _error_response(422, "no_readable_text", str(exc))
        except DocumentParseError as exc:
            return _error_response(422, "document_parse_error", str(exc))
        except Exception as exc:
            return _error_response(
                500,
                "indexing_error",
                f"Failed to index the uploaded notes ({exc}). Previous notes, if any, remain active.",
            )

    @app.post("/api/upload-text", response_model=DocumentMetadata)
    def upload_pasted_notes(
        request: Request,
        payload: PasteNotesRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> DocumentMetadata | JSONResponse:
        rl = _check_rate_limit(request, "upload")
        if rl is not None:
            return rl
        try:
            return note_store.replace_with_pasted_text(
                filename=payload.filename,
                text=payload.text,
                workspace_id=_ws(x_workspace_id),
            )
        except NoReadableTextError as exc:
            return _error_response(422, "no_readable_text", str(exc))
        except DocumentParseError as exc:
            return _error_response(422, "document_parse_error", str(exc))
        except Exception as exc:
            return _error_response(
                500,
                "indexing_error",
                f"Failed to index pasted notes ({exc}). Previous notes, if any, remain active.",
            )

    # ---------- Chat & Streaming RAG ----------

    def _prepare_chat_context(payload: ChatRequest, ws: str):
        question = payload.question.strip()
        if not question:
            raise HTTPException(status_code=400, detail="Question cannot be empty.")

        queries = build_retrieval_queries(question, payload.history)
        mode = _effective_retrieval_mode(payload.retrieval_mode)
        scope_passages = note_store.count_scope_passages(
            expected_doc_id=None if payload.selected_doc_ids else payload.doc_id,
            selected_doc_ids=payload.selected_doc_ids,
            workspace_id=ws,
        )
        effective_top_k = cfg.top_k
        if is_broad_summary_query(question) and scope_passages <= 18:
            effective_top_k = max(cfg.top_k, min(12, scope_passages))
        elif scope_passages <= 12:
            effective_top_k = max(cfg.top_k, min(9, scope_passages))

        active_doc, retrieved = note_store.search(
            queries,
            top_k=effective_top_k,
            expected_doc_id=None if payload.selected_doc_ids else payload.doc_id,
            selected_doc_ids=payload.selected_doc_ids,
            retrieval_mode=mode,  # type: ignore[arg-type]
            workspace_id=ws,
        )
        messages, ref_map, injection_flagged = build_groq_messages(
            question=question,
            history=payload.history,
            retrieved=retrieved,
            max_history_turns=cfg.max_history_turns,
            language=payload.language,
        )
        return question, mode, active_doc, retrieved, messages, ref_map, injection_flagged

    def _maybe_retry_ungrounded(
        *,
        initial_resp: ChatResponse,
        payload: ChatRequest,
        ws: str,
        question: str,
        mode: str,
        active_doc,
        retrieved,
        injection_flagged: bool,
        model_override: Optional[str] = None,
    ) -> ChatResponse:
        """
        Bounded single-retry evidence rescue when the initial answer abstained even
        though unretrieved passages in the active scope match keywords from the question.
        """
        if initial_resp.grounded:
            return initial_resp
        retry_extra = note_store.find_evidence_retry_candidates(
            question=question,
            already_retrieved=retrieved,
            expected_doc_id=None if payload.selected_doc_ids else payload.doc_id,
            selected_doc_ids=payload.selected_doc_ids,
            workspace_id=ws,
            limit=4,
        )
        if not retry_extra:
            return initial_resp

        merged_retrieved = list(retry_extra) + list(retrieved[: max(1, 8 - len(retry_extra))])
        retry_messages, retry_ref_map, retry_inj = build_groq_messages(
            question=question,
            history=payload.history,
            retrieved=merged_retrieved,
            max_history_turns=cfg.max_history_turns,
            language=payload.language,
        )
        try:
            retry_raw, retry_used_model = call_groq_chat(
                settings=cfg,
                messages=retry_messages,
                model=model_override or payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError:
            return initial_resp

        retry_resp = verify_and_build_response(
            raw_content=retry_raw,
            retrieved=merged_retrieved,
            doc_id=active_doc.doc_id,
            filename=active_doc.filename,
            model=retry_used_model,
            retrieval_mode=mode,
            ref_map=retry_ref_map,
            injection_flagged=injection_flagged or retry_inj,
            question=question,
        )
        return retry_resp if retry_resp.grounded else initial_resp

    def _persist_chat_turn(
        *,
        ws: str,
        conv_id: str,
        question: str,
        response: ChatResponse,
        doc_ids: list[str],
    ) -> str:
        db.upsert_conversation(ws, conv_id, question, doc_ids)
        user_msg_id = f"msg_{uuid.uuid4().hex[:10]}"
        ast_msg_id = f"msg_{uuid.uuid4().hex[:10]}"
        db.save_message(
            msg_id=user_msg_id,
            conv_id=conv_id,
            workspace_id=ws,
            role="user",
            content=question,
            doc_id=response.doc_id,
            filename=response.filename,
        )
        db.save_message(
            msg_id=ast_msg_id,
            conv_id=conv_id,
            workspace_id=ws,
            role="assistant",
            content=response.answer,
            doc_id=response.doc_id,
            filename=response.filename,
            grounded=response.grounded,
            evidence_status=response.evidence_status,
            citations=[c.model_dump() for c in response.citations],
            followups=response.suggested_followups,
        )
        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="chat_question",
            topic=response.filename,
            score=1.0 if response.grounded else 0.0,
            metadata={"grounded": response.grounded, "mode": response.retrieval_mode},
        )
        return ast_msg_id

    @app.post("/api/chat", response_model=ChatResponse)
    def chat_with_notes(
        request: Request,
        payload: ChatRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> ChatResponse | JSONResponse:
        rl = _check_rate_limit(request, "chat")
        if rl is not None:
            return rl

        ws = _ws(x_workspace_id)
        t_start = time.perf_counter()

        try:
            question, mode, active_doc, retrieved, messages, ref_map, injection_flagged = _prepare_chat_context(
                payload, ws
            )
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))
        except StaleDocumentError as exc:
            return _error_response(409, "stale_document", str(exc))

        try:
            raw_content, used_model = call_groq_chat(
                settings=cfg,
                messages=messages,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        resp = verify_and_build_response(
            raw_content=raw_content,
            retrieved=retrieved,
            doc_id=active_doc.doc_id,
            filename=active_doc.filename,
            model=used_model,
            retrieval_mode=mode,
            ref_map=ref_map,
            injection_flagged=injection_flagged,
            question=question,
        )
        resp = _maybe_retry_ungrounded(
            initial_resp=resp,
            payload=payload,
            ws=ws,
            question=question,
            mode=mode,
            active_doc=active_doc,
            retrieved=retrieved,
            injection_flagged=injection_flagged,
            model_override=used_model,
        )
        resp.latency_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
        conv_id = payload.conversation_id or f"conv_{uuid.uuid4().hex[:10]}"
        resp.conversation_id = conv_id
        doc_ids_used = payload.selected_doc_ids or [active_doc.doc_id]
        resp.message_id = _persist_chat_turn(
            ws=ws,
            conv_id=conv_id,
            question=question,
            response=resp,
            doc_ids=doc_ids_used,
        )
        return resp

    @app.post("/api/chat/stream")
    def chat_with_notes_stream(
        request: Request,
        payload: ChatRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ):
        rl = _check_rate_limit(request, "chat")
        if rl is not None:
            return rl

        ws = _ws(x_workspace_id)
        t_start = time.perf_counter()

        try:
            question, mode, active_doc, retrieved, messages, ref_map, injection_flagged = _prepare_chat_context(
                payload, ws
            )
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))
        except StaleDocumentError as exc:
            return _error_response(409, "stale_document", str(exc))

        def _sse_generator():
            selected_model = (payload.model or "").strip() or cfg.groq_model
            try:
                final_raw = ""
                for kind, data in stream_groq_chat(
                    settings=cfg,
                    messages=messages,
                    model=selected_model,
                    http_client=groq_http_client,
                ):
                    if kind == "delta":
                        yield f"event: delta\ndata: {json.dumps({'token': data})}\n\n"
                    elif kind == "done":
                        final_raw = data

                resp = verify_and_build_response(
                    raw_content=final_raw,
                    retrieved=retrieved,
                    doc_id=active_doc.doc_id,
                    filename=active_doc.filename,
                    model=selected_model,
                    retrieval_mode=mode,
                    ref_map=ref_map,
                    injection_flagged=injection_flagged,
                    question=question,
                )
                resp = _maybe_retry_ungrounded(
                    initial_resp=resp,
                    payload=payload,
                    ws=ws,
                    question=question,
                    mode=mode,
                    active_doc=active_doc,
                    retrieved=retrieved,
                    injection_flagged=injection_flagged,
                    model_override=selected_model,
                )
                resp.latency_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
                conv_id = payload.conversation_id or f"conv_{uuid.uuid4().hex[:10]}"
                resp.conversation_id = conv_id
                resp.message_id = _persist_chat_turn(
                    ws=ws,
                    conv_id=conv_id,
                    question=question,
                    response=resp,
                    doc_ids=payload.selected_doc_ids or [active_doc.doc_id],
                )
                yield f"event: verified\ndata: {resp.model_dump_json()}\n\n"
            except GroqServiceError as exc:
                err_payload = {"error_type": exc.error_type, "message": exc.message, "status_code": exc.status_code}
                yield f"event: error\ndata: {json.dumps(err_payload)}\n\n"

        return StreamingResponse(_sse_generator(), media_type="text/event-stream")

    @app.get("/api/conversations")
    def list_conversations(x_workspace_id: Optional[str] = Header(default=None)) -> list[dict[str, Any]]:
        return db.list_conversations(_ws(x_workspace_id))

    @app.get("/api/conversations/{conv_id}")
    def get_conversation(
        conv_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> list[dict[str, Any]]:
        return db.get_conversation_messages(_ws(x_workspace_id), conv_id)

    @app.post("/api/messages/{msg_id}/feedback")
    def set_feedback(
        msg_id: str,
        payload: FeedbackRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> JSONResponse:
        ok = db.set_message_feedback(_ws(x_workspace_id), msg_id, payload.feedback)
        return JSONResponse(status_code=200 if ok else 404, content={"updated": ok, "feedback": payload.feedback})

    # ---------- Helper to retrieve passages across selected docs for Learning Tools ----------

    def _retrieve_for_tool(ws: str, query: str, doc_ids: list[str], top_k: int = 8):
        target_ids = doc_ids if doc_ids else None
        primary_doc, hits = note_store.search(
            [query],
            top_k=top_k,
            selected_doc_ids=target_ids,
            retrieval_mode=_effective_retrieval_mode("hybrid_rerank"),  # type: ignore[arg-type]
            workspace_id=ws,
        )
        used_docs = [note_store.get_document(did, workspace_id=ws) for did in (target_ids or [primary_doc.doc_id])]
        valid_docs = [d for d in used_docs if d is not None]
        return primary_doc, valid_docs, hits

    # ---------- Missed Workshop Recovery ----------

    @app.post("/api/recovery", response_model=RecoverySessionResponse)
    def create_recovery_plan(
        payload: RecoveryRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> RecoverySessionResponse | JSONResponse:
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=8)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            plan = generate_recovery_plan(
                settings=cfg,
                topic=payload.topic,
                knowledge_level=payload.knowledge_level,
                duration_minutes=payload.duration_minutes,
                language=payload.language,
                objective=payload.objective,
                retrieved=hits,
                doc_ids=[d.doc_id for d in valid_docs] or [primary_doc.doc_id],
                filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        db.save_recovery_session(
            session_id=plan.session_id,
            workspace_id=ws,
            topic=plan.topic,
            doc_ids=plan.doc_ids,
            knowledge_level=plan.knowledge_level,
            duration_minutes=plan.duration_minutes,
            language=plan.language,
            objective=plan.objective,
            plan=plan.model_dump(),
            completed_steps=[],
        )
        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="recovery_created",
            topic=plan.topic,
            metadata={"duration_minutes": plan.duration_minutes, "level": plan.knowledge_level},
        )
        return plan

    @app.get("/api/recovery", response_model=list[RecoverySessionResponse])
    def list_recovery_plans(x_workspace_id: Optional[str] = Header(default=None)) -> list[RecoverySessionResponse]:
        rows = db.list_recovery_sessions(_ws(x_workspace_id))
        return [RecoverySessionResponse(**r) for r in rows]

    @app.patch("/api/recovery/{session_id}/progress", response_model=RecoverySessionResponse)
    def update_recovery_progress(
        session_id: str,
        payload: RecoveryProgressUpdate,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> RecoverySessionResponse | JSONResponse:
        ws = _ws(x_workspace_id)
        updated = db.update_recovery_progress(ws, session_id, payload.completed_steps)
        if updated is None:
            return _error_response(404, "not_found", "Recovery session not found.")
        return RecoverySessionResponse(**updated)

    # ---------- Smart Quiz ----------

    @app.post("/api/quiz/generate", response_model=QuizGenerateResponse)
    def create_quiz(
        payload: QuizGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> QuizGenerateResponse | JSONResponse:
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=8)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            quiz_id, questions, public_questions = generate_quiz(
                settings=cfg,
                topic=payload.topic,
                difficulty=payload.difficulty,
                question_count=payload.question_count,
                question_types=payload.question_types,
                language=payload.language,
                retrieved=hits,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
        db.save_quiz(
            quiz_id=quiz_id,
            workspace_id=ws,
            topic=payload.topic,
            difficulty=payload.difficulty,
            doc_ids=used_doc_ids,
            questions=[q.model_dump() for q in questions],
        )
        return QuizGenerateResponse(
            quiz_id=quiz_id,
            topic=payload.topic,
            difficulty=payload.difficulty,
            doc_ids=used_doc_ids,
            questions=public_questions,
        )

    @app.post("/api/quiz/submit", response_model=QuizSubmitResponse)
    def submit_quiz(
        payload: QuizSubmitRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> QuizSubmitResponse | JSONResponse:
        ws = _ws(x_workspace_id)
        quiz = db.get_quiz(ws, payload.quiz_id)
        if quiz is None:
            return _error_response(404, "quiz_not_found", "Quiz not found.")

        result = score_quiz_submission(
            settings=cfg,
            quiz=quiz,
            answers=payload.answers,
            model=payload.model,
            http_client=groq_http_client,
        )
        db.save_quiz_attempt(
            attempt_id=result.attempt_id,
            quiz_id=result.quiz_id,
            workspace_id=ws,
            topic=result.topic,
            difficulty=quiz["difficulty"],
            score_pct=result.score_pct,
            correct_count=result.correct_count,
            total_count=result.total_count,
            results=[r.model_dump() for r in result.results],
        )
        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="quiz_attempt",
            topic=result.topic,
            score=result.score_pct,
        )
        return result

    @app.get("/api/quiz/attempts")
    def list_quiz_attempts(x_workspace_id: Optional[str] = Header(default=None)) -> list[dict[str, Any]]:
        return db.list_quiz_attempts(_ws(x_workspace_id))

    # ---------- AI Tutor, Flashcards, Mind Maps, Study Notes ----------

    @app.post("/api/tutor", response_model=TutorResponse)
    def ai_tutor(
        payload: TutorRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> TutorResponse | JSONResponse:
        ws = _ws(x_workspace_id)
        try:
            _primary_doc, _valid_docs, hits = _retrieve_for_tool(ws, payload.question, payload.doc_ids, top_k=6)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            resp = generate_tutor_response(
                settings=cfg,
                question=payload.question,
                mode=payload.mode,
                language=payload.language,
                retrieved=hits,
                history=[{"role": h.role, "content": h.content} for h in payload.history],
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="tutor_session",
            topic=payload.mode,
        )
        return resp

    @app.post("/api/flashcards/generate", response_model=list[FlashcardItem])
    def create_flashcards(
        payload: FlashcardGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> list[FlashcardItem] | JSONResponse:
        ws = _ws(x_workspace_id)
        try:
            primary_doc, _valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=8)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            cards = generate_flashcards(
                settings=cfg,
                doc_id=primary_doc.doc_id,
                topic=payload.topic,
                count=payload.count,
                language=payload.language,
                retrieved=hits,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        db.save_flashcards(ws, cards)
        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="flashcards_generated",
            topic=payload.topic,
        )
        return cards

    @app.get("/api/flashcards", response_model=list[FlashcardItem])
    def get_flashcards(x_workspace_id: Optional[str] = Header(default=None)) -> list[FlashcardItem]:
        return db.list_flashcards(_ws(x_workspace_id))

    @app.post("/api/flashcards/{card_id}/review", response_model=FlashcardItem)
    def review_flashcard(
        card_id: str,
        payload: FlashcardReviewRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> FlashcardItem | JSONResponse:
        ws = _ws(x_workspace_id)
        card = db.get_flashcard(ws, card_id)
        if card is None:
            return _error_response(404, "flashcard_not_found", "Flashcard not found.")
        updated = apply_spaced_repetition(card, payload.rating)
        saved = db.update_flashcard_srs(
            ws,
            card_id,
            updated.interval_days,
            updated.ease_factor,
            updated.repetitions,
            updated.next_review_at,
            updated.last_reviewed_at or "",
        )
        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="flashcard_review",
            topic=card.topic,
            score=1.0 if payload.rating in ("good", "easy") else 0.5,
        )
        return saved or updated

    @app.post("/api/mindmap", response_model=MindMapResponse)
    def create_mind_map(
        payload: MindMapGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> MindMapResponse | JSONResponse:
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=8)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            return generate_mind_map(
                settings=cfg,
                topic=payload.topic,
                doc_ids=[d.doc_id for d in valid_docs] or [primary_doc.doc_id],
                retrieved=hits,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

    @app.post("/api/study-notes", response_model=StudyNotesResponse)
    def create_study_notes(
        payload: StudyNotesGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> StudyNotesResponse | JSONResponse:
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=8)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            return generate_study_notes(
                settings=cfg,
                topic=payload.topic,
                doc_ids=[d.doc_id for d in valid_docs] or [primary_doc.doc_id],
                filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                language=payload.language,
                retrieved=hits,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

    # ---------- Learning Analytics ----------

    @app.get("/api/analytics", response_model=AnalyticsSummary)
    def get_analytics(x_workspace_id: Optional[str] = Header(default=None)) -> AnalyticsSummary:
        ws = _ws(x_workspace_id)
        docs = note_store.list_documents(workspace_id=ws, include_passages=False)
        passages_count = sum(d.passage_count for d in docs)
        convs = db.list_conversations(ws)
        recoveries = db.list_recovery_sessions(ws)
        attempts = db.list_quiz_attempts(ws)
        cards = db.list_flashcards(ws)

        # Transparent calculation from actual student activity only (never fabricated).
        total_steps = sum(len(r.get("steps", [])) for r in recoveries)
        done_steps = sum(len(r.get("completed_steps", [])) for r in recoveries)
        rec_pct = round((done_steps / total_steps) * 100.0, 1) if total_steps > 0 else 0.0

        avg_quiz = (
            round(sum(a["score_pct"] for a in attempts) / len(attempts), 1)
            if attempts
            else None
        )
        cards_reviewed = sum(1 for c in cards if c.repetitions > 0)

        topic_buckets: dict[str, list[float]] = {}
        for a in attempts:
            topic_buckets.setdefault(a["topic"], []).append(a["score_pct"])
        topic_perf = [
            {
                "topic": t,
                "quiz_avg_pct": round(sum(vals) / len(vals), 1),
                "attempts": len(vals),
            }
            for t, vals in topic_buckets.items()
        ]
        weak_topics = [tp["topic"] for tp in topic_perf if tp["quiz_avg_pct"] < 70.0]

        recent_topics: list[str] = []
        for item in recoveries + attempts:
            t = item.get("topic")
            if t and t not in recent_topics:
                recent_topics.append(t)

        recommendations: list[str] = []
        if not docs:
            recommendations.append("Upload a workshop PDF or TXT handout to begin learning.")
        elif not recoveries and not attempts:
            recommendations.append(
                f"Start a 15-minute Missed Workshop Recovery or Quick Quiz on {docs[0].filename}."
            )
        if weak_topics:
            recommendations.append(
                f"Review {', '.join(weak_topics)} using Flashcards or AI Tutor (quiz score below 70%)."
            )
        if cards and cards_reviewed < len(cards):
            recommendations.append(
                f"You have {len(cards) - cards_reviewed} unreviewed flashcard(s) waiting in spaced repetition."
            )

        return AnalyticsSummary(
            documents_count=len(docs),
            passages_count=passages_count,
            conversations_count=len(convs),
            recovery_sessions_count=len(recoveries),
            recovery_completion_pct=rec_pct,
            quiz_attempts_count=len(attempts),
            average_quiz_score_pct=avg_quiz,
            flashcards_total=len(cards),
            flashcards_reviewed=cards_reviewed,
            topic_performance=topic_perf,
            recent_topics=recent_topics[:6],
            weak_topics=weak_topics,
            recommendations=recommendations,
            recent_conversations=convs[:5],
            recent_quizzes=attempts[:5],
            recent_recovery=recoveries[:5],
        )

    # ---------- RAG Evaluation Lab ----------

    @app.get("/api/eval/dataset")
    def get_eval_dataset() -> dict[str, Any]:
        return {"dataset_size": len(RAG_EVAL_CASES), "cases": RAG_EVAL_CASES}

    @app.post("/api/eval/run")
    def run_eval() -> dict[str, Any]:
        return run_retrieval_benchmark(embedder)

    return app


app = create_app()
