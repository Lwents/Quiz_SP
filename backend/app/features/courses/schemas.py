import uuid
from datetime import datetime
from typing import Annotated, Optional, List, Dict, Any

from pydantic import AfterValidator, BaseModel, Field, ConfigDict

from app.core.media_signing import sign_media_url, strip_media_signature

# Slide links returned to a user who passed the course access check carry a
# short-lived signature; links sent back by the client are stored unsigned.
SignedMediaUrl = Annotated[Optional[str], AfterValidator(sign_media_url)]
StoredMediaUrl = Annotated[Optional[str], AfterValidator(strip_media_signature)]


class SubjectBase(BaseModel):
    name: str
    code: str
    description: Optional[str] = None


class SubjectCreate(SubjectBase):
    pass


class SubjectResponse(SubjectBase):
    id: uuid.UUID
    created_at: datetime
    # Course password state for the requesting user. The password/hash is never returned.
    is_locked: bool = False
    has_access: bool = True

    model_config = ConfigDict(from_attributes=True)


class CourseUnlockRequest(BaseModel):
    password: str = Field(min_length=1, max_length=200)


class CoursePasswordUpdate(BaseModel):
    # null/omitted removes the password and makes the course open again.
    password: Optional[str] = Field(default=None, max_length=200)


class TopicBase(BaseModel):
    name: str
    description: Optional[str] = None
    subject_id: uuid.UUID
    order: Optional[int] = 0


class TopicCreate(BaseModel):
    name: str
    description: Optional[str] = None
    subject_id: uuid.UUID
    order: Optional[int] = None


class TopicUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    order: Optional[int] = None


class TopicReorderRequest(BaseModel):
    topic_ids: List[uuid.UUID]


class TopicResponse(TopicBase):
    id: uuid.UUID
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LessonCreate(BaseModel):
    title: str
    description: Optional[str] = None
    content: str
    video_url: Optional[str] = None
    slide_url: StoredMediaUrl = None
    duration_minutes: int = 15
    order: Optional[int] = None
    quiz_id: Optional[uuid.UUID] = None


class LessonUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    content: Optional[str] = None
    video_url: Optional[str] = None
    slide_url: StoredMediaUrl = None
    duration_minutes: Optional[int] = None
    order: Optional[int] = None
    quiz_id: Optional[uuid.UUID] = None


class LessonSimpleResponse(BaseModel):
    id: uuid.UUID
    topic_id: uuid.UUID
    title: str
    description: Optional[str] = None
    duration_minutes: int = 15
    order: int = 0
    video_url: Optional[str] = None
    slide_url: SignedMediaUrl = None
    quiz_id: Optional[uuid.UUID] = None
    is_completed: bool = False
    view_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class LessonNavInfo(BaseModel):
    id: uuid.UUID
    title: str
    topic_name: Optional[str] = None


class LessonDetailResponse(BaseModel):
    id: uuid.UUID
    topic_id: uuid.UUID
    topic_name: str
    subject_id: uuid.UUID
    subject_name: str
    title: str
    description: Optional[str] = None
    content: str
    video_url: Optional[str] = None
    slide_url: SignedMediaUrl = None
    duration_minutes: int = 15
    order: int = 0
    quiz_id: Optional[uuid.UUID] = None
    quiz_info: Optional[Dict[str, Any]] = None
    is_completed: bool = False
    view_count: int = 0
    prev_lesson: Optional[LessonNavInfo] = None
    next_lesson: Optional[LessonNavInfo] = None

    model_config = ConfigDict(from_attributes=True)


class CourseTopicResponse(BaseModel):
    id: uuid.UUID
    subject_id: uuid.UUID
    name: str
    description: Optional[str] = None
    slide_url: SignedMediaUrl = None
    order: int = 0
    lessons: List[LessonSimpleResponse] = []
    quizzes: List[Dict[str, Any]] = []

    model_config = ConfigDict(from_attributes=True)


class CourseCurriculumResponse(BaseModel):
    subject_id: uuid.UUID
    subject_name: str
    subject_code: str
    subject_description: Optional[str] = None
    total_lessons: int = 0
    completed_lessons: int = 0
    progress_percent: float = 0.0
    total_quizzes: int = 0
    topics: List[CourseTopicResponse] = []

    model_config = ConfigDict(from_attributes=True)


class LessonReorderRequest(BaseModel):
    lesson_ids: List[uuid.UUID]
