import uuid
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _name(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    if not value.strip():
        raise ValueError("Tên lớp không được để trống")
    return value.strip()


def _aware(value: Optional[datetime]) -> Optional[datetime]:
    if value is not None and value.tzinfo is None:
        raise ValueError("Hạn nộp phải có múi giờ")
    return value


class SubjectAssignment(BaseModel):
    subject_ids: List[uuid.UUID] = Field(max_length=500)


class ClassroomCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=160)
    subject_id: uuid.UUID
    description: Optional[str] = Field(default=None, max_length=2000)
    teacher_id: Optional[uuid.UUID] = None

    _clean = field_validator("name")(_name)


class ClassroomUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Optional[str] = Field(default=None, min_length=1, max_length=160)
    description: Optional[str] = Field(default=None, max_length=2000)
    is_archived: Optional[bool] = None
    teacher_id: Optional[uuid.UUID] = None

    _clean = field_validator("name")(_name)


class AddMembers(BaseModel):
    emails: List[EmailStr] = Field(min_length=1, max_length=200)


class AssignmentCreate(BaseModel):
    quiz_id: uuid.UUID
    due_at: Optional[datetime] = None

    _zone = field_validator("due_at")(_aware)


class AssignmentUpdate(BaseModel):
    due_at: Optional[datetime]

    _zone = field_validator("due_at")(_aware)


class JoinRequest(BaseModel):
    code: str = Field(min_length=4, max_length=32)
