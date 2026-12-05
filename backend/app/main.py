from __future__ import annotations

import os
import threading
from contextlib import asynccontextmanager
from typing import Optional

import httpx
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import Settings, get_groq_api_key, get_settings
from .llm import GroqServiceError, build_groq_messages, call_groq_chat, verify_and_build_response
from .models import ChatRequest, ChatResponse, DocumentMetadata, HealthResponse, PasteNotesRequest
from .parser import DocumentParseError, NoReadableTextError, UnsupportedFileTypeError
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
) -> FastAPI:
    cfg = settings or get_settings()
    embedder = SentenceTransformerEmbedder(cfg.embedding_model) if store is None else None
    note_store = store or ActiveNoteStore(embedder=embedder, max_passage_chars=cfg.max_passage_chars)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if embedder is not None and os.getenv("SKIP_EMBEDDER_WARMUP", "").strip() != "1":
            def _bg_warmup() -> None:
                try:
                    embedder.warmup()
                except Exception:
                    pass

            threading.Thread(target=_bg_warmup, daemon=True).start()
        yield

    app = FastAPI(
        title="Chat with Your Workshop Notes API",
        version="1.0.0",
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

    @app.get("/api/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        return HealthResponse(
            status="ok",
            embedding_model=cfg.embedding_model,
            default_groq_model=cfg.groq_model,
            groq_key_configured=bool(get_groq_api_key()),
            active_document=note_store.get_active_metadata(include_passages=True),
        )

    @app.get("/api/document", response_model=Optional[DocumentMetadata])
    def get_document() -> Optional[DocumentMetadata]:
        return note_store.get_active_metadata(include_passages=True)

    @app.post("/api/upload", response_model=DocumentMetadata)
    async def upload_handout(file: UploadFile = File(...)) -> DocumentMetadata | JSONResponse:
        filename = (file.filename or "").strip() or "workshop_notes.txt"
        raw_bytes = await file.read()
        if not raw_bytes:
            return _error_response(
                422,
                "no_readable_text",
                "The uploaded file is empty. Upload a text-based PDF or TXT file, or paste your notes.",
            )

        try:
            return note_store.replace_with_file(filename=filename, raw_bytes=raw_bytes)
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
    def upload_pasted_notes(payload: PasteNotesRequest) -> DocumentMetadata | JSONResponse:
        try:
            return note_store.replace_with_pasted_text(
                filename=payload.filename,
                text=payload.text,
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

    @app.post("/api/chat", response_model=ChatResponse)
    def chat_with_notes(payload: ChatRequest) -> ChatResponse | JSONResponse:
        question = payload.question.strip()
        if not question:
            raise HTTPException(status_code=400, detail="Question cannot be empty.")

        queries = [question]
        # Include the most recent user turn so pronoun follow-ups ("When is it due?") retrieve the right passage.
        prior_user_turns = [t.content.strip() for t in payload.history if t.role == "user" and t.content.strip()]
        if prior_user_turns:
            queries.append(f"{prior_user_turns[-1]}\n{question}")

        try:
            active_doc, retrieved = note_store.search(
                queries,
                top_k=cfg.top_k,
                expected_doc_id=payload.doc_id,
            )
        except NoActiveDocumentError as exc:
            return _error_response(400, "no_document", str(exc))
        except StaleDocumentError as exc:
            return _error_response(409, "stale_document", str(exc))

        messages = build_groq_messages(
            question=question,
            history=payload.history,
            retrieved=retrieved,
            max_history_turns=cfg.max_history_turns,
        )

        try:
            raw_content, used_model = call_groq_chat(
                settings=cfg,
                messages=messages,
                model=payload.model,
                http_client=groq_http_client,
            )
        except GroqServiceError as exc:
            return _error_response(exc.status_code, exc.error_type, exc.message)

        return verify_and_build_response(
            raw_content=raw_content,
            retrieved=retrieved,
            doc_id=active_doc.doc_id,
            filename=active_doc.filename,
            model=used_model,
        )

    return app


app = create_app()
