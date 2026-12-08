from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, SecretStr, StringConstraints

from app.core.config import settings
from app.core.rate_limit import limiter
from app.features.accounts.models import User, UserRole
from app.features.auth.deps import get_current_user
from app.features.ttdpt_tools.identity import UpstreamIdentity, get_upstream_user

router = APIRouter(prefix="/tools/ttdpt", tags=["TTDPT tools"])
ToolUser = User | UpstreamIdentity
CurrentUser = Annotated[ToolUser, Depends(get_upstream_user if settings.TTDPT_AUTH_UPSTREAM else get_current_user)]
ResultPath = Annotated[str, Query(max_length=1024)]
UNAVAILABLE = "Dịch vụ TTDPT hiện không kết nối được."


class StartPractice(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=250)]
    password: SecretStr = Field(min_length=1, max_length=1024)
    maxRounds: int = Field(default=20, ge=1, le=20, strict=True)


def enabled() -> bool:
    return bool(settings.TTDPT_SERVICE_URL and len(settings.TTDPT_SERVICE_TOKEN) >= 32)


def require_results_admin(user: CurrentUser) -> ToolUser:
    if user.role != UserRole.ADMIN:
        raise HTTPException(403, "Chỉ quản trị viên được xem kết quả đã lưu.")
    return user


ResultsAdmin = Annotated[ToolUser, Depends(require_results_admin)]


def worker(user: ToolUser, timeout: float = 10.0) -> httpx.AsyncClient:
    if not enabled():
        raise HTTPException(503, "Công cụ TTDPT chưa được cấu hình trên máy chủ.")
    return httpx.AsyncClient(
        base_url=settings.TTDPT_SERVICE_URL,
        auth=("quizsp", settings.TTDPT_SERVICE_TOKEN),
        headers={"X-QuizSP-User": str(user.id)},
        timeout=timeout,
        trust_env=False,
    )


async def check_response(response: httpx.Response) -> None:
    if response.is_success:
        return
    if response.status_code in (400, 404, 409, 429, 503):
        await response.aread()
        try:
            detail = response.json().get("error")
        except (ValueError, AttributeError):
            detail = None
        if isinstance(detail, str):
            raise HTTPException(response.status_code, detail)
    raise HTTPException(503, UNAVAILABLE)


async def call(user: ToolUser, method: str, path: str, **kwargs):
    try:
        async with worker(user) as client:
            response = await client.request(method, path, **kwargs)
            await check_response(response)
            return response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, UNAVAILABLE) from None


@router.get("/status")
async def status(user: CurrentUser):
    can_view_results = user.role == UserRole.ADMIN
    if not enabled():
        return {"enabled": False, "running": False, "stopping": False, "queuePosition": None, "passJob": None,
                "logs": [], "canViewResults": can_view_results}
    data = await call(user, "GET", "/api/status")
    data["canViewResults"] = can_view_results
    if not can_view_results and isinstance(data.get("passJob"), dict):
        data["passJob"].pop("folder", None)
    return data


@router.post("/start", status_code=202)
async def start(request: Request, user: CurrentUser):
    limiter.check(("ttdpt_start", user.id), 6, 60)
    try:
        form = StartPractice.model_validate(await request.json())
    except ValueError:
        raise HTTPException(400, "Nhập tài khoản, mật khẩu và giới hạn từ 1 đến 20 đề.") from None
    return await call(user, "POST", "/api/pass", json={
        "username": form.username,
        "password": form.password.get_secret_value(),
        "maxRounds": form.maxRounds,
    })


@router.post("/stop", status_code=202)
async def stop(user: CurrentUser):
    return await call(user, "POST", "/api/pass/stop", json={})


@router.get("/files")
async def files(user: ResultsAdmin, path: ResultPath = ""):
    return await call(user, "GET", "/api/files", params={"path": path})


async def download(user: ToolUser, resource: str, path: str):
    limiter.check(("ttdpt_download", user.id), 24, 60)
    client = worker(user, timeout=60.0)
    response = None
    try:
        response = await client.send(client.build_request("GET", resource, params={"path": path}), stream=True)
        await check_response(response)
    except BaseException as error:
        if response is not None:
            await response.aclose()
        await client.aclose()
        if isinstance(error, httpx.HTTPError):
            raise HTTPException(503, UNAVAILABLE) from None
        raise

    async def stream():
        try:
            async for chunk in response.aiter_raw():
                yield chunk
        finally:
            await response.aclose()
            await client.aclose()

    headers = {"Cache-Control": "no-store", "Content-Security-Policy": "sandbox; default-src 'none'"}
    for key in ("content-type", "content-disposition", "content-length"):
        if key in response.headers:
            headers[key] = response.headers[key]
    return StreamingResponse(stream(), headers=headers)


@router.get("/file")
async def file(user: ResultsAdmin, path: ResultPath):
    return await download(user, "/api/file", path)


@router.get("/archive")
async def archive(user: ResultsAdmin, path: ResultPath):
    return await download(user, "/api/archive", path)
