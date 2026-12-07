from __future__ import annotations

import faiss  # noqa: F401  # Load FAISS native DLL before other C-extensions on Windows
import hmac
import json
import os
import threading
import time
import uuid
from contextlib import asynccontextmanager
from contextvars import ContextVar
from typing import Any, Optional

import httpx
from fastapi import Body, FastAPI, File, Form, Header, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from starlette.concurrency import run_in_threadpool

from .auth import (
    AuthError,
    AuthService,
    ClaimWorkspaceRequest,
    DemoLoginRequest,
    LoginRequest,
    RegisterRequest,
    auth_error_response,
)

from .config import Settings, get_groq_api_key, get_settings
from .evaluation import CORE_EVAL_CASES, RAG_EVAL_CASES, run_retrieval_benchmark
from .llm import (
    MAX_AUDIO_UPLOAD_BYTES,
    GroqServiceError,
    build_groq_messages,
    call_groq_chat,
    call_groq_whisper_transcribe,
    stream_groq_chat,
    verify_and_build_response,
)
from .provider import (
    ProviderRuntime,
    current_provider_runtime,
    current_request_id,
)
from .models import (
    AnalyticsSummary,
    ChatRequest,
    ChatResponse,
    ChatTurn,
    DocumentMetadata,
    DocumentRenameRequest,
    ExamCoachRequest,
    ExamCoachResponse,
    FeedbackRequest,
    FlashcardGenerateRequest,
    FlashcardItem,
    FlashcardReviewRequest,
    GenerationJobCreateRequest,
    GenerationJobStatus,
    HealthResponse,
    LessonGenerateRequest,
    MindMapGenerateRequest,
    MindMapResponse,
    PasteNotesRequest,
    PodcastGenerateRequest,
    PodcastResponse,
    QuizGenerateRequest,
    QuizGenerateResponse,
    QuizSubmitRequest,
    QuizSubmitResponse,
    RecoveryProgressUpdate,
    RecoveryRequest,
    RecoverySessionResponse,
    StructuredLessonResponse,
    StudyNotesGenerateRequest,
    StudyNotesResponse,
    TutorRequest,
    TutorResponse,
    TutorSessionEventRequest,
    VisualGenerateRequest,
    VisualSpecResponse,
)
from .parser import DocumentParseError, NoReadableTextError, UnsupportedFileTypeError
from .research import lookup_glossary_term, search_public_research
from .retrieval import build_retrieval_queries, generate_document_starter_questions, is_broad_summary_query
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
from .generation_studio import (
    MAX_FLASHCARD_BATCH,
    MAX_QUIZ_BATCH,
    GenerationJobManager,
    generate_custom_mind_map,
    generate_custom_recovery_plan,
    generate_custom_study_notes,
    generate_custom_tutor_response,
    generate_flashcards_batched,
    generate_quiz_batched,
    score_extended_quiz_submission,
)
from .omega_studio import (
    compute_omega_analytics_metrics,
    enrich_chat_mode_instructions,
    generate_exam_coach,
    generate_podcast_script,
    generate_structured_lesson,
    generate_visual_explanation,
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


_authorized_workspace_var: ContextVar[Optional[str]] = ContextVar("_authorized_workspace_var", default=None)


def create_app(
    *,
    settings: Optional[Settings] = None,
    store: Optional[ActiveNoteStore] = None,
    groq_http_client: Optional[httpx.Client] = None,
    research_http_client: Optional[httpx.Client] = None,
    storage: Optional[SQLiteStorage] = None,
    auth_service: Optional[AuthService] = None,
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
    auth = auth_service or AuthService(storage=db)
    provider_runtime = ProviderRuntime(
        connect_timeout=cfg.groq_connect_timeout,
        read_timeout=cfg.groq_read_timeout,
        max_concurrency=cfg.groq_max_concurrency,
    )
    job_manager = GenerationJobManager()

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
        provider_runtime.close()

    app = FastAPI(
        title="Workshop AI — Spatial Intelligence API",
        version="7.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_origin_regex=r"https://.*\.vercel\.app",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-Id"],
    )

    @app.middleware("http")
    async def _attach_provider_context(request: Request, call_next):
        req_id = (request.headers.get("X-Request-Id") or "").strip()[:48] or f"req_{uuid.uuid4().hex[:10]}"
        tok_rt = current_provider_runtime.set(provider_runtime)
        tok_id = current_request_id.set(req_id)
        tok_ws = None
        path = request.url.path or ""

        try:
            if request.method.upper() != "OPTIONS" and path.startswith("/api/"):
                # Public auth & non-sensitive catalog routes handle auth softly inside their handlers.
                is_public_path = (
                    path in ("/api/auth/register", "/api/auth/login", "/api/auth/demo", "/api/auth/me", "/api/auth/logout", "/api/auth/claim-workspace", "/api/health", "/api/models", "/api/eval/dataset")
                )
                if not is_public_path:
                    raw_hdr = request.headers.get("X-Workspace-Id")
                    clean_hdr = validate_workspace_id(raw_hdr) if (raw_hdr is not None and raw_hdr.strip()) else None
                    try:
                        auth_ws, _user = auth.authorize_workspace(request, clean_hdr)
                    except AuthError as exc:
                        resp = auth_error_response(exc)
                        resp.headers["X-Request-Id"] = req_id
                        return resp
                    tok_ws = _authorized_workspace_var.set(auth_ws)

            response = await call_next(request)
        except HTTPException as exc:
            resp = _error_response(exc.status_code, "invalid_request", str(exc.detail))
            resp.headers["X-Request-Id"] = req_id
            return resp
        finally:
            if tok_ws is not None:
                _authorized_workspace_var.reset(tok_ws)
            current_request_id.reset(tok_id)
            current_provider_runtime.reset(tok_rt)
        response.headers["X-Request-Id"] = req_id
        return response

    app.state.settings = cfg
    app.state.note_store = note_store
    app.state.storage = db
    app.state.provider_runtime = provider_runtime
    app.state.auth_service = auth

    def _ws(x_workspace_id: Optional[str]) -> str:
        scoped = _authorized_workspace_var.get()
        if scoped is not None:
            return scoped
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
    def health(request: Request, x_workspace_id: Optional[str] = Header(default=None)) -> HealthResponse:
        raw_hdr = validate_workspace_id(x_workspace_id) if (x_workspace_id and x_workspace_id.strip()) else None
        try:
            ws, _user = auth.authorize_workspace(request, raw_hdr)
            docs = note_store.list_documents(workspace_id=ws, include_passages=False)
            active_meta = note_store.get_active_metadata(include_passages=True, workspace_id=ws)
        except AuthError:
            # Render/public healthchecks must remain 200 OK while leaking zero private documents.
            docs = []
            active_meta = None
        return HealthResponse(
            status="ok",
            embedding_model=cfg.embedding_model,
            default_groq_model=cfg.groq_model,
            groq_key_configured=bool(get_groq_api_key()),
            active_document=active_meta,
            lightweight_mode=cfg.lightweight_mode,
            enable_hybrid_retrieval=cfg.enable_hybrid_retrieval,
            enable_cross_encoder=cfg.enable_cross_encoder,
            document_count=len(docs),
            features={
                "whisper_transcription": cfg.enable_whisper_transcription,
                "public_research": cfg.enable_public_research,
                "concept_labs": cfg.enable_concept_labs,
                "auth_available": True,
                "auth_required": auth.auth_required,
                "demo_login_enabled": auth.allow_demo_login,
            },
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

    @app.get("/api/documents/{doc_id}/suggestions", response_model=None)
    def get_document_suggestions(
        doc_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> dict[str, Any] | JSONResponse:
        doc = note_store.get_document(doc_id, workspace_id=_ws(x_workspace_id))
        if doc is None:
            return _error_response(404, "document_not_found", "Document not found.")
        suggestions = generate_document_starter_questions(doc.passages, doc.filename)
        return {
            "doc_id": doc.doc_id,
            "filename": doc.filename,
            "suggestions": suggestions,
        }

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
        resp_len = getattr(payload, "response_length", "balanced")
        if resp_len == "concise" and messages:
            messages[0]["content"] += "\nRESPONSE LENGTH DIRECTIVE: Be crisp, direct, and under ~120 words while keeping every verified citation."
        elif resp_len == "detailed" and messages:
            messages[0]["content"] += "\nRESPONSE LENGTH DIRECTIVE: Provide a thorough, structured breakdown with step-by-step explanation grounded only in the retrieved passages."
        ans_mode = getattr(payload, "answer_mode", "default")
        if ans_mode and ans_mode != "default":
            enrich_chat_mode_instructions(messages, ans_mode)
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
                operation="chat_evidence_retry",
                runtime=provider_runtime,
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
                operation="chat",
                runtime=provider_runtime,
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
        ans_mode = getattr(payload, "answer_mode", "default")
        if ans_mode and ans_mode != "default":
            resp.answer_mode = ans_mode
        if getattr(payload, "include_visual", False) or ans_mode == "visual":
            try:
                vis = generate_visual_explanation(
                    settings=cfg,
                    question=question,
                    answer_text=resp.answer,
                    retrieved=retrieved,
                    preferred_type="auto",
                    language=payload.language,
                    model=used_model,
                    http_client=groq_http_client,
                )
                resp.visual_spec = vis.model_dump()
            except Exception:
                resp.visual_spec = None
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
            req_id = current_request_id.get() or f"req_{uuid.uuid4().hex[:10]}"
            tok_rt = current_provider_runtime.set(provider_runtime)
            tok_id = current_request_id.set(req_id)
            try:
                final_raw = ""
                for kind, data in stream_groq_chat(
                    settings=cfg,
                    messages=messages,
                    model=selected_model,
                    http_client=groq_http_client,
                    runtime=provider_runtime,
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
                ans_mode = getattr(payload, "answer_mode", "default")
                if ans_mode and ans_mode != "default":
                    resp.answer_mode = ans_mode
                if getattr(payload, "include_visual", False) or ans_mode == "visual":
                    try:
                        vis = generate_visual_explanation(
                            settings=cfg,
                            question=question,
                            answer_text=resp.answer,
                            retrieved=retrieved,
                            preferred_type="auto",
                            language=payload.language,
                            model=selected_model,
                            http_client=groq_http_client,
                        )
                        resp.visual_spec = vis.model_dump()
                    except Exception:
                        resp.visual_spec = None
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
                err_payload = {
                    "error_type": exc.error_type,
                    "message": exc.message,
                    "status_code": exc.status_code,
                    "partial_received": bool(getattr(exc, "partial_received", False)),
                }
                yield f"event: error\ndata: {json.dumps(err_payload)}\n\n"
            finally:
                for _var, _tok in ((current_request_id, tok_id), (current_provider_runtime, tok_rt)):
                    try:
                        _var.reset(_tok)
                    except ValueError:
                        # Starlette StreamingResponse iterates sync generators across per-chunk copy_context() calls.
                        pass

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
            use_custom_recovery = (
                payload.duration_minutes not in (5, 15, 30, 60)
                or payload.target_steps is not None
                or payload.depth != "balanced"
                or payload.practice_count != 3
                or payload.difficulty != "intermediate"
            )
            if use_custom_recovery:
                plan = generate_custom_recovery_plan(
                    settings=cfg,
                    topic=payload.topic,
                    knowledge_level=payload.knowledge_level,
                    duration_minutes=payload.duration_minutes,
                    language=payload.language,
                    objective=payload.objective,
                    retrieved=hits,
                    doc_ids=[d.doc_id for d in valid_docs] or [primary_doc.doc_id],
                    filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                    target_steps=payload.target_steps,
                    depth=payload.depth,
                    practice_count=payload.practice_count,
                    difficulty=payload.difficulty,
                    model=payload.model,
                    http_client=groq_http_client,
                )
            else:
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
            standard_types = {"mcq", "true_false", "short_answer", "scenario"}
            use_batched_quiz = (
                payload.question_count > 10
                or payload.difficulty not in ("beginner", "intermediate", "advanced")
                or any(qt not in standard_types for qt in payload.question_types)
                or bool(payload.focus_sections)
                or payload.mode == "exam"
                or not payload.include_explanations
                or not payload.include_citations
            )
            used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
            if use_batched_quiz:
                quiz_id, questions, public_questions, quiz_meta = generate_quiz_batched(
                    settings=cfg,
                    topic=payload.topic,
                    doc_ids=used_doc_ids,
                    question_count=payload.question_count,
                    difficulty=payload.difficulty,
                    question_types=payload.question_types,
                    language=payload.language,
                    retrieved=hits,
                    include_explanations=payload.include_explanations,
                    include_citations=payload.include_citations,
                    focus_sections=payload.focus_sections,
                    model=payload.model,
                    http_client=groq_http_client,
                )
            else:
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
                quiz_meta = {
                    "requested_count": payload.question_count,
                    "generated_count": len(questions),
                    "status": "completed",
                    "warning_message": None,
                }
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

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
            mode=payload.mode,
            time_limit_minutes=payload.time_limit_minutes,
            requested_count=quiz_meta["requested_count"],
            generated_count=quiz_meta["generated_count"],
            generation_status=quiz_meta["status"],
            partial_warning=quiz_meta.get("warning_message"),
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

        result = score_extended_quiz_submission(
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
            if (
                payload.mode not in ("beginner", "intermediate", "advanced", "socratic", "code")
                or payload.example_count != 1
                or payload.practice_count != 0
            ):
                resp = generate_custom_tutor_response(
                    settings=cfg,
                    question=payload.question,
                    mode=payload.mode,
                    language=payload.language,
                    retrieved=hits,
                    history=payload.history,
                    example_count=payload.example_count,
                    practice_count=payload.practice_count,
                    model=payload.model,
                    http_client=groq_http_client,
                )
            else:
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
        response: Response,
        payload: FlashcardGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> list[FlashcardItem] | JSONResponse:
        ws = _ws(x_workspace_id)
        try:
            primary_doc, _valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=12)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            use_batched = (
                payload.count == 1
                or payload.count > 12
                or payload.card_style != "concept"
                or payload.difficulty != "mixed"
                or payload.include_hints
                or payload.include_examples
                or not payload.include_explanations
                or not payload.include_citations
                or bool(payload.focus_sections)
            )
            if use_batched:
                existing_fronts = (
                    [c.front for c in db.list_flashcards(ws)]
                    if payload.append_to_deck
                    else []
                )
                cards, fc_meta = generate_flashcards_batched(
                    settings=cfg,
                    doc_id=primary_doc.doc_id,
                    topic=payload.topic,
                    count=payload.count,
                    language=payload.language,
                    retrieved=hits,
                    card_style=payload.card_style,
                    difficulty=payload.difficulty,
                    include_hints=payload.include_hints,
                    include_examples=payload.include_examples,
                    include_explanations=payload.include_explanations,
                    include_citations=payload.include_citations,
                    focus_sections=payload.focus_sections,
                    existing_fronts=existing_fronts,
                    model=payload.model,
                    http_client=groq_http_client,
                )
                response.headers["X-Requested-Count"] = str(fc_meta["requested_count"])
                response.headers["X-Generated-Count"] = str(fc_meta["generated_count"])
                response.headers["X-Generation-Status"] = str(fc_meta["status"])
                if fc_meta.get("warning_message"):
                    response.headers["X-Partial-Warning"] = str(fc_meta["warning_message"])
            else:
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
                response.headers["X-Requested-Count"] = str(payload.count)
                response.headers["X-Generated-Count"] = str(len(cards))
                response.headers["X-Generation-Status"] = "completed"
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
            if payload.concept_count != 10 or payload.depth != "overview":
                return generate_custom_mind_map(
                    settings=cfg,
                    topic=payload.topic,
                    doc_ids=[d.doc_id for d in valid_docs] or [primary_doc.doc_id],
                    retrieved=hits,
                    concept_count=payload.concept_count,
                    depth=payload.depth,
                    model=payload.model,
                    http_client=groq_http_client,
                )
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
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=10)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        try:
            if (
                payload.detail_level != "standard"
                or payload.format_style != "structured"
                or not payload.include_examples
                or not payload.include_glossary
                or bool(payload.focus_sections)
            ):
                return generate_custom_study_notes(
                    settings=cfg,
                    topic=payload.topic,
                    doc_ids=[d.doc_id for d in valid_docs] or [primary_doc.doc_id],
                    filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                    language=payload.language,
                    retrieved=hits,
                    detail_level=payload.detail_level,
                    format_style=payload.format_style,
                    include_examples=payload.include_examples,
                    include_glossary=payload.include_glossary,
                    focus_sections=payload.focus_sections,
                    model=payload.model,
                    http_client=groq_http_client,
                )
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
        adaptive_actions: list[dict[str, Any]] = []
        if not docs:
            recommendations.append("Upload a workshop PDF or TXT handout to begin learning.")
            adaptive_actions.append(
                {
                    "rule_id": "empty_workspace",
                    "priority": "high",
                    "action": "Upload or paste your first workshop handout",
                    "reason": "Triggered because your document library currently has 0 indexed handouts.",
                    "target_view": "documents",
                }
            )
        elif not recoveries and not attempts:
            recommendations.append(
                f"Start a 15-minute Missed Workshop Recovery or Quick Quiz on {docs[0].filename}."
            )
            adaptive_actions.append(
                {
                    "rule_id": "cold_start_active_doc",
                    "priority": "medium",
                    "action": f"Start a 15-min Recovery Roadmap or Quiz on {docs[0].filename}",
                    "reason": "Triggered because notes are indexed, with 0 completed quizzes or recovery sessions.",
                    "target_view": "recovery",
                }
            )
        if total_steps > 0 and done_steps < total_steps:
            remaining_steps = total_steps - done_steps
            adaptive_actions.append(
                {
                    "rule_id": "incomplete_recovery",
                    "priority": "medium",
                    "action": f"Finish {remaining_steps} remaining recovery milestone(s)",
                    "reason": f"Triggered because {done_steps}/{total_steps} saved recovery steps are marked done.",
                    "target_view": "recovery",
                }
            )
        if weak_topics:
            recommendations.append(
                f"Review {', '.join(weak_topics)} using Flashcards or AI Tutor (quiz score below 70%)."
            )
            adaptive_actions.append(
                {
                    "rule_id": "quiz_below_70_threshold",
                    "priority": "high",
                    "action": f"Reinforce {', '.join(weak_topics)} in AI Tutor & Flashcards",
                    "reason": f"Triggered because recorded quiz accuracy for {', '.join(weak_topics)} is below the 70% threshold.",
                    "target_view": "studio",
                }
            )
        if cards and cards_reviewed < len(cards):
            unreviewed = len(cards) - cards_reviewed
            recommendations.append(
                f"You have {unreviewed} unreviewed flashcard(s) waiting in spaced repetition."
            )
            adaptive_actions.append(
                {
                    "rule_id": "unreviewed_flashcards",
                    "priority": "medium",
                    "action": f"Review {unreviewed} pending SM-2 flashcard(s)",
                    "reason": f"Triggered because {unreviewed} of {len(cards)} flashcards have 0 completed reviews.",
                    "target_view": "flashcards",
                }
            )

        events = db.list_study_events(ws, limit=300)
        omega_metrics = compute_omega_analytics_metrics(
            recoveries=recoveries,
            attempts=attempts,
            topic_perf=topic_perf,
            cards=cards,
            events=events,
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
            adaptive_actions=adaptive_actions,
            recent_conversations=convs[:5],
            recent_quizzes=attempts[:5],
            recent_recovery=recoveries[:5],
            **omega_metrics,
        )

    # ---------- RAG Evaluation Lab ----------

    @app.get("/api/eval/dataset")
    def get_eval_dataset(suite: str = Query(default="full")) -> dict[str, Any]:
        cases = CORE_EVAL_CASES if suite == "core" else RAG_EVAL_CASES
        return {
            "suite": "core" if suite == "core" else "full",
            "dataset_size": len(cases),
            "core_dataset_size": len(CORE_EVAL_CASES),
            "cases": cases,
        }

    @app.post("/api/eval/run")
    def run_eval(suite: str = Query(default="full")) -> dict[str, Any]:
        selected_suite = "core" if suite == "core" else "full"
        return run_retrieval_benchmark(embedder, suite=selected_suite)

    # ---------- Model Management & Sanitized API Diagnostics ----------

    def _authorize_diagnostics(x_diagnostics_token: Optional[str]) -> Optional[JSONResponse]:
        if not cfg.diagnostics_token:
            return None
        provided = (x_diagnostics_token or "").strip()
        if not provided or not hmac.compare_digest(provided, cfg.diagnostics_token):
            return _error_response(403, "diagnostics_forbidden", "Valid X-Diagnostics-Token header is required.")
        return None

    def _build_external_integrations_status() -> dict[str, Any]:
        return {
            "public_research": {
                "enabled": cfg.enable_public_research,
                "providers": ["crossref", "openalex", "arxiv", "openlibrary"] if cfg.enable_public_research else [],
            },
            "dictionary": {
                "enabled": cfg.enable_public_research,
                "provider": "dictionaryapi.dev" if cfg.enable_public_research else "disabled",
            },
            "whisper_audio": {
                "enabled": cfg.enable_whisper_transcription,
                "models": ["whisper-large-v3-turbo", "whisper-large-v3"] if cfg.enable_whisper_transcription else [],
            },
        }

    @app.get("/api/models")
    def get_models(refresh: bool = Query(default=False)) -> dict[str, Any]:
        if refresh:
            provider_runtime.fetch_live_models(settings=cfg, http_client=groq_http_client)
        snap = provider_runtime.get_snapshot(settings=cfg, storage=db)
        live_ids = snap.get("available_models") or []
        checked_live = bool(snap.get("available_models_checked_at"))
        candidate_chat_models = []
        for mid, tier_label, notes in (
            ("openai/gpt-oss-20b", "Default Balanced", "Primary default for grounded RAG, quick responses, compact 8k TPM footprint"),
            ("openai/gpt-oss-120b", "Complex Reasoning", "Optional higher-capacity model for complex multi-step synthesis"),
        ):
            available = (mid in live_ids) if checked_live else (mid == cfg.groq_model)
            candidate_chat_models.append(
                {
                    "id": mid,
                    "tier": tier_label,
                    "notes": notes,
                    "is_default": mid == cfg.groq_model,
                    "verified_available": available,
                }
            )
        return {
            "default_model": cfg.groq_model,
            "key_configured": snap["key_configured"],
            "checked_live": checked_live,
            "checked_at": snap.get("available_models_checked_at"),
            "available_models": live_ids,
            "candidates": candidate_chat_models,
        }

    @app.get("/api/diagnostics", response_model=None)
    def get_diagnostics(
        x_diagnostics_token: Optional[str] = Header(default=None),
    ) -> dict[str, Any] | JSONResponse:
        denied = _authorize_diagnostics(x_diagnostics_token)
        if denied is not None:
            return denied
        return provider_runtime.get_snapshot(
            settings=cfg,
            storage=db,
            external_integrations=_build_external_integrations_status(),
        )

    @app.post("/api/diagnostics/probe", response_model=None)
    def probe_diagnostics(
        payload: dict[str, Any] = Body(default_factory=dict),
        x_diagnostics_token: Optional[str] = Header(default=None),
    ) -> dict[str, Any] | JSONResponse:
        denied = _authorize_diagnostics(x_diagnostics_token)
        if denied is not None:
            return denied

        models_res = provider_runtime.fetch_live_models(settings=cfg, http_client=groq_http_client)
        completion_res: Optional[dict[str, Any]] = None
        if bool(payload.get("include_completion", False)) and models_res.get("auth_status") == "operational":
            t0 = time.perf_counter()
            try:
                probe_text, used_model = call_groq_chat(
                    settings=cfg,
                    messages=[{"role": "user", "content": "Reply with OK"}],
                    model=str(payload.get("model") or "").strip() or cfg.groq_model,
                    http_client=groq_http_client,
                    temperature=0.0,
                    json_mode=False,
                    max_retries=0,
                    operation="completion_probe",
                    runtime=provider_runtime,
                )
                completion_res = {
                    "ok": True,
                    "model": used_model,
                    "latency_ms": round((time.perf_counter() - t0) * 1000.0, 1),
                    "preview": probe_text.strip()[:32],
                }
            except GroqServiceError as exc:
                completion_res = {
                    "ok": False,
                    "error_type": exc.error_type,
                    "message": exc.message,
                    "status_code": exc.status_code,
                }

        snap = provider_runtime.get_snapshot(
            settings=cfg,
            storage=db,
            external_integrations=_build_external_integrations_status(),
        )
        snap["probe_result"] = {
            "models_check": models_res,
            "completion_check": completion_res,
        }
        return snap

    # ---------- Opt-in Speech-to-Text via Groq Whisper ----------

    @app.post("/api/audio/transcribe", response_model=None)
    async def transcribe_audio(
        request: Request,
        file: UploadFile = File(...),
        model: Optional[str] = Form(default=None),
        language: Optional[str] = Form(default="en"),
        mode: str = Form(default="transcribe"),
    ) -> dict[str, Any] | JSONResponse:
        if not cfg.enable_whisper_transcription:
            return _error_response(
                403,
                "whisper_disabled",
                "Whisper audio transcription is disabled by backend configuration.",
            )
        rl = _check_rate_limit(request, "audio")
        if rl is not None:
            return rl

        raw_audio = await file.read()
        if len(raw_audio) > MAX_AUDIO_UPLOAD_BYTES:
            return _error_response(413, "audio_too_large", "Audio file exceeds the 25 MB Groq Whisper upload limit.")
        try:
            return await run_in_threadpool(
                call_groq_whisper_transcribe,
                settings=cfg,
                audio_bytes=raw_audio,
                filename=file.filename or "recording.webm",
                content_type=file.content_type,
                model=model,
                language=language,
                mode=mode,
                http_client=groq_http_client,
                runtime=provider_runtime,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

    # ---------- SSRF-Hardened Public API Research & Technical Glossary ----------

    @app.get("/api/research/search", response_model=None)
    async def public_research_search(
        request: Request,
        q: str = Query(..., min_length=2, max_length=160),
        providers: Optional[str] = Query(default="crossref,openalex"),
        limit: int = Query(default=5, ge=1, le=10),
    ) -> dict[str, Any] | JSONResponse:
        if not cfg.enable_public_research:
            return _error_response(
                403,
                "public_research_disabled",
                "External public research integrations are disabled by backend configuration.",
            )
        rl = _check_rate_limit(request, "research")
        if rl is not None:
            return rl

        prov_list = [p.strip().lower() for p in (providers or "").split(",") if p.strip()]
        try:
            return await run_in_threadpool(
                search_public_research,
                query=q,
                providers=prov_list,
                limit=limit,
                storage=db,
                http_client=research_http_client,
                enforce_arxiv_delay=(research_http_client is None),
            )
        except ValueError as exc:
            return _error_response(400, "invalid_research_query", str(exc))

    @app.get("/api/glossary/define", response_model=None)
    async def glossary_define(
        request: Request,
        term: str = Query(..., min_length=1, max_length=80),
        doc_id: Optional[str] = Query(default=None),
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> dict[str, Any] | JSONResponse:
        rl = _check_rate_limit(request, "glossary")
        if rl is not None:
            return rl

        ws = _ws(x_workspace_id)
        target_doc = (
            note_store.get_document(doc_id, workspace_id=ws)
            if doc_id
            else note_store.get_active_metadata(include_passages=True, workspace_id=ws)
        )
        passages = target_doc.passages if target_doc else []
        try:
            return await run_in_threadpool(
                lookup_glossary_term,
                term=term,
                passages=passages,
                enable_dictionary_api=cfg.enable_public_research,
                storage=db,
                http_client=research_http_client,
            )
        except ValueError as exc:
            return _error_response(400, "invalid_glossary_term", str(exc))

    # ---------- Additive Authentication & Student Ownership Isolation Routes ----------

    def _client_key(request: Request, suffix: str = "") -> str:
        host = request.client.host if request.client else "local"
        return f"{host}:{suffix}".strip(":")

    @app.get("/api/auth/me", response_model=None)
    def auth_me(request: Request) -> dict[str, Any] | JSONResponse:
        try:
            sess = auth.validate_session(request, enforce_csrf_on_mutation=False)
        except AuthError:
            sess = None
        return {
            "authenticated": sess is not None,
            "user": sess["user"] if sess else None,
            "csrf_token": sess["csrf_token"] if sess else None,
            "expires_at": sess["expires_at"] if sess else None,
            "auth_required": auth.auth_required,
            "demo_login_enabled": auth.allow_demo_login,
            "demo_accounts": auth.list_demo_accounts(),
        }

    @app.post("/api/auth/register", response_model=None)
    def auth_register(request: Request, response: Response, payload: RegisterRequest) -> dict[str, Any] | JSONResponse:
        try:
            auth.check_auth_rate_limit(_client_key(request, f"reg:{payload.email.strip().lower()}"))
            user = auth.register_user(
                email=payload.email,
                password=payload.password,
                display_name=payload.display_name,
            )
            sess = auth.create_session(user["user_id"])
            auth.set_session_cookies(response, sess)
            return {
                "authenticated": True,
                "user": user,
                "csrf_token": sess["csrf_token"],
                "expires_at": sess["expires_at"],
            }
        except AuthError as exc:
            return auth_error_response(exc)

    @app.post("/api/auth/login", response_model=None)
    def auth_login(request: Request, response: Response, payload: LoginRequest) -> dict[str, Any] | JSONResponse:
        try:
            auth.check_auth_rate_limit(_client_key(request, f"login:{payload.email.strip().lower()}"))
            user = auth.authenticate_password(email=payload.email, password=payload.password)
            sess = auth.create_session(user["user_id"])
            auth.set_session_cookies(response, sess)
            return {
                "authenticated": True,
                "user": user,
                "csrf_token": sess["csrf_token"],
                "expires_at": sess["expires_at"],
            }
        except AuthError as exc:
            return auth_error_response(exc)

    @app.post("/api/auth/demo", response_model=None)
    def auth_demo_login(request: Request, response: Response, payload: DemoLoginRequest) -> dict[str, Any] | JSONResponse:
        try:
            auth.check_auth_rate_limit(_client_key(request, "demo"))
            user = auth.authenticate_demo(email=payload.email)
            sess = auth.create_session(user["user_id"])
            auth.set_session_cookies(response, sess)
            return {
                "authenticated": True,
                "user": user,
                "csrf_token": sess["csrf_token"],
                "expires_at": sess["expires_at"],
            }
        except AuthError as exc:
            return auth_error_response(exc)

    @app.post("/api/auth/logout", response_model=None)
    def auth_logout(request: Request, response: Response) -> dict[str, Any] | JSONResponse:
        try:
            sess = auth.validate_session(request, enforce_csrf_on_mutation=True)
            if sess is not None:
                auth.revoke_session(request)
        except AuthError as exc:
            # Expired or missing session still clears cookies cleanly; reject only bad CSRF on live session.
            if exc.error_type == "csrf_failed":
                return auth_error_response(exc)
        auth.clear_session_cookies(response)
        return {"authenticated": False, "user": None}

    @app.post("/api/auth/claim-workspace", response_model=None)
    def auth_claim_workspace(request: Request, payload: ClaimWorkspaceRequest) -> dict[str, Any] | JSONResponse:
        try:
            sess = auth.validate_session(request, enforce_csrf_on_mutation=True)
            if sess is None:
                return _error_response(401, "authentication_required", "Sign in before claiming a local workspace.")
            clean_ws = validate_workspace_id(payload.workspace_id)
            claimed = auth.claim_workspace(user_id=sess["user"]["user_id"], workspace_id=clean_ws)
            return {
                "workspace_id": claimed,
                "owner_user_id": sess["user"]["user_id"],
                "owned_workspaces": auth.list_user_workspaces(sess["user"]["user_id"]),
            }
        except AuthError as exc:
            return auth_error_response(exc)

    # ---------- Progressive Batched Generation Jobs (v8.0) ----------

    @app.post("/api/generation/jobs", response_model=GenerationJobStatus)
    def start_generation_job(
        payload: GenerationJobCreateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> GenerationJobStatus | JSONResponse:
        ws = _ws(x_workspace_id)
        if payload.target == "flashcards":
            req = payload.flashcards or FlashcardGenerateRequest()
            try:
                primary_doc, _valid_docs, hits = _retrieve_for_tool(ws, req.topic, req.doc_ids, top_k=12)
            except NoActiveDocumentError as exc:
                return _error_response(400, "no_document", str(exc))

            job_id, cancel_ev = job_manager.register_job(
                workspace_id=ws,
                target="flashcards",
                requested_count=req.count,
                batch_limit=MAX_FLASHCARD_BATCH,
            )
            existing_fronts = [c.front for c in db.list_flashcards(ws)] if req.append_to_deck else []

            def _run_fc_job() -> None:
                try:
                    cards, meta = generate_flashcards_batched(
                        settings=cfg,
                        doc_id=primary_doc.doc_id,
                        topic=req.topic,
                        count=req.count,
                        language=req.language,
                        retrieved=hits,
                        card_style=req.card_style,
                        difficulty=req.difficulty,
                        include_hints=req.include_hints,
                        include_examples=req.include_examples,
                        include_explanations=req.include_explanations,
                        include_citations=req.include_citations,
                        focus_sections=req.focus_sections,
                        existing_fronts=existing_fronts,
                        model=req.model,
                        http_client=groq_http_client,
                        cancel_event=cancel_ev,
                        on_progress=lambda partial, done_b, tot_b: job_manager.update_job(
                            job_id,
                            generated_count=len(partial),
                            batches_completed=done_b,
                            batches_total=tot_b,
                            items=[c.model_dump() for c in partial],
                        ),
                    )
                    if cards:
                        db.save_flashcards(ws, cards)
                        db.record_event(
                            event_id=f"evt_{uuid.uuid4().hex[:10]}",
                            workspace_id=ws,
                            event_type="flashcards_generated",
                            topic=req.topic,
                        )
                    job_manager.update_job(
                        job_id,
                        status=meta["status"],
                        generated_count=len(cards),
                        batches_completed=meta["batches_completed"],
                        batches_total=meta["batches_total"],
                        warning_message=meta.get("warning_message"),
                        items=[c.model_dump() for c in cards],
                    )
                except GroqServiceError as exc:
                    job_manager.update_job(
                        job_id,
                        status="failed",
                        warning_message=exc.message,
                    )
                except Exception as exc:
                    job_manager.update_job(
                        job_id,
                        status="failed",
                        warning_message=str(exc),
                    )

            threading.Thread(target=_run_fc_job, daemon=True).start()
            return job_manager.get_job(ws, job_id)  # type: ignore[return-value]

        req_q = payload.quiz or QuizGenerateRequest()
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, req_q.topic, req_q.doc_ids, top_k=12)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        job_id, cancel_ev = job_manager.register_job(
            workspace_id=ws,
            target="quiz",
            requested_count=req_q.question_count,
            batch_limit=MAX_QUIZ_BATCH,
        )
        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]

        def _run_quiz_job() -> None:
            try:
                quiz_id, full_qs, pub_qs, meta = generate_quiz_batched(
                    settings=cfg,
                    topic=req_q.topic,
                    doc_ids=used_doc_ids,
                    question_count=req_q.question_count,
                    difficulty=req_q.difficulty,
                    question_types=req_q.question_types,
                    language=req_q.language,
                    retrieved=hits,
                    include_explanations=req_q.include_explanations,
                    include_citations=req_q.include_citations,
                    focus_sections=req_q.focus_sections,
                    model=req_q.model,
                    http_client=groq_http_client,
                    cancel_event=cancel_ev,
                    on_progress=lambda partial_full, done_b, tot_b: job_manager.update_job(
                        job_id,
                        generated_count=len(partial_full),
                        batches_completed=done_b,
                        batches_total=tot_b,
                    ),
                )
                if full_qs:
                    db.save_quiz(
                        quiz_id=quiz_id,
                        workspace_id=ws,
                        topic=req_q.topic,
                        difficulty=req_q.difficulty,
                        doc_ids=used_doc_ids,
                        questions=[q.model_dump() for q in full_qs],
                    )
                job_manager.update_job(
                    job_id,
                    status=meta["status"],
                    generated_count=len(full_qs),
                    batches_completed=meta["batches_completed"],
                    batches_total=meta["batches_total"],
                    warning_message=meta.get("warning_message"),
                    items=[q.model_dump() for q in pub_qs],
                    quiz_id=quiz_id if full_qs else None,
                    quiz_meta={
                        "quiz_id": quiz_id,
                        "topic": req_q.topic,
                        "difficulty": req_q.difficulty,
                        "doc_ids": used_doc_ids,
                        "mode": req_q.mode,
                        "time_limit_minutes": req_q.time_limit_minutes,
                    },
                )
            except GroqServiceError as exc:
                job_manager.update_job(job_id, status="failed", warning_message=exc.message)
            except Exception as exc:
                job_manager.update_job(job_id, status="failed", warning_message=str(exc))

        threading.Thread(target=_run_quiz_job, daemon=True).start()
        return job_manager.get_job(ws, job_id)  # type: ignore[return-value]

    @app.get("/api/generation/jobs/{job_id}", response_model=GenerationJobStatus)
    def get_generation_job(
        job_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> GenerationJobStatus | JSONResponse:
        job = job_manager.get_job(_ws(x_workspace_id), job_id)
        if job is None:
            return _error_response(404, "job_not_found", "Generation job not found.")
        return job

    @app.post("/api/generation/jobs/{job_id}/cancel", response_model=GenerationJobStatus)
    def cancel_generation_job(
        job_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> GenerationJobStatus | JSONResponse:
        job = job_manager.cancel_job(_ws(x_workspace_id), job_id)
        if job is None:
            return _error_response(404, "job_not_found", "Generation job not found.")
        return job

    # ---------- OMEGA V6.0: Synchronized Lessons, Visual Specs, Exam Coach, Podcast & Voice Telemetry ----------

    @app.post("/api/lessons/generate", response_model=StructuredLessonResponse)
    def create_structured_lesson(
        request: Request,
        payload: LessonGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> StructuredLessonResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=10)
        except NoActiveDocumentError:
            valid_docs = []
            hits = []
            primary_doc = None
        filenames = [d.filename for d in valid_docs] or ([primary_doc.filename] if primary_doc else [])
        lesson = generate_structured_lesson(
            settings=cfg,
            topic=payload.topic,
            visual_hint=payload.visual_hint,
            language=payload.language,
            difficulty=payload.difficulty,
            retrieved=hits,
            filenames=filenames,
            model=payload.model,
            http_client=groq_http_client,
        )
        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="visual_lesson_generated",
            topic=payload.topic,
            metadata={"visual_type": lesson.visual_type, "steps": len(lesson.steps)},
        )
        return lesson

    @app.post("/api/visual/generate", response_model=VisualSpecResponse)
    def create_visual_explanation(
        request: Request,
        payload: VisualGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> VisualSpecResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            _primary_doc, _valid_docs, hits = _retrieve_for_tool(ws, payload.question, payload.doc_ids, top_k=8)
        except NoActiveDocumentError:
            hits = []
        return generate_visual_explanation(
            settings=cfg,
            question=payload.question,
            answer_text=payload.answer_text,
            retrieved=hits,
            preferred_type=payload.preferred_type,
            language=payload.language,
            model=payload.model,
            http_client=groq_http_client,
        )

    @app.post("/api/exam-coach", response_model=ExamCoachResponse)
    def run_exam_coach(
        request: Request,
        payload: ExamCoachRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> ExamCoachResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            _primary_doc, _valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=10)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))
        try:
            return generate_exam_coach(
                settings=cfg,
                topic=payload.topic,
                coach_mode=payload.coach_mode,
                question_prompt=payload.question_prompt,
                student_answer=payload.student_answer,
                language=payload.language,
                retrieved=hits,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

    @app.post("/api/podcast/generate", response_model=PodcastResponse)
    def create_podcast_script(
        request: Request,
        payload: PodcastGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> PodcastResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            _primary_doc, _valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=10)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))
        try:
            return generate_podcast_script(
                settings=cfg,
                topic=payload.topic,
                style=payload.style,
                duration_minutes=payload.duration_minutes,
                language=payload.language,
                retrieved=hits,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

    @app.post("/api/tutor/session-event", response_model=None)
    def record_tutor_session_event(
        payload: TutorSessionEventRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> dict[str, Any]:
        ws = _ws(x_workspace_id)
        eid = f"evt_{uuid.uuid4().hex[:10]}"
        db.record_event(
            event_id=eid,
            workspace_id=ws,
            event_type="voice_tutor_session",
            topic=payload.topic,
            score=float(payload.turns_count),
            metadata={"duration_seconds": payload.duration_seconds, "language": payload.language, "turns_count": payload.turns_count},
        )
        return {"recorded": True, "event_id": eid}

    return app


app = create_app()
