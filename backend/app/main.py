from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import faiss  # noqa: F401  # Load FAISS native DLL before other C-extensions on Windows
import hmac
import json
import os
import threading
import time
import uuid
from contextlib import asynccontextmanager
from contextvars import ContextVar
from types import SimpleNamespace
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
    CompletePasswordResetRequest,
    DemoLoginRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    ValidateResetTokenRequest,
    auth_error_response,
    normalize_email,
)

from .config import Settings, get_groq_api_key, get_settings
from .email_service import EmailDeliveryService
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
    UploadJobStatus,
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
    sanitize_filename,
    validate_upload_content,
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
)
from .fresh_generation import FreshGenerationService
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


class _UploadJobManager:
    """Thread-safe coordinator for non-blocking background PDF/TXT parsing and vector indexing."""

    def __init__(self, *, max_retained_jobs: int = 120) -> None:
        self._lock = threading.Lock()
        self._jobs: dict[str, dict[str, Any]] = {}
        self._max_retained = max(4, int(max_retained_jobs))

    def _prune_locked(self) -> None:
        if len(self._jobs) <= self._max_retained:
            return
        now_mono = time.monotonic()
        removable = [
            jid
            for jid, entry in self._jobs.items()
            if entry["status"].status in ("ready", "failed")
            or (now_mono - float(entry.get("created_at_mono", now_mono))) > 3600.0
        ]
        while len(self._jobs) > self._max_retained and removable:
            self._jobs.pop(removable.pop(0), None)

    def create(self, *, workspace_id: str, filename: str) -> UploadJobStatus:
        job_id = f"upj_{uuid.uuid4().hex[:12]}"
        status = UploadJobStatus(
            job_id=job_id,
            filename=filename,
            status="running",
            stage="queued",
            stage_label="Queued for parsing and vector indexing…",
            progress_pct=5,
        )
        with self._lock:
            self._jobs[job_id] = {
                "workspace_id": workspace_id,
                "created_at_mono": time.monotonic(),
                "status": status,
            }
            self._prune_locked()
        return status

    def update(self, job_id: str, **updates: Any) -> None:
        with self._lock:
            entry = self._jobs.get(job_id)
            if entry is None:
                return
            entry["status"] = entry["status"].model_copy(update=updates)

    def get(self, job_id: str, *, workspace_id: str) -> Optional[UploadJobStatus]:
        with self._lock:
            entry = self._jobs.get(job_id)
            if entry is None or entry.get("workspace_id") != workspace_id:
                return None
            return entry["status"]


def create_app(
    *,
    settings: Optional[Settings] = None,
    store: Optional[ActiveNoteStore] = None,
    groq_http_client: Optional[httpx.Client] = None,
    research_http_client: Optional[httpx.Client] = None,
    storage: Optional[SQLiteStorage] = None,
    auth_service: Optional[AuthService] = None,
    email_service: Optional[EmailDeliveryService] = None,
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
            max_cached_workspaces=cfg.max_cached_workspaces,
        )

    rate_limiter = SlidingWindowRateLimiter(max_requests_per_minute=cfg.rate_limit_rpm)
    auth = auth_service or AuthService(storage=db)
    mailer = email_service or EmailDeliveryService(
        smtp_host=cfg.smtp_host,
        smtp_port=cfg.smtp_port,
        smtp_user=cfg.smtp_user,
        smtp_pass=cfg.smtp_pass,
        smtp_from=cfg.smtp_from,
        smtp_security=cfg.smtp_security,
        app_public_origin=cfg.app_public_origin,
    )
    provider_runtime = ProviderRuntime(
        connect_timeout=cfg.groq_connect_timeout,
        read_timeout=cfg.groq_read_timeout,
        max_concurrency=cfg.groq_max_concurrency,
    )
    job_manager = GenerationJobManager()
    upload_jobs = _UploadJobManager(max_retained_jobs=120)
    gen_executor = ThreadPoolExecutor(
        max_workers=min(12, max(4, cfg.groq_max_concurrency * 2)),
        thread_name_prefix="gen_job",
    )
    # Cap concurrent heavyweight PDF indexing jobs to protect small RAM containers against OOM.
    upload_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="upload_job")
    fresh_service = FreshGenerationService(embedder=embedder)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        try:
            import anyio
            limiter = anyio.to_thread.current_default_thread_limiter()
            if limiter.total_tokens < 64:
                limiter.total_tokens = 64
        except Exception:
            pass
        try:
            auth.prune_expired_tokens()
            db.prune_expired_external_cache()
        except Exception:
            pass
        if isinstance(embedder, SentenceTransformerEmbedder) and os.getenv("SKIP_EMBEDDER_WARMUP", "").strip() != "1":
            def _bg_warmup() -> None:
                try:
                    embedder.warmup()
                except Exception:
                    pass

            threading.Thread(target=_bg_warmup, daemon=True).start()
        yield
        upload_executor.shutdown(wait=False, cancel_futures=True)
        gen_executor.shutdown(wait=False, cancel_futures=True)
        provider_runtime.close()

    app = FastAPI(
        title="Workshop AI — Spatial Intelligence API",
        version="7.0.0",
        lifespan=lifespan,
    )

    # Register HTTP context/auth middleware BEFORE CORSMiddleware so Starlette runs CORSMiddleware
    # outermost and attaches Access-Control-Allow-Origin even on 401/403/500 responses.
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
                    path
                    in (
                        "/api/auth/register",
                        "/api/auth/login",
                        "/api/auth/demo",
                        "/api/auth/me",
                        "/api/auth/logout",
                        "/api/auth/claim-workspace",
                        "/api/auth/forgot-password",
                        "/api/auth/reset-password/validate",
                        "/api/auth/reset-password",
                        "/api/health",
                        "/api/models",
                        "/api/eval/dataset",
                    )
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
        except Exception:
            resp = _error_response(
                500,
                "internal_server_error",
                "An unexpected server error occurred while handling your request. Please retry.",
            )
            resp.headers["X-Request-Id"] = req_id
            return resp
        finally:
            if tok_ws is not None:
                _authorized_workspace_var.reset(tok_ws)
            current_request_id.reset(tok_id)
            current_provider_runtime.reset(tok_rt)
        response.headers["X-Request-Id"] = req_id
        return response

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_origin_regex=r"https://.*\.vercel\.app",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-Id"],
    )

    app.state.settings = cfg
    app.state.note_store = note_store
    app.state.storage = db
    app.state.provider_runtime = provider_runtime
    app.state.auth_service = auth
    app.state.email_service = mailer

    def _ws(x_workspace_id: Optional[str]) -> str:
        scoped = _authorized_workspace_var.get()
        if scoped is not None:
            return scoped
        return validate_workspace_id(x_workspace_id)

    def _extract_client_ip(request: Request) -> str:
        # Preserve distinct end-user IPs behind Vercel/Render reverse proxies.
        for hdr in ("x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"):
            raw = (request.headers.get(hdr) or "").strip()
            if raw:
                first = raw.split(",", 1)[0].strip()[:64]
                if first:
                    return first
        return request.client.host if request.client else "local"

    def _check_rate_limit(request: Request, bucket: str) -> Optional[JSONResponse]:
        ws_actor = _authorized_workspace_var.get()
        actor = f"ws:{ws_actor}" if ws_actor else _extract_client_ip(request)
        try:
            rate_limiter.check(f"{actor}:{bucket}")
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
        ws = _ws(x_workspace_id)
        doc = note_store.get_document(doc_id, workspace_id=ws)
        if doc is None:
            return _error_response(404, "document_not_found", "Document not found.")
        asked = db.list_recent_user_questions(ws, doc_id=doc.doc_id, limit=30)
        suggestions = generate_document_starter_questions(doc.passages, doc.filename, asked_questions=asked)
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

    async def _read_validated_upload(file: UploadFile) -> tuple[str, bytes] | JSONResponse:
        filename = (file.filename or "").strip() or "workshop_notes.txt"
        max_upload_bytes = max(1, int(cfg.max_upload_mb)) * 1024 * 1024
        chunks: list[bytes] = []
        total_read = 0
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            total_read += len(chunk)
            if total_read > max_upload_bytes:
                return _error_response(
                    413,
                    "upload_too_large",
                    f"File exceeds the maximum upload size of {cfg.max_upload_mb} MB. Please split or compress your handout.",
                )
            chunks.append(chunk)
        raw_bytes = b"".join(chunks)
        if not raw_bytes:
            return _error_response(
                422,
                "no_readable_text",
                "The uploaded file is empty. Upload a text-based PDF or TXT file, or paste your notes.",
            )
        return filename, raw_bytes

    def _map_upload_exception(exc: Exception) -> JSONResponse:
        if isinstance(exc, UploadTooLargeError):
            return _error_response(413, "upload_too_large", str(exc))
        if isinstance(exc, InvalidUploadContentError):
            return _error_response(400, "invalid_file_content", str(exc))
        if isinstance(exc, UnsupportedFileTypeError):
            return _error_response(400, "unsupported_file", str(exc))
        if isinstance(exc, NoReadableTextError):
            return _error_response(422, "no_readable_text", str(exc))
        if isinstance(exc, DocumentParseError):
            return _error_response(422, "document_parse_error", str(exc))
        return _error_response(
            500,
            "indexing_error",
            f"Failed to index the uploaded notes ({exc}). Previous notes, if any, remain active.",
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

        parsed = await _read_validated_upload(file)
        if isinstance(parsed, JSONResponse):
            return parsed
        filename, raw_bytes = parsed

        try:
            return await run_in_threadpool(
                note_store.replace_with_file,
                filename=filename,
                raw_bytes=raw_bytes,
                workspace_id=_ws(x_workspace_id),
            )
        except Exception as exc:
            return _map_upload_exception(exc)

    @app.post("/api/upload/jobs", status_code=202, response_model=UploadJobStatus)
    async def start_upload_job(
        request: Request,
        file: UploadFile = File(...),
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> UploadJobStatus | JSONResponse:
        rl = _check_rate_limit(request, "upload")
        if rl is not None:
            return rl

        parsed = await _read_validated_upload(file)
        if isinstance(parsed, JSONResponse):
            return parsed
        raw_filename, raw_bytes = parsed
        safe_name = sanitize_filename(raw_filename, fallback="workshop_notes.txt")
        max_upload_bytes = max(1, int(cfg.max_upload_mb)) * 1024 * 1024
        try:
            validate_upload_content(safe_name, raw_bytes, max_upload_bytes)
            lower_name = safe_name.lower().strip()
            if not (lower_name.endswith(".pdf") or lower_name.endswith(".txt")):
                raise UnsupportedFileTypeError(
                    "Only text-based PDF (.pdf) and plain text (.txt) files are supported. You can also paste your notes directly."
                )
        except Exception as exc:
            return _map_upload_exception(exc)

        ws = _ws(x_workspace_id)
        job = upload_jobs.create(workspace_id=ws, filename=safe_name)

        def _worker() -> None:
            def _on_stage(stage: str, done: int, total: int) -> None:
                if stage == "parsing":
                    upload_jobs.update(
                        job.job_id,
                        stage="parsing",
                        stage_label=f"Extracting text passages from {safe_name}…",
                        progress_pct=12,
                    )
                elif stage == "indexing":
                    pct = 18 + int((done / max(1, total)) * 72) if total > 0 else 20
                    upload_jobs.update(
                        job.job_id,
                        stage="indexing",
                        stage_label=(
                            f"Indexing passages ({done}/{total}) into FAISS & BM25…"
                            if total > 0
                            else "Building semantic vector index…"
                        ),
                        progress_pct=min(92, pct),
                        processed_passages=done,
                        total_passages=total,
                    )
                elif stage == "saving":
                    upload_jobs.update(
                        job.job_id,
                        stage="saving",
                        stage_label="Finalizing document index…",
                        progress_pct=96,
                        processed_passages=done,
                        total_passages=total,
                    )

            try:
                doc_meta = note_store.replace_with_file(
                    filename=raw_filename,
                    raw_bytes=raw_bytes,
                    workspace_id=ws,
                    stage_callback=_on_stage,
                )
                upload_jobs.update(
                    job.job_id,
                    status="ready",
                    stage="ready",
                    stage_label=f"Indexed {doc_meta.passage_count} passages cleanly.",
                    progress_pct=100,
                    processed_passages=doc_meta.passage_count,
                    total_passages=doc_meta.passage_count,
                    document=doc_meta,
                )
            except Exception as exc:
                err_resp = _map_upload_exception(exc)
                try:
                    err_body = json.loads(err_resp.body.decode("utf-8"))
                except Exception:
                    err_body = {}
                upload_jobs.update(
                    job.job_id,
                    status="failed",
                    stage="failed",
                    stage_label="Upload failed.",
                    error_type=err_resp.headers.get("X-Error-Type") or err_body.get("error_type") or "indexing_error",
                    message=err_body.get("message") or str(exc),
                )

        upload_executor.submit(_worker)
        return job

    @app.get("/api/upload/jobs/{job_id}", response_model=UploadJobStatus)
    def get_upload_job_status(
        job_id: str,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> UploadJobStatus | JSONResponse:
        status_obj = upload_jobs.get(job_id, workspace_id=_ws(x_workspace_id))
        if status_obj is None:
            return _error_response(404, "upload_job_not_found", "Upload indexing job was not found.")
        return status_obj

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
        request: Request,
        payload: RecoveryRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> RecoverySessionResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=12)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
        hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "recovery", doc_ids=used_doc_ids)
        diverse_hits = fresh_service.select_diverse_passages(
            hits, used_passage_counts=p_counts, seed_text=f"{ws}:recovery:{payload.topic}:{len(hist_stems)}", keep_count=8
        )
        fresh_dir = fresh_service.build_fresh_directive(
            module="recovery",
            excluded_stems=hist_stems,
            recommended_angles=fresh_service.suggest_next_angles(fresh_service._prepare_history_entries(hist_stems), count=3),
            underused_sections=[p.location_label for p, _ in diverse_hits[:5]],
        )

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
                    retrieved=diverse_hits,
                    doc_ids=used_doc_ids,
                    filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                    target_steps=payload.target_steps,
                    depth=payload.depth,
                    practice_count=payload.practice_count,
                    difficulty=payload.difficulty,
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_directive=fresh_dir,
                    temperature_override=0.28,
                )
            else:
                plan = generate_recovery_plan(
                    settings=cfg,
                    topic=payload.topic,
                    knowledge_level=payload.knowledge_level,
                    duration_minutes=payload.duration_minutes,
                    language=payload.language,
                    objective=payload.objective,
                    retrieved=diverse_hits,
                    doc_ids=used_doc_ids,
                    filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_directive=fresh_dir,
                    temperature_override=0.28,
                )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        fresh_service.record_history_event(
            db,
            ws,
            "recovery",
            topic=plan.topic,
            doc_ids=plan.doc_ids,
            stems=[st.title for st in plan.steps] + [st.checkpoint_question or "" for st in plan.steps],
            passage_ids=[pid for st in plan.steps for pid in st.cited_passage_ids],
        )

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
        request: Request,
        payload: QuizGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> QuizGenerateResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=14)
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
            hist_prompts, p_counts = fresh_service.load_workspace_history(db, ws, "quiz", doc_ids=used_doc_ids)

            if use_batched_quiz:
                diverse_hits = fresh_service.select_diverse_passages(
                    hits, used_passage_counts=p_counts, seed_text=f"{ws}:quiz_b:{payload.topic}:{len(hist_prompts)}", keep_count=12
                )
                quiz_id, questions, public_questions, quiz_meta = generate_quiz_batched(
                    settings=cfg,
                    topic=payload.topic,
                    doc_ids=used_doc_ids,
                    question_count=payload.question_count,
                    difficulty=payload.difficulty,
                    question_types=payload.question_types,
                    language=payload.language,
                    retrieved=diverse_hits,
                    include_explanations=payload.include_explanations,
                    include_citations=payload.include_citations,
                    focus_sections=payload.focus_sections,
                    existing_prompts=hist_prompts,
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_service=fresh_service,
                )
                if questions:
                    fresh_service.record_history_event(
                        db,
                        ws,
                        "quiz",
                        topic=payload.topic,
                        doc_ids=used_doc_ids,
                        stems=[q.prompt for q in questions],
                        passage_ids=[pid for q in questions for pid in q.cited_passage_ids],
                    )
            else:
                def _gen_quiz_batch(ask_count, directive, div_hits, _r_idx, temp):
                    _qid, qs, pubs = generate_quiz(
                        settings=cfg,
                        topic=payload.topic,
                        difficulty=payload.difficulty,
                        question_count=ask_count,
                        question_types=payload.question_types,
                        language=payload.language,
                        retrieved=div_hits,
                        model=payload.model,
                        http_client=groq_http_client,
                        fresh_directive=directive,
                        temperature_override=temp,
                    )
                    return list(zip(qs, pubs))

                fresh_res = fresh_service.run_bounded_generation(
                    workspace_id=ws,
                    module="quiz",
                    topic=payload.topic,
                    doc_ids=used_doc_ids,
                    requested_count=payload.question_count,
                    retrieved=hits,
                    generate_batch_fn=_gen_quiz_batch,
                    text_fn=lambda pair: pair[0].prompt,
                    type_fn=lambda pair: pair[0].question_type,
                    passage_ids_fn=lambda pair: pair[0].cited_passage_ids,
                    db=db,
                    embedder=embedder,
                    max_rounds=3,
                )
                quiz_id = f"quiz_{uuid.uuid4().hex[:10]}"
                questions = []
                public_questions = []
                for idx, (full_q, pub_q) in enumerate(fresh_res.items, start=1):
                    new_qid = f"q_{idx}"
                    questions.append(full_q.model_copy(update={"question_id": new_qid}))
                    public_questions.append(pub_q.model_copy(update={"question_id": new_qid}))
                quiz_meta = {
                    "requested_count": payload.question_count,
                    "generated_count": len(questions),
                    "status": "partial" if fresh_res.partial_warning else "completed",
                    "warning_message": fresh_res.partial_warning,
                }
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        if questions:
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
        request: Request,
        payload: TutorRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> TutorResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.question, payload.doc_ids, top_k=8)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
        hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "tutor", doc_ids=used_doc_ids)
        diverse_hits = fresh_service.select_diverse_passages(
            hits, used_passage_counts=p_counts, seed_text=f"{ws}:tutor:{payload.question}:{len(hist_stems)}", keep_count=6
        )
        fresh_dir = fresh_service.build_fresh_directive(
            module="tutor",
            excluded_stems=hist_stems,
            recommended_angles=fresh_service.suggest_next_angles(fresh_service._prepare_history_entries(hist_stems), count=2),
        )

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
                    retrieved=diverse_hits,
                    history=payload.history,
                    example_count=payload.example_count,
                    practice_count=payload.practice_count,
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_directive=fresh_dir,
                    temperature_override=0.3,
                )
            else:
                resp = generate_tutor_response(
                    settings=cfg,
                    question=payload.question,
                    mode=payload.mode,
                    language=payload.language,
                    retrieved=diverse_hits,
                    history=[{"role": h.role, "content": h.content} for h in payload.history],
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_directive=fresh_dir,
                    temperature_override=0.3,
                )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        fresh_service.record_history_event(
            db,
            ws,
            "tutor",
            topic=payload.question[:80],
            doc_ids=used_doc_ids,
            stems=[f"{payload.question} | {resp.answer[:120]}"],
            passage_ids=[c.passage_id for c in resp.citations],
        )
        db.record_event(
            event_id=f"evt_{uuid.uuid4().hex[:10]}",
            workspace_id=ws,
            event_type="tutor_session",
            topic=payload.mode,
        )
        return resp

    @app.post("/api/flashcards/generate", response_model=list[FlashcardItem])
    def create_flashcards(
        request: Request,
        response: Response,
        payload: FlashcardGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> list[FlashcardItem] | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=14)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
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
                hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "flashcards", doc_ids=used_doc_ids)
                combined_existing = list(dict.fromkeys(existing_fronts + (hist_stems if payload.append_to_deck else [])))
                diverse_hits = fresh_service.select_diverse_passages(
                    hits, used_passage_counts=p_counts, seed_text=f"{ws}:fc_b:{payload.topic}:{len(combined_existing)}", keep_count=12
                )
                cards, fc_meta = generate_flashcards_batched(
                    settings=cfg,
                    doc_id=primary_doc.doc_id,
                    topic=payload.topic,
                    count=payload.count,
                    language=payload.language,
                    retrieved=diverse_hits,
                    card_style=payload.card_style,
                    difficulty=payload.difficulty,
                    include_hints=payload.include_hints,
                    include_examples=payload.include_examples,
                    include_explanations=payload.include_explanations,
                    include_citations=payload.include_citations,
                    focus_sections=payload.focus_sections,
                    existing_fronts=combined_existing,
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_service=fresh_service,
                )
                response.headers["X-Requested-Count"] = str(fc_meta["requested_count"])
                response.headers["X-Generated-Count"] = str(fc_meta["generated_count"])
                response.headers["X-Generation-Status"] = str(fc_meta["status"])
                if fc_meta.get("warning_message"):
                    response.headers["X-Partial-Warning"] = str(fc_meta["warning_message"])
                if cards:
                    fresh_service.record_history_event(
                        db,
                        ws,
                        "flashcards",
                        topic=payload.topic,
                        doc_ids=used_doc_ids,
                        stems=[c.front for c in cards],
                        passage_ids=[cit.passage_id for c in cards for cit in c.citations],
                    )
            else:
                def _gen_fc_batch(ask_count, directive, div_hits, _r_idx, temp):
                    return generate_flashcards(
                        settings=cfg,
                        doc_id=primary_doc.doc_id,
                        topic=payload.topic,
                        count=ask_count,
                        language=payload.language,
                        retrieved=div_hits,
                        model=payload.model,
                        http_client=groq_http_client,
                        fresh_directive=directive,
                        temperature_override=temp,
                    )

                fresh_res = fresh_service.run_bounded_generation(
                    workspace_id=ws,
                    module="flashcards",
                    topic=payload.topic,
                    doc_ids=used_doc_ids,
                    requested_count=payload.count,
                    retrieved=hits,
                    generate_batch_fn=_gen_fc_batch,
                    text_fn=lambda c: c.front,
                    type_fn=lambda c: c.card_style or payload.card_style,
                    passage_ids_fn=lambda c: [cit.passage_id for cit in c.citations],
                    db=db if payload.append_to_deck else None,
                    embedder=embedder,
                    max_rounds=3,
                )
                cards = fresh_res.items
                response.headers["X-Requested-Count"] = str(payload.count)
                response.headers["X-Generated-Count"] = str(len(cards))
                response.headers["X-Generation-Status"] = "partial" if fresh_res.partial_warning else "completed"
                if fresh_res.partial_warning:
                    response.headers["X-Partial-Warning"] = fresh_res.partial_warning
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        if cards:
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
        request: Request,
        payload: MindMapGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> MindMapResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=12)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
        hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "mindmap", doc_ids=used_doc_ids)
        hist_entries = fresh_service._prepare_history_entries(hist_stems)

        try:
            best_map = None
            temps = (0.28, 0.52)
            for round_idx, temp in enumerate(temps):
                diverse_hits = fresh_service.select_diverse_passages(
                    hits,
                    used_passage_counts=p_counts,
                    seed_text=f"{ws}:mindmap:{payload.topic}:{len(hist_stems)}:{round_idx}",
                    keep_count=10,
                )
                fresh_dir = fresh_service.build_fresh_directive(
                    module="mindmap",
                    excluded_stems=hist_stems,
                    recommended_angles=fresh_service.suggest_next_angles(hist_entries, count=3),
                    underused_sections=[p.location_label for p, _ in diverse_hits[:5]],
                    round_idx=round_idx,
                )
                if payload.concept_count != 10 or payload.depth != "overview":
                    cand_map = generate_custom_mind_map(
                        settings=cfg,
                        topic=payload.topic,
                        doc_ids=used_doc_ids,
                        retrieved=diverse_hits,
                        concept_count=payload.concept_count,
                        depth=payload.depth,
                        model=payload.model,
                        http_client=groq_http_client,
                        fresh_directive=fresh_dir,
                        temperature_override=temp,
                    )
                else:
                    cand_map = generate_mind_map(
                        settings=cfg,
                        topic=payload.topic,
                        doc_ids=used_doc_ids,
                        retrieved=diverse_hits,
                        model=payload.model,
                        http_client=groq_http_client,
                        fresh_directive=fresh_dir,
                        temperature_override=temp,
                    )
                best_map = cand_map
                if not hist_entries:
                    break
                unique_nodes, _ = fresh_service.filter_unique_candidates(
                    cand_map.nodes,
                    text_fn=lambda n: f"{n.label} {n.summary}",
                    history_texts=hist_stems,
                    module="mindmap",
                    embedder=embedder,
                )
                if len(unique_nodes) >= max(2, len(cand_map.nodes) // 2) or len(hits) <= 1:
                    break
                hist_stems = hist_stems + [n.label for n in cand_map.nodes[:8]]

            if best_map is not None:
                fresh_service.record_history_event(
                    db,
                    ws,
                    "mindmap",
                    topic=payload.topic,
                    doc_ids=used_doc_ids,
                    stems=[n.label for n in best_map.nodes],
                    passage_ids=[cit.passage_id for n in best_map.nodes for cit in n.citations],
                )
            return best_map  # type: ignore[return-value]
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

    @app.post("/api/study-notes", response_model=StudyNotesResponse)
    def create_study_notes(
        request: Request,
        payload: StudyNotesGenerateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> StudyNotesResponse | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
        ws = _ws(x_workspace_id)
        try:
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=14)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))

        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
        hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "study_notes", doc_ids=used_doc_ids)
        diverse_hits = fresh_service.select_diverse_passages(
            hits, used_passage_counts=p_counts, seed_text=f"{ws}:notes:{payload.topic}:{len(hist_stems)}", keep_count=10
        )
        fresh_dir = fresh_service.build_fresh_directive(
            module="study_notes",
            excluded_stems=hist_stems,
            recommended_angles=fresh_service.suggest_next_angles(fresh_service._prepare_history_entries(hist_stems), count=3),
            underused_sections=[p.location_label for p, _ in diverse_hits[:5]],
        )

        try:
            if (
                payload.detail_level != "standard"
                or payload.format_style != "structured"
                or not payload.include_examples
                or not payload.include_glossary
                or bool(payload.focus_sections)
            ):
                notes = generate_custom_study_notes(
                    settings=cfg,
                    topic=payload.topic,
                    doc_ids=used_doc_ids,
                    filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                    language=payload.language,
                    retrieved=diverse_hits,
                    detail_level=payload.detail_level,
                    format_style=payload.format_style,
                    include_examples=payload.include_examples,
                    include_glossary=payload.include_glossary,
                    focus_sections=payload.focus_sections,
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_directive=fresh_dir,
                    temperature_override=0.3,
                )
            else:
                notes = generate_study_notes(
                    settings=cfg,
                    topic=payload.topic,
                    doc_ids=used_doc_ids,
                    filenames=[d.filename for d in valid_docs] or [primary_doc.filename],
                    language=payload.language,
                    retrieved=diverse_hits,
                    model=payload.model,
                    http_client=groq_http_client,
                    fresh_directive=fresh_dir,
                    temperature_override=0.3,
                )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        fresh_service.record_history_event(
            db,
            ws,
            "study_notes",
            topic=payload.topic,
            doc_ids=used_doc_ids,
            stems=[str(d.get("term") or "") for d in notes.definitions] + [str(f.get("question") or "") for f in notes.faqs],
            passage_ids=[c.passage_id for c in notes.citations],
        )
        return notes

    # ---------- Learning Analytics ----------

    @app.get("/api/analytics", response_model=AnalyticsSummary)
    def get_analytics(x_workspace_id: Optional[str] = Header(default=None)) -> AnalyticsSummary:
        ws = _ws(x_workspace_id)
        docs = note_store.list_documents(workspace_id=ws, include_passages=False)
        passages_count = sum(d.passage_count for d in docs)
        convs = db.list_conversations(ws)
        recoveries = db.list_recovery_sessions(ws)
        attempts = db.list_quiz_attempts(ws)
        cards_total, cards_reviewed = db.get_flashcard_counts(ws)

        # Transparent calculation from actual student activity only (never fabricated).
        total_steps = sum(len(r.get("steps", [])) for r in recoveries)
        done_steps = sum(len(r.get("completed_steps", [])) for r in recoveries)
        rec_pct = round((done_steps / total_steps) * 100.0, 1) if total_steps > 0 else 0.0

        avg_quiz = (
            round(sum(a["score_pct"] for a in attempts) / len(attempts), 1)
            if attempts
            else None
        )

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
        if cards_total and cards_reviewed < cards_total:
            unreviewed = cards_total - cards_reviewed
            recommendations.append(
                f"You have {unreviewed} unreviewed flashcard(s) waiting in spaced repetition."
            )
            adaptive_actions.append(
                {
                    "rule_id": "unreviewed_flashcards",
                    "priority": "medium",
                    "action": f"Review {unreviewed} pending SM-2 flashcard(s)",
                    "reason": f"Triggered because {unreviewed} of {cards_total} flashcards have 0 completed reviews.",
                    "target_view": "flashcards",
                }
            )

        events = db.list_study_events(ws, limit=300, include_metadata=False)
        omega_cards = [SimpleNamespace(repetitions=1 if i < cards_reviewed else 0) for i in range(cards_total)]
        omega_metrics = compute_omega_analytics_metrics(
            recoveries=recoveries,
            attempts=attempts,
            topic_perf=topic_perf,
            cards=omega_cards,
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
            flashcards_total=cards_total,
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

        audio_chunks: list[bytes] = []
        audio_total = 0
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            audio_total += len(chunk)
            if audio_total > MAX_AUDIO_UPLOAD_BYTES:
                return _error_response(413, "audio_too_large", "Audio file exceeds the 25 MB Groq Whisper upload limit.")
            audio_chunks.append(chunk)
        raw_audio = b"".join(audio_chunks)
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
        host = _extract_client_ip(request)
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
            "password_reset_available": bool(auth.password_reset_schema_ready and mailer.is_configured()),
        }

    @app.post("/api/auth/register", response_model=None)
    async def auth_register(request: Request, response: Response, payload: RegisterRequest) -> dict[str, Any] | JSONResponse:
        try:
            auth.check_auth_rate_limit(_client_key(request, f"reg:{payload.email.strip().lower()}"))
            user = await auth.async_register_user(
                email=payload.email,
                password=payload.password,
                display_name=payload.display_name,
            )
            sess = await run_in_threadpool(auth.create_session, user["user_id"])
            auth.set_session_cookies(response, sess)
            return {
                "authenticated": True,
                "user": user,
                "session_token": sess["session_token"],
                "csrf_token": sess["csrf_token"],
                "expires_at": sess["expires_at"],
            }
        except AuthError as exc:
            return auth_error_response(exc)
        except Exception:
            return _error_response(
                500,
                "auth_error",
                "Could not create account right now. Please try again in a moment.",
            )

    @app.post("/api/auth/login", response_model=None)
    async def auth_login(request: Request, response: Response, payload: LoginRequest) -> dict[str, Any] | JSONResponse:
        try:
            auth.check_auth_rate_limit(_client_key(request, f"login:{payload.email.strip().lower()}"))
            user = await auth.async_authenticate_password(email=payload.email, password=payload.password)
            sess = await run_in_threadpool(auth.create_session, user["user_id"])
            auth.set_session_cookies(response, sess)
            return {
                "authenticated": True,
                "user": user,
                "session_token": sess["session_token"],
                "csrf_token": sess["csrf_token"],
                "expires_at": sess["expires_at"],
            }
        except AuthError as exc:
            return auth_error_response(exc)
        except Exception:
            return _error_response(
                500,
                "auth_error",
                "Could not complete sign-in right now. Please try again in a moment.",
            )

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
                "session_token": sess["session_token"],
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

    @app.post("/api/auth/forgot-password", response_model=None)
    def auth_forgot_password(request: Request, payload: ForgotPasswordRequest) -> dict[str, Any] | JSONResponse:
        try:
            clean_email = normalize_email(payload.email)
            auth.check_auth_rate_limit(_client_key(request, "forgot_ip"))
            auth.check_auth_rate_limit(_client_key(request, f"forgot:{clean_email}"))
            return auth.request_password_reset(email=clean_email, email_service=mailer)
        except AuthError as exc:
            return auth_error_response(exc)
        except Exception:
            return _error_response(
                500,
                "auth_error",
                "Could not process password recovery right now. Please try again shortly.",
            )

    @app.post("/api/auth/reset-password/validate", response_model=None)
    def auth_validate_reset_token(
        request: Request,
        payload: ValidateResetTokenRequest,
    ) -> dict[str, Any] | JSONResponse:
        try:
            auth.check_auth_rate_limit(_client_key(request, "reset_val"))
            return auth.validate_password_reset_token(payload.token)
        except AuthError as exc:
            return auth_error_response(exc)
        except Exception:
            return _error_response(
                500,
                "auth_error",
                "Could not validate reset token right now.",
            )

    @app.post("/api/auth/reset-password", response_model=None)
    async def auth_reset_password(
        request: Request,
        response: Response,
        payload: CompletePasswordResetRequest,
    ) -> dict[str, Any] | JSONResponse:
        try:
            auth.check_auth_rate_limit(_client_key(request, "reset_submit"))
            res = await auth.async_complete_password_reset(raw_token=payload.token, new_password=payload.new_password)
            auth.clear_session_cookies(response)
            return res
        except AuthError as exc:
            return auth_error_response(exc)
        except Exception:
            return _error_response(
                500,
                "auth_error",
                "Could not complete password reset right now.",
            )

    # ---------- Progressive Batched Generation Jobs (v8.0) ----------

    @app.post("/api/generation/jobs", response_model=GenerationJobStatus)
    def start_generation_job(
        request: Request,
        payload: GenerationJobCreateRequest,
        x_workspace_id: Optional[str] = Header(default=None),
    ) -> GenerationJobStatus | JSONResponse:
        rl = _check_rate_limit(request, "studio")
        if rl is not None:
            return rl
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
            fc_hist_stems, _fc_p_counts = fresh_service.load_workspace_history(db, ws, "flashcards", doc_ids=req.doc_ids)
            combined_fc_existing = list(dict.fromkeys(existing_fronts + (fc_hist_stems if req.append_to_deck else [])))

            def _run_fc_job() -> None:
                tok_rt = current_provider_runtime.set(provider_runtime)
                tok_id = current_request_id.set(f"job_{job_id}")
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
                        existing_fronts=combined_fc_existing,
                        model=req.model,
                        http_client=groq_http_client,
                        cancel_event=cancel_ev,
                        fresh_service=fresh_service,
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
                        fresh_service.record_history_event(
                            db,
                            ws,
                            "flashcards",
                            topic=req.topic,
                            doc_ids=[primary_doc.doc_id],
                            stems=[c.front for c in cards],
                            passage_ids=[cit.passage_id for c in cards for cit in c.citations],
                        )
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
                finally:
                    current_request_id.reset(tok_id)
                    current_provider_runtime.reset(tok_rt)

            gen_executor.submit(_run_fc_job)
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
        quiz_hist_prompts, _ = fresh_service.load_workspace_history(db, ws, "quiz", doc_ids=used_doc_ids)

        def _run_quiz_job() -> None:
            tok_rt = current_provider_runtime.set(provider_runtime)
            tok_id = current_request_id.set(f"job_{job_id}")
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
                    existing_prompts=quiz_hist_prompts,
                    model=req_q.model,
                    http_client=groq_http_client,
                    cancel_event=cancel_ev,
                    fresh_service=fresh_service,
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
                    fresh_service.record_history_event(
                        db,
                        ws,
                        "quiz",
                        topic=req_q.topic,
                        doc_ids=used_doc_ids,
                        stems=[q.prompt for q in full_qs],
                        passage_ids=[pid for q in full_qs for pid in q.cited_passage_ids],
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
            finally:
                current_request_id.reset(tok_id)
                current_provider_runtime.reset(tok_rt)

        gen_executor.submit(_run_quiz_job)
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
        used_doc_ids = [d.doc_id for d in valid_docs] or ([primary_doc.doc_id] if primary_doc else [])
        hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "lesson", doc_ids=used_doc_ids)
        diverse_hits = fresh_service.select_diverse_passages(
            hits, used_passage_counts=p_counts, seed_text=f"{ws}:lesson:{payload.topic}:{len(hist_stems)}", keep_count=10
        )
        fresh_dir = fresh_service.build_fresh_directive(
            module="lesson",
            excluded_stems=hist_stems,
            recommended_angles=fresh_service.suggest_next_angles(fresh_service._prepare_history_entries(hist_stems), count=3),
            underused_sections=[p.location_label for p, _ in diverse_hits[:5]],
        )
        try:
            lesson = generate_structured_lesson(
                settings=cfg,
                topic=payload.topic,
                visual_hint=payload.visual_hint,
                language=payload.language,
                difficulty=payload.difficulty,
                retrieved=diverse_hits,
                filenames=filenames,
                model=payload.model,
                http_client=groq_http_client,
                fresh_directive=fresh_dir,
                temperature_override=0.28,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)
        fresh_service.record_history_event(
            db,
            ws,
            "lesson",
            topic=payload.topic,
            doc_ids=used_doc_ids,
            stems=[lesson.title] + [s.title for s in lesson.steps] + [str(q.get("question") or "") for q in lesson.interactive_questions],
            passage_ids=[c.passage_id for c in lesson.citations],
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
        try:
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
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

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
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=12)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))
        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
        hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "exam_coach", doc_ids=used_doc_ids)
        diverse_hits = fresh_service.select_diverse_passages(
            hits, used_passage_counts=p_counts, seed_text=f"{ws}:exam:{payload.topic}:{len(hist_stems)}", keep_count=10
        )
        fresh_dir = fresh_service.build_fresh_directive(
            module="exam_coach",
            excluded_stems=hist_stems,
            recommended_angles=fresh_service.suggest_next_angles(fresh_service._prepare_history_entries(hist_stems), count=3),
        )
        try:
            exam_res = generate_exam_coach(
                settings=cfg,
                topic=payload.topic,
                coach_mode=payload.coach_mode,
                question_prompt=payload.question_prompt,
                student_answer=payload.student_answer,
                language=payload.language,
                retrieved=diverse_hits,
                model=payload.model,
                http_client=groq_http_client,
                fresh_directive=fresh_dir,
                temperature_override=0.28,
            )
            fresh_service.record_history_event(
                db,
                ws,
                "exam_coach",
                topic=payload.topic,
                doc_ids=used_doc_ids,
                stems=[str(it.get("question") or "") for it in exam_res.items],
                passage_ids=[c.passage_id for c in exam_res.citations],
            )
            return exam_res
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
            primary_doc, valid_docs, hits = _retrieve_for_tool(ws, payload.topic, payload.doc_ids, top_k=12)
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))
        used_doc_ids = [d.doc_id for d in valid_docs] or [primary_doc.doc_id]
        hist_stems, p_counts = fresh_service.load_workspace_history(db, ws, "podcast", doc_ids=used_doc_ids)
        diverse_hits = fresh_service.select_diverse_passages(
            hits, used_passage_counts=p_counts, seed_text=f"{ws}:pod:{payload.topic}:{len(hist_stems)}", keep_count=10
        )
        fresh_dir = fresh_service.build_fresh_directive(
            module="podcast",
            excluded_stems=hist_stems,
            recommended_angles=fresh_service.suggest_next_angles(fresh_service._prepare_history_entries(hist_stems), count=2),
        )
        try:
            pod = generate_podcast_script(
                settings=cfg,
                topic=payload.topic,
                style=payload.style,
                duration_minutes=payload.duration_minutes,
                language=payload.language,
                retrieved=diverse_hits,
                model=payload.model,
                http_client=groq_http_client,
                fresh_directive=fresh_dir,
                temperature_override=0.3,
            )
            fresh_service.record_history_event(
                db,
                ws,
                "podcast",
                topic=payload.topic,
                doc_ids=used_doc_ids,
                stems=[pod.title] + [ch.title for ch in pod.chapters],
                passage_ids=[c.passage_id for c in pod.citations],
            )
            return pod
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
