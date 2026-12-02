import uuid
from datetime import datetime
from typing import Optional, Dict, Any, List

from pydantic import BaseModel, ConfigDict

from app.features.courses.schemas import SubjectResponse, TopicResponse
from app.features.quizzes.models import QuestionType, DifficultyLevel, QuizStatus


class QuestionBase(BaseModel):
    type: QuestionType
    title: Optional[str] = None
    content: str
    points: float = 1.0
    difficulty: DifficultyLevel = DifficultyLevel.MEDIUM
    config: Dict[str, Any] = {}
    explanation: Optional[str] = None


class QuestionCreate(QuestionBase):
    pass


class QuestionUpdate(BaseModel):
    type: Optional[QuestionType] = None
    title: Optional[str] = None
    content: Optional[str] = None
    points: Optional[float] = None
    difficulty: Optional[DifficultyLevel] = None
    config: Optional[Dict[str, Any]] = None
    explanation: Optional[str] = None


class QuestionStudentResponse(BaseModel):
    """Sanitized question response without correct answers for active test takers"""
    id: uuid.UUID
    type: QuestionType
    title: Optional[str] = None
    content: str
    points: float
    difficulty: DifficultyLevel
    config: Dict[str, Any]
    order: Optional[int] = 0

    model_config = ConfigDict(from_attributes=True)


class QuestionTeacherResponse(QuestionBase):
    """Full question response for teachers/admins or post-submission review"""
    id: uuid.UUID
    created_by: Optional[uuid.UUID] = None
    order: Optional[int] = 0

    model_config = ConfigDict(from_attributes=True)


class QuizQuestionReorderRequest(BaseModel):
    question_ids: List[uuid.UUID]


class QuizBase(BaseModel):
    title: str
    slug: Optional[str] = None
    description: Optional[str] = None
    subject_id: Optional[uuid.UUID] = None
    topic_id: Optional[uuid.UUID] = None
    difficulty: DifficultyLevel = DifficultyLevel.MEDIUM
    duration_minutes: int = 30
    pass_score: float = 5.0
    max_attempts: int = 0
    shuffle_questions: bool = False
    shuffle_answers: bool = False
    show_answer_after_submit: bool = True
    status: QuizStatus = QuizStatus.DRAFT


class QuizCreate(QuizBase):
    pass


class QuizUpdate(BaseModel):
    title: Optional[str] = None
    slug: Optional[str] = None
    description: Optional[str] = None
    subject_id: Optional[uuid.UUID] = None
    topic_id: Optional[uuid.UUID] = None
    difficulty: Optional[DifficultyLevel] = None
    duration_minutes: Optional[int] = None
    pass_score: Optional[float] = None
    max_attempts: Optional[int] = None
    shuffle_questions: Optional[bool] = None
    shuffle_answers: Optional[bool] = None
    show_answer_after_submit: Optional[bool] = None
    status: Optional[QuizStatus] = None


class QuizListResponse(QuizBase):
    id: uuid.UUID
    created_by: Optional[uuid.UUID] = None
    created_at: datetime
    question_count: Optional[int] = 0
    total_points: Optional[float] = 0.0
    subject: Optional[SubjectResponse] = None
    topic: Optional[TopicResponse] = None

    model_config = ConfigDict(from_attributes=True)


class QuizStudentDetailResponse(QuizBase):
    id: uuid.UUID
    questions: List[QuestionStudentResponse] = []
    question_count: int = 0
    total_points: float = 0.0

    model_config = ConfigDict(from_attributes=True)


class QuizTeacherDetailResponse(QuizBase):
    id: uuid.UUID
    created_by: Optional[uuid.UUID] = None
    created_at: datetime
    questions: List[QuestionTeacherResponse] = []
    question_count: int = 0
    total_points: float = 0.0

    model_config = ConfigDict(from_attributes=True)
