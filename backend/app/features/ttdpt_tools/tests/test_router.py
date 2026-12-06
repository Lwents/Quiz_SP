from types import SimpleNamespace
from uuid import UUID

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient

from app.features.accounts.models import UserRole
from app.features.ttdpt_tools import router as tools
from app.features.ttdpt_tools.identity import get_upstream_user


def test_gateway_uses_quizsp_identity_and_keeps_external_credentials_out_of_errors(monkeypatch):
    student = UUID("11d36b79-4361-48f2-9560-b3c3f9a63dc2")
    other_student = UUID("6d39a2a1-4c28-4f0e-a2d5-c7e33f094894")
    admin = UUID("9dac050c-0ad1-4fb3-ad81-88347e729638")
    observed = []

    def upstream(request):
        observed.append(request)
        if request.url.path == "/api/file":
            return httpx.Response(200, stream=httpx.ByteStream(b"image"), headers={
                "Content-Type": "image/png", "Content-Disposition": "attachment; filename=cau.png",
            })
        return httpx.Response(202 if request.method == "POST" else 200, json={"ok": True})

    async def quizsp_user(request: Request):
        token = request.headers.get("Authorization")
        if token == "Bearer authorized-student":
            return SimpleNamespace(id=student, role=UserRole.STUDENT)
        if token == "Bearer authorized-admin":
            return SimpleNamespace(id=admin, role=UserRole.ADMIN)
        raise HTTPException(status_code=401)

    monkeypatch.setattr(tools.settings, "TTDPT_SERVICE_URL", "http://worker.local")
    monkeypatch.setattr(tools.settings, "TTDPT_SERVICE_TOKEN", "fixture-internal-token-32-characters")
    original_client = httpx.AsyncClient
    monkeypatch.setattr(tools.httpx, "AsyncClient", lambda **opts: original_client(
        transport=httpx.MockTransport(upstream), **opts,
    ))
    app = FastAPI()
    app.include_router(tools.router)
    app.dependency_overrides[tools.get_current_user] = quizsp_user
    client = TestClient(app)
    prefix = "/tools/ttdpt"
    headers = {"Authorization": "Bearer authorized-student", "X-QuizSP-User": str(other_student)}

    assert client.get(f"{prefix}/status").status_code == 401
    assert observed == []
    password = "fixture-external-password"
    invalid = client.post(f"{prefix}/start", json={"password": password}, headers=headers)
    assert invalid.status_code == 400
    assert password not in invalid.text
    assert observed == []

    valid = client.post(f"{prefix}/start", json={
        "username": " remote-student ", "password": password, "maxRounds": 20,
    }, headers=headers)
    assert valid.status_code == 202
    assert observed[-1].headers["X-QuizSP-User"] == str(student)
    assert b'"username":"remote-student"' in observed[-1].content
    assert observed[-1].headers["Authorization"].startswith("Basic ")
    assert password not in valid.text

    for path in ("files", "file", "archive"):
        denied = client.get(f"{prefix}/{path}", params={"path": "cau.png"}, headers=headers)
        assert denied.status_code == 403
    assert len(observed) == 1

    admin_headers = {**headers, "Authorization": "Bearer authorized-admin"}
    file_response = client.get(f"{prefix}/file", params={"path": "cau.png"}, headers=admin_headers)
    assert file_response.content == b"image"
    assert file_response.headers["Content-Disposition"] == "attachment; filename=cau.png"
    assert observed[-1].headers["X-QuizSP-User"] == str(admin)


def test_vps_login_uses_vps_identity_for_local_ttdpt(monkeypatch):
    student = "b04689d4-a8d0-4eee-aa7d-053d01c4182e"
    admin = "1af86002-d41d-4fab-a8f8-b2a1f880bbc3"
    spoofed = "10355e81-f737-4b69-8d0a-eaae8f716fb2"
    responses = []

    def upstream(request):
        responses.append(request)
        if request.url.host == "quizsp.example.test":
            assert request.url.scheme == "https"
            assert request.url.path == "/quiz/api/v1/auth/me"
            token = request.headers["Authorization"]
            if token == "Bearer vps-student-session":
                return httpx.Response(200, json={"id": student, "role": "STUDENT"})
            if token == "Bearer vps-admin-session":
                return httpx.Response(200, json={"id": admin, "role": "ADMIN"})
            return httpx.Response(401)
        assert request.url.host == "worker.local"
        assert request.headers["Authorization"].startswith("Basic ")
        return httpx.Response(200, json={
            "enabled": True, "running": False, "passJob": {"folder": "Lượt 1", "status": "complete"},
        })

    monkeypatch.setattr(tools.settings, "TTDPT_AUTH_UPSTREAM", "https://quizsp.example.test/quiz/")
    monkeypatch.setattr(tools.settings, "TTDPT_SERVICE_URL", "http://worker.local")
    monkeypatch.setattr(tools.settings, "TTDPT_SERVICE_TOKEN", "fixture-internal-token-32-characters")
    original_client = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **opts: original_client(
        transport=httpx.MockTransport(upstream), **opts,
    ))
    app = FastAPI()
    app.include_router(tools.router)
    app.dependency_overrides[tools.get_current_user] = get_upstream_user
    client = TestClient(app)
    result = client.get("/tools/ttdpt/status", headers={"Authorization": "Bearer local-session"})
    assert result.status_code == 401
    assert len(responses) == 1

    result = client.get("/tools/ttdpt/status", headers={
        "Authorization": "Bearer vps-student-session", "X-QuizSP-User": spoofed,
    })
    assert result.status_code == 200
    assert result.json()["enabled"] is True
    assert result.json()["canViewResults"] is False
    assert result.json()["passJob"] == {"status": "complete"}
    assert responses[-1].headers["X-QuizSP-User"] == student
    assert [request.url.host for request in responses] == ["quizsp.example.test", "quizsp.example.test", "worker.local"]

    result = client.get("/tools/ttdpt/files", headers={
        "Authorization": "Bearer vps-student-session", "X-QuizSP-Role": "ADMIN",
    })
    assert result.status_code == 403
    assert responses[-1].url.host == "quizsp.example.test"

    admin_headers = {"Authorization": "Bearer vps-admin-session"}
    result = client.get("/tools/ttdpt/status", headers=admin_headers)
    assert result.status_code == 200
    assert result.json()["canViewResults"] is True
    assert result.json()["passJob"]["folder"] == "Lượt 1"
    assert client.get("/tools/ttdpt/files", headers=admin_headers).status_code == 200
    assert responses[-1].headers["X-QuizSP-User"] == admin
