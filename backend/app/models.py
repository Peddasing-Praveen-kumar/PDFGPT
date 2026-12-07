from __future__ import annotations

from typing import Any, Literal, Optional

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
    doc_title: Optional[str] = None
    version: int = 1
    ocr_extracted: bool = False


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
    content_hash: Optional[str] = None
    size_bytes: Optional[int] = None
    version: int = 1
    is_active: bool = True
    duplicate_of: Optional[str] = None
    ocr_used: bool = False


class DocumentRenameRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=120)


class DocumentSelectRequest(BaseModel):
    doc_ids: list[str] = Field(default_factory=list)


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
    selected_doc_ids: Optional[list[str]] = None
    retrieval_mode: Literal["faiss", "hybrid", "hybrid_rerank"] = "hybrid_rerank"
    language: Literal["en", "te", "hi"] = "en"
    conversation_id: Optional[str] = None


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
    doc_id: Optional[str] = None
    evidence_verified: bool = True


class ChatResponse(BaseModel):
    answer: str
    grounded: bool
    citations: list[Citation] = Field(default_factory=list)
    retrieved_passage_ids: list[str] = Field(default_factory=list)
    rejected_citation_ids: list[str] = Field(default_factory=list)
    doc_id: str
    filename: str
    model: str
    evidence_status: Literal["supported", "insufficient", "conflicting", "supplementary"] = "supported"
    suggested_followups: list[str] = Field(default_factory=list)
    retrieval_mode: str = "hybrid_rerank"
    conversation_id: Optional[str] = None
    message_id: Optional[str] = None
    latency_ms: Optional[float] = None
    injection_flagged: bool = False


class FeedbackRequest(BaseModel):
    feedback: Optional[Literal["up", "down"]] = None


class HealthResponse(BaseModel):
    status: str
    embedding_model: str
    default_groq_model: str
    groq_key_configured: bool
    active_document: Optional[DocumentMetadata] = None
    lightweight_mode: bool = True
    enable_hybrid_retrieval: bool = True
    enable_cross_encoder: bool = False
    document_count: int = 0
    features: dict[str, bool] = Field(default_factory=dict)


# ---------- Missed Workshop Recovery ----------

class RecoveryRequest(BaseModel):
    topic: str = Field(..., min_length=1)
    doc_ids: list[str] = Field(default_factory=list)
    knowledge_level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    duration_minutes: Literal[5, 15, 30, 60] = 15
    language: Literal["en", "te", "hi"] = "en"
    objective: str = "Understand the core concepts and complete the exercises."
    model: Optional[str] = None


class RecoveryProgressUpdate(BaseModel):
    completed_steps: list[str] = Field(default_factory=list)


class RecoveryStep(BaseModel):
    step_id: str
    category: str
    title: str
    explanation: str
    practical_example: Optional[str] = None
    exercise: Optional[str] = None
    checkpoint_question: Optional[str] = None
    cited_passage_ids: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)


class RecoverySessionResponse(BaseModel):
    session_id: str
    topic: str
    doc_ids: list[str]
    filenames: list[str]
    knowledge_level: str
    duration_minutes: int
    language: str
    objective: str
    prerequisites: list[str] = Field(default_factory=list)
    essential_topics: list[str] = Field(default_factory=list)
    steps: list[RecoveryStep] = Field(default_factory=list)
    final_assessment_prompt: str = ""
    revision_topics: list[str] = Field(default_factory=list)
    completed_steps: list[str] = Field(default_factory=list)
    created_at: str
    updated_at: str


# ---------- Smart Quiz ----------

class QuizGenerateRequest(BaseModel):
    topic: str = "Workshop Core Concepts"
    doc_ids: list[str] = Field(default_factory=list)
    question_count: int = Field(default=4, ge=1, le=10)
    difficulty: Literal["beginner", "intermediate", "advanced"] = "intermediate"
    question_types: list[Literal["mcq", "true_false", "short_answer", "scenario"]] = Field(
        default_factory=lambda: ["mcq", "true_false", "short_answer"]
    )
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None


class QuizQuestion(BaseModel):
    question_id: str
    question_type: Literal["mcq", "true_false", "short_answer", "scenario"]
    topic: str
    difficulty: str
    prompt: str
    options: list[str] = Field(default_factory=list)
    correct_answer: str
    explanation: str
    cited_passage_ids: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)


class QuizPublicQuestion(BaseModel):
    """Quiz question sent before submission (never leaks answers prematurely)."""
    question_id: str
    question_type: Literal["mcq", "true_false", "short_answer", "scenario"]
    topic: str
    difficulty: str
    prompt: str
    options: list[str] = Field(default_factory=list)


class QuizGenerateResponse(BaseModel):
    quiz_id: str
    topic: str
    difficulty: str
    doc_ids: list[str]
    questions: list[QuizPublicQuestion]


class QuizSubmitRequest(BaseModel):
    quiz_id: str
    answers: dict[str, str] = Field(default_factory=dict)
    model: Optional[str] = None


class QuizQuestionResult(BaseModel):
    question_id: str
    question_type: str
    prompt: str
    student_answer: str
    correct_answer: str
    is_correct: bool
    scoring_method: Literal["deterministic", "ai_assisted"]
    score_fraction: float
    explanation: str
    feedback: str
    citations: list[Citation] = Field(default_factory=list)


class QuizSubmitResponse(BaseModel):
    attempt_id: str
    quiz_id: str
    topic: str
    score_pct: float
    correct_count: int
    total_count: int
    results: list[QuizQuestionResult]
    created_at: str


# ---------- AI Studio: Tutor, Flashcards, Mind Maps, Study Notes ----------

class TutorRequest(BaseModel):
    question: str = Field(..., min_length=1)
    mode: Literal["beginner", "intermediate", "advanced", "socratic", "code"] = "beginner"
    language: Literal["en", "te", "hi"] = "en"
    doc_ids: list[str] = Field(default_factory=list)
    history: list[ChatTurn] = Field(default_factory=list)
    model: Optional[str] = None


class TutorResponse(BaseModel):
    answer: str
    mode: str
    language: str
    citations: list[Citation] = Field(default_factory=list)
    supplementary_note: Optional[str] = None
    grounded: bool = True
    model: str


class FlashcardGenerateRequest(BaseModel):
    doc_ids: list[str] = Field(default_factory=list)
    topic: str = "Key Concepts"
    count: int = Field(default=6, ge=2, le=15)
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None


class FlashcardItem(BaseModel):
    card_id: str
    doc_id: str
    topic: str
    difficulty: str
    front: str
    back: str
    citations: list[Citation] = Field(default_factory=list)
    interval_days: int = 1
    ease_factor: float = 2.5
    repetitions: int = 0
    next_review_at: str
    last_reviewed_at: Optional[str] = None


class FlashcardReviewRequest(BaseModel):
    rating: Literal["again", "hard", "good", "easy"]


class MindMapGenerateRequest(BaseModel):
    doc_ids: list[str] = Field(default_factory=list)
    topic: str = "Workshop Concept Map"
    model: Optional[str] = None


class MindMapNode(BaseModel):
    id: str
    label: str
    category: str = "concept"
    summary: str = ""
    citations: list[Citation] = Field(default_factory=list)
    supplementary: bool = False
    evidence_kind: Literal["documented", "inferred"] = "documented"


class MindMapEdge(BaseModel):
    id: str
    source: str
    target: str
    label: str = "relates to"
    supplementary: bool = False
    evidence_kind: Literal["documented", "inferred"] = "documented"


class MindMapResponse(BaseModel):
    topic: str
    doc_ids: list[str]
    nodes: list[MindMapNode]
    edges: list[MindMapEdge]


class StudyNotesGenerateRequest(BaseModel):
    doc_ids: list[str] = Field(default_factory=list)
    topic: str = "Workshop Study Guide"
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None


class StudyNotesResponse(BaseModel):
    topic: str
    doc_ids: list[str]
    filenames: list[str]
    one_page_summary: str
    topic_explanations: list[dict[str, Any]] = Field(default_factory=list)
    definitions: list[dict[str, str]] = Field(default_factory=list)
    formulas: list[str] = Field(default_factory=list)
    comparisons: list[dict[str, str]] = Field(default_factory=list)
    faqs: list[dict[str, str]] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)


# ---------- Analytics & RAG Evaluation ----------

class AnalyticsSummary(BaseModel):
    documents_count: int
    passages_count: int
    conversations_count: int
    recovery_sessions_count: int
    recovery_completion_pct: float
    quiz_attempts_count: int
    average_quiz_score_pct: Optional[float] = None
    flashcards_total: int
    flashcards_reviewed: int
    topic_performance: list[dict[str, Any]] = Field(default_factory=list)
    recent_topics: list[str] = Field(default_factory=list)
    weak_topics: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    adaptive_actions: list[dict[str, Any]] = Field(default_factory=list)
    recent_conversations: list[dict[str, Any]] = Field(default_factory=list)
    recent_quizzes: list[dict[str, Any]] = Field(default_factory=list)
    recent_recovery: list[dict[str, Any]] = Field(default_factory=list)
