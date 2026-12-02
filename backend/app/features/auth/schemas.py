from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.features.accounts.schemas import UserCreate, UserResponse


class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserResponse


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    type: Optional[str] = None


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=72)

    _password_bytes = field_validator("password")(UserCreate.valid_password_bytes.__func__)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=4096)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=6, max_length=72)

    _password_bytes = field_validator("current_password", "new_password")(UserCreate.valid_password_bytes.__func__)
