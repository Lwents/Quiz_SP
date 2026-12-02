import uuid
from typing import Literal, Optional
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator, SecretStr, ConfigDict

from app.features.accounts.models import UserRole


class UserBase(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=255)
    role: Optional[UserRole] = UserRole.STUDENT
    avatar_url: Optional[str] = None


class UserCreate(UserBase):
    password: str = Field(min_length=6, max_length=72)

    @field_validator("password")
    @classmethod
    def valid_password_bytes(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Mật khẩu không được vượt quá 72 byte UTF-8")
        return value


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    password: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: Optional[bool] = None


class UserResponse(UserBase):
    id: uuid.UUID
    is_active: bool

    model_config = ConfigDict(from_attributes=True)


class AdminUserUpdate(BaseModel):
    admin_password: Optional[SecretStr] = None
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None

    @field_validator("full_name")
    @classmethod
    def trim_name(cls, value: Optional[str]) -> Optional[str]:
        if value is not None and not value.strip():
            raise ValueError("Họ tên không được để trống")
        return value.strip() if value is not None else value

    @field_validator("role")
    @classmethod
    def only_allow_product_roles(cls, value: Optional[UserRole]) -> Optional[UserRole]:
        if value == UserRole.TEACHER:
            raise ValueError("Vai trò giáo viên cũ không còn được cấp mới")
        return value


class AdminUserResponse(UserResponse):
    created_at: datetime
    last_login_at: Optional[datetime] = None
    email_verification_status: Literal["PENDING", "VERIFIED", "LEGACY"]
