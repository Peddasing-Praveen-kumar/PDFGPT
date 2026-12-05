from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class Passage(BaseModel):
    passage_id: str
    doc_id: str
    filename: str
    source_type: Literal["pdf", "txt", "pasted"]
    text: str
    page_number: Optional[int] = None
    section_number: Optional[int] = None
    section_title: Optional[str] = None
    paragraph_number: Optional[int] = None
    location_label: str


class DocumentMetadata(BaseModel):
    doc_id: str
    filename: str
    source_type: Literal["pdf", "txt", "pasted"]
    status: Literal["ready"] = "ready"
    passage_count: int
    page_count: Optional[int] = None
    paragraph_count: Optional[int] = None
    uploaded_at: str
    passages: list[Passage] = Field(default_factory=list)


class PasteNotesRequest(BaseModel):
    filename: str = "Pasted Workshop Notes.txt"
    text: str


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1)
    history: list[ChatTurn] = Field(default_factory=list)
    doc_id: Optional[str] = None
    model: Optional[str] = None


class Citation(BaseModel):
    citation_number: int
    passage_id: str
    filename: str
    source_type: Literal["pdf", "txt", "pasted"]
    page_number: Optional[int] = None
    section_number: Optional[int] = None
    section_title: Optional[str] = None
    paragraph_number: Optional[int] = None
    location_label: str
    supporting_text: str
    score: float


class ChatResponse(BaseModel):
    answer: str
    grounded: bool
    citations: list[Citation] = Field(default_factory=list)
    retrieved_passage_ids: list[str] = Field(default_factory=list)
    rejected_citation_ids: list[str] = Field(default_factory=list)
    doc_id: str
    filename: str
    model: str


class HealthResponse(BaseModel):
    status: str
    embedding_model: str
    default_groq_model: str
    groq_key_configured: bool
    active_document: Optional[DocumentMetadata] = None
