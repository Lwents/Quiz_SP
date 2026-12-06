from typing import Annotated
from urllib.parse import urlsplit
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException
from pydantic import BaseModel

from app.core.config import settings
from app.features.accounts.models import UserRole
from app.features.auth.deps import oauth2_scheme


class UpstreamIdentity(BaseModel):
    id: UUID
    role: UserRole | None = None


async def get_upstream_user(token: Annotated[str, Depends(oauth2_scheme)]) -> UpstreamIdentity:
    """Validate a local tool request using the same VPS session as the QuizSP UI."""
    unavailable = "Không xác thực được tài khoản với backend QuizSP trên VPS."
    try:
        upstream = urlsplit(settings.TTDPT_AUTH_UPSTREAM)
        if (upstream.scheme != "https" or not upstream.hostname or upstream.username is not None
                or upstream.password is not None or upstream.query or upstream.fragment):
            raise ValueError("A trusted HTTPS upstream is required")
        url = f"{upstream.geturl().rstrip('/')}{settings.API_V1_STR}/auth/me"
        async with httpx.AsyncClient(timeout=8.0, follow_redirects=False, trust_env=False) as client:
            response = await client.get(url, headers={"Authorization": f"Bearer {token}"})
        if response.status_code in (401, 403):
            raise HTTPException(response.status_code, "Phiên đăng nhập QuizSP không còn hợp lệ.")
        if response.status_code != 200:
            raise HTTPException(503, unavailable)
        return UpstreamIdentity.model_validate(response.json())
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, unavailable) from None
