"""Cloudflare Turnstile: human check for the public sign-in and sign-up forms.

Disabled until both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are configured.
"""
import httpx
from fastapi import Header, HTTPException

from app.core.config import settings

VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


def turnstile_enabled() -> bool:
    return bool(settings.TURNSTILE_SITE_KEY and settings.TURNSTILE_SECRET_KEY)


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status, {"error": {"code": code, "message": message}})


async def siteverify(token: str) -> bool:
    async with httpx.AsyncClient(timeout=8) as client:
        response = await client.post(VERIFY_URL, data={"secret": settings.TURNSTILE_SECRET_KEY, "response": token})
        response.raise_for_status()
        return response.json().get("success") is True


async def require_turnstile(x_turnstile_token: str | None = Header(default=None)) -> None:
    if not turnstile_enabled():
        return
    if not x_turnstile_token or len(x_turnstile_token) > 2048:
        raise _error(400, "TURNSTILE_REQUIRED", "Hãy hoàn tất bước xác minh bạn không phải robot.")
    try:
        passed = await siteverify(x_turnstile_token)
    except (httpx.HTTPError, ValueError):
        raise _error(503, "TURNSTILE_UNAVAILABLE", "Chưa xác minh được với Cloudflare. Vui lòng thử lại sau.") from None
    if not passed:
        raise _error(400, "TURNSTILE_FAILED", "Xác minh không thành công hoặc đã hết hạn. Vui lòng thử lại.")
