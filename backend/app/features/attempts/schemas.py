import json
import uuid
from datetime import datetime
from typing import Optional, Any, List

from pydantic import BaseModel, Field, field_validator, ConfigDict

from app.features.attempts.models import AttemptStatus
from app.features.quizzes.schemas import QuestionStudentResponse, QuestionTeacherResponse


class SaveAnswerRequest(BaseModel):
    answer: Any # user-selected answer (string, list, dict, number, etc.)

    @field_validator("answer")
    @classmethod
    def bounded_answer(cls, value):
        if len(json.dumps(value, ensure_ascii=False, allow_nan=False).encode()) > 65536:
            raise ValueError("Answer exceeds 64 KiB")
        return value


class AttemptProgressRequest(BaseModel):
    duration_seconds: Optional[int] = Field(default=None, ge=0, le=31536000)


class AttemptAnswerResponse(BaseModel):
    id: uuid.UUID
    question_id: uuid.UUID
    answer: Optional[Any] = None
    is_correct: Optional[str] = None
    score: float = 0.0
    max_score: float = 1.0
    feedback: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class AttemptStartResponse(BaseModel):
    id: uuid.UUID
    quiz_id: uuid.UUID
    started_at: datetime
    status: AttemptStatus
    duration_minutes: int
    questions: List[QuestionStudentResponse] = []

    model_config = ConfigDict(from_attributes=True)


class AttemptStatusResponse(BaseModel):
    id: uuid.UUID
    quiz_id: uuid.UUID
    started_at: datetime
    submitted_at: Optional[datetime] = None
    status: AttemptStatus
    duration_seconds: int
    answers: List[AttemptAnswerResponse] = []

    model_config = ConfigDict(from_attributes=True)


class QuestionReviewItem(BaseModel):
    question: QuestionTeacherResponse
    user_answer: Optional[Any] = None
    is_correct: Optional[str] = None
    score: float = 0.0
    max_score: float = 1.0


class AttemptResultResponse(BaseModel):
    id: uuid.UUID
    quiz_id: uuid.UUID
    quiz_title: str
    started_at: datetime
    submitted_at: Optional[datetime] = None
    duration_seconds: int
    score: float
    max_score: float
    percentage: float
    passed: bool
    total_questions: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    questions_review: Optional[List[QuestionReviewItem]] = None

    model_config = ConfigDict(from_attributes=True)
