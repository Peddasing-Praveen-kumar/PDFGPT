from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator


def _ensure_strict_int(value: Any) -> Any:
    """Reject booleans and floating-point values for strict item-count fields."""
    if isinstance(value, bool):
        raise ValueError("Count must be an integer, not a boolean.")
    if isinstance(value, float):
        raise ValueError("Count must be a whole integer.")
    if isinstance(value, str) and "." in value.strip():
        raise ValueError("Count must be a whole integer.")
    return value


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
    response_length: Literal["concise", "balanced", "detailed"] = "balanced"
    answer_mode: Literal[
        "default",
        "quick",
        "detailed",
        "beginner",
        "exam",
        "five_mark",
        "ten_mark",
        "visual",
        "step_by_step",
        "interview",
    ] = "default"
    include_visual: bool = False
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
    answer_mode: Optional[str] = None
    visual_spec: Optional[dict[str, Any]] = None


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
    duration_minutes: int = Field(default=15, ge=5, le=180)
    target_steps: Optional[int] = Field(default=None, ge=3, le=15)
    depth: Literal["quick_review", "balanced", "deep_mastery"] = "balanced"
    practice_count: int = Field(default=3, ge=1, le=20)
    difficulty: Literal["beginner", "intermediate", "advanced", "easy", "medium", "hard", "mixed"] = "intermediate"
    language: Literal["en", "te", "hi"] = "en"
    objective: str = "Understand the core concepts and complete the exercises."
    model: Optional[str] = None

    @field_validator("duration_minutes", "target_steps", "practice_count", mode="before")
    @classmethod
    def _validate_recovery_ints(cls, value: Any) -> Any:
        return None if value is None else _ensure_strict_int(value)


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
    question_count: int = Field(default=4, ge=1, le=50)
    difficulty: Literal["beginner", "intermediate", "advanced", "easy", "medium", "hard", "mixed"] = "intermediate"
    question_types: list[
        Literal["mcq", "multi_select", "true_false", "fill_blank", "short_answer", "scenario", "code", "mixed"]
    ] = Field(default_factory=lambda: ["mcq", "true_false", "short_answer"])
    mode: Literal["practice", "exam"] = "practice"
    time_limit_minutes: Optional[int] = Field(default=None, ge=1, le=180)
    include_explanations: bool = True
    include_citations: bool = True
    focus_sections: list[str] = Field(default_factory=list)
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None

    @field_validator("question_count", "time_limit_minutes", mode="before")
    @classmethod
    def _validate_quiz_ints(cls, value: Any) -> Any:
        return None if value is None else _ensure_strict_int(value)


class QuizQuestion(BaseModel):
    question_id: str
    question_type: Literal["mcq", "multi_select", "true_false", "fill_blank", "short_answer", "scenario", "code"]
    topic: str
    difficulty: str
    prompt: str
    options: list[str] = Field(default_factory=list)
    correct_answer: str
    correct_answers: list[str] = Field(default_factory=list)
    explanation: str
    cited_passage_ids: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)


class QuizPublicQuestion(BaseModel):
    """Quiz question sent before submission (never leaks answers prematurely)."""
    question_id: str
    question_type: Literal["mcq", "multi_select", "true_false", "fill_blank", "short_answer", "scenario", "code"]
    topic: str
    difficulty: str
    prompt: str
    options: list[str] = Field(default_factory=list)
    max_select: Optional[int] = None


class QuizGenerateResponse(BaseModel):
    quiz_id: str
    topic: str
    difficulty: str
    doc_ids: list[str]
    questions: list[QuizPublicQuestion]
    mode: str = "practice"
    time_limit_minutes: Optional[int] = None
    requested_count: Optional[int] = None
    generated_count: Optional[int] = None
    generation_status: str = "completed"
    partial_warning: Optional[str] = None


class QuizSubmitRequest(BaseModel):
    quiz_id: str
    answers: dict[str, str | list[str]] = Field(default_factory=dict)
    elapsed_seconds: Optional[int] = None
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
    mode: Literal[
        "beginner",
        "intermediate",
        "advanced",
        "socratic",
        "code",
        "simple",
        "technical",
        "step_by_step",
        "analogy",
        "exam",
    ] = "beginner"
    language: Literal["en", "te", "hi"] = "en"
    doc_ids: list[str] = Field(default_factory=list)
    history: list[ChatTurn] = Field(default_factory=list)
    example_count: int = Field(default=1, ge=0, le=5)
    practice_count: int = Field(default=0, ge=0, le=10)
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
    count: int = Field(default=6, ge=1, le=100)
    card_style: Literal["definitions", "concept", "qa", "code", "formula", "application", "exam", "mixed"] = "concept"
    difficulty: Literal["easy", "medium", "hard", "mixed"] = "mixed"
    include_hints: bool = False
    include_examples: bool = False
    include_explanations: bool = True
    include_citations: bool = True
    append_to_deck: bool = True
    focus_sections: list[str] = Field(default_factory=list)
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None

    @field_validator("count", mode="before")
    @classmethod
    def _validate_flashcard_count(cls, value: Any) -> Any:
        return _ensure_strict_int(value)


class FlashcardItem(BaseModel):
    card_id: str
    doc_id: str
    topic: str
    difficulty: str
    front: str
    back: str
    hint: Optional[str] = None
    example: Optional[str] = None
    explanation: Optional[str] = None
    card_style: Optional[str] = None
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
    concept_count: int = Field(default=10, ge=5, le=30)
    depth: Literal["overview", "detailed"] = "overview"
    model: Optional[str] = None

    @field_validator("concept_count", mode="before")
    @classmethod
    def _validate_concept_count(cls, value: Any) -> Any:
        return _ensure_strict_int(value)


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
    detail_level: Literal["quick_sheet", "standard", "comprehensive"] = "standard"
    format_style: Literal["structured", "cornell", "exam_cram", "cheatsheet"] = "structured"
    include_examples: bool = True
    include_glossary: bool = True
    focus_sections: list[str] = Field(default_factory=list)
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
    completed_sessions_count: int = 0
    mastered_topics_count: int = 0
    strong_topics: list[str] = Field(default_factory=list)
    study_streak_days: int = 0
    voice_tutor_sessions_count: int = 0
    mastery_formula: str = "65% Recorded Quiz Average + 35% Recovery & Flashcard Completion (strictly database-backed)"
    completion_forecast_estimate: Optional[str] = None


# ---------- OMEGA V6.0: Synchronized Lessons, Visual Specs, Exam Coach, Podcast & Voice Sessions ----------

VisualCategory = Literal[
    "auto",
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
]


class LessonGenerateRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=200)
    doc_ids: list[str] = Field(default_factory=list)
    visual_hint: VisualCategory = "auto"
    language: Literal["en", "te", "hi"] = "en"
    difficulty: Literal["beginner", "intermediate", "advanced"] = "beginner"
    model: Optional[str] = None


class LessonStep(BaseModel):
    step_id: str
    title: str
    narration: str
    visual_caption: str = ""
    active_elements: list[str] = Field(default_factory=list)
    highlight_state: dict[str, Any] = Field(default_factory=dict)
    duration_hint_sec: int = 8
    cited_passage_ids: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)


class StructuredLessonResponse(BaseModel):
    lesson_id: str
    title: str
    topic: str
    language: str = "en"
    introduction: str
    visual_type: VisualCategory = "flowchart"
    diagram_spec: dict[str, Any] = Field(default_factory=dict)
    steps: list[LessonStep] = Field(default_factory=list)
    examples: list[str] = Field(default_factory=list)
    interactive_questions: list[dict[str, Any]] = Field(default_factory=list)
    summary: str = ""
    practice_exercise: str = ""
    source_filenames: list[str] = Field(default_factory=list)
    citations: list[Citation] = Field(default_factory=list)
    grounded: bool = True
    model: str = ""


class VisualGenerateRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=500)
    answer_text: str = ""
    doc_ids: list[str] = Field(default_factory=list)
    preferred_type: VisualCategory = "auto"
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None


class VisualSpecResponse(BaseModel):
    visual_type: VisualCategory
    title: str
    summary: str
    diagram_spec: dict[str, Any] = Field(default_factory=dict)
    grounded_from_notes: bool = True
    model: str = ""


class ExamCoachRequest(BaseModel):
    topic: str = Field(default="Key Workshop Concepts", min_length=1, max_length=200)
    doc_ids: list[str] = Field(default_factory=list)
    coach_mode: Literal["important_questions", "five_mark", "ten_mark", "viva", "evaluate_answer"] = "important_questions"
    question_prompt: str = ""
    student_answer: str = ""
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None


class ExamCoachResponse(BaseModel):
    coach_mode: str
    topic: str
    items: list[dict[str, Any]] = Field(default_factory=list)
    evaluation: Optional[dict[str, Any]] = None
    citations: list[Citation] = Field(default_factory=list)
    model: str = ""


class PodcastGenerateRequest(BaseModel):
    topic: str = Field(default="Workshop Session Digest", min_length=1, max_length=200)
    doc_ids: list[str] = Field(default_factory=list)
    style: Literal["narrated_summary", "study_dialogue"] = "narrated_summary"
    duration_minutes: int = Field(default=4, ge=2, le=15)
    language: Literal["en", "te", "hi"] = "en"
    model: Optional[str] = None


class PodcastChapter(BaseModel):
    chapter_id: str
    title: str
    speaker: str = "Workshop Narrator"
    narration: str
    duration_hint_sec: int = 20
    cited_passage_ids: list[str] = Field(default_factory=list)


class PodcastResponse(BaseModel):
    podcast_id: str
    title: str
    topic: str
    language: str = "en"
    single_voice_notice: str = (
        "Single system voice playback is used honestly unless multiple distinct TTS voices are configured on your device."
    )
    chapters: list[PodcastChapter] = Field(default_factory=list)
    full_transcript: str = ""
    citations: list[Citation] = Field(default_factory=list)
    model: str = ""


class TutorSessionEventRequest(BaseModel):
    topic: str = Field(default="Voice Tutoring", min_length=1, max_length=200)
    duration_seconds: int = Field(default=0, ge=0, le=7200)
    language: Literal["en", "te", "hi"] = "en"
    turns_count: int = Field(default=0, ge=0, le=500)


class GenerationJobCreateRequest(BaseModel):
    target: Literal["flashcards", "quiz"]
    flashcards: Optional[FlashcardGenerateRequest] = None
    quiz: Optional[QuizGenerateRequest] = None


class GenerationJobStatus(BaseModel):
    job_id: str
    target: Literal["flashcards", "quiz"]
    status: Literal["running", "completed", "partial", "cancelled", "failed"]
    requested_count: int
    generated_count: int
    batches_completed: int
    batches_total: int
    warning_message: Optional[str] = None
    items: list[dict[str, Any]] = Field(default_factory=list)
    quiz_id: Optional[str] = None
    quiz_meta: Optional[dict[str, Any]] = None


class UploadJobStatus(BaseModel):
    job_id: str
    filename: str
    status: Literal["running", "ready", "failed"]
    stage: Literal["queued", "parsing", "indexing", "saving", "ready", "failed"]
    stage_label: str
    progress_pct: int = Field(default=0, ge=0, le=100)
    processed_passages: int = 0
    total_passages: int = 0
    error_type: Optional[str] = None
    message: Optional[str] = None
    document: Optional[DocumentMetadata] = None
