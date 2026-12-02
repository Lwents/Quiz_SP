"""Course slide PDFs need a short-lived signed link; question images stay public."""
import os
import subprocess
import sys
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core import media_signing as ms
from app.features.courses.schemas import LessonDetailResponse, LessonUpdate

SLIDE = "http://localhost:8000/media/course-slides/comp303_manual.pdf"


def test_signed_link_verifies_and_expires():
    signed = ms.sign_media_url(SLIDE, now=1_000)
    query = parse_qs(urlsplit(signed).query)
    exp, sig = query["exp"][0], query["sig"][0]
    path = "course-slides/comp303_manual.pdf"
    assert ms.verify_media_signature(path, exp, sig, now=1_000)
    assert not ms.verify_media_signature(path, exp, sig, now=1_000 + ms.LINK_TTL_SECONDS + 1)
    assert not ms.verify_media_signature("course-slides/other.pdf", exp, sig, now=1_000)
    assert not ms.verify_media_signature(path, exp, "0" * 64, now=1_000)
    assert not ms.verify_media_signature(path, None, None, now=1_000)


def test_unprotected_and_external_links_are_unchanged():
    image = "http://localhost:8000/media/question-images/abc.png"
    assert ms.sign_media_url(image) == image
    assert ms.sign_media_url("https://drive.google.com/file/x") == "https://drive.google.com/file/x"
    assert ms.sign_media_url(None) is None


def test_responses_sign_and_inputs_strip():
    signed = LessonDetailResponse.model_validate({
        "id": "00000000-0000-0000-0000-000000000001", "topic_id": "00000000-0000-0000-0000-000000000002",
        "topic_name": "t", "subject_id": "00000000-0000-0000-0000-000000000003", "subject_name": "s",
        "title": "x", "content": "c", "slide_url": SLIDE,
    }).slide_url
    assert "sig=" in signed and "exp=" in signed
    # A signed link sent back by the editor is stored without its signature.
    assert LessonUpdate(slide_url=signed).slide_url == SLIDE


@pytest.fixture
def media_app(tmp_path):
    (tmp_path / "course-slides").mkdir()
    (tmp_path / "course-slides" / "a.pdf").write_bytes(b"%PDF-1.4 test")
    (tmp_path / "question-images").mkdir()
    (tmp_path / "question-images" / "b.png").write_bytes(b"\x89PNG\r\n\x1a\nimg")
    app = FastAPI()
    app.mount("/media", ms.MediaFiles(directory=tmp_path), name="media")
    return app


@pytest.mark.anyio
async def test_media_mount_requires_signature_for_slides(media_app):
    async with AsyncClient(transport=ASGITransport(app=media_app), base_url="http://test") as client:
        assert (await client.get("/media/course-slides/a.pdf")).status_code == 403
        assert (await client.get("/media/question-images/../course-slides/a.pdf")).status_code == 403
        assert (await client.get("/media/course-slides/a.pdf?exp=1&sig=bad")).status_code == 403
        signed = ms.sign_media_url("http://test/media/course-slides/a.pdf")
        ok = await client.get(signed.replace("http://test", ""))
        assert ok.status_code == 200 and ok.content.startswith(b"%PDF")
        assert (await client.get("/media/question-images/b.png")).status_code == 200


@pytest.mark.anyio
async def test_media_can_be_framed_by_our_frontend_but_api_cannot():
    from app.main import app
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        media = await client.get("/media/question-images/does-not-exist.png")
        assert "x-frame-options" not in media.headers
        assert media.headers["content-security-policy"].startswith("frame-ancestors 'self'")
        api = await client.get("/health")
        assert api.headers["x-frame-options"] == "DENY"


def test_api_docs_can_be_disabled():
    code = "import app.main as m; print(m.app.openapi_url, m.app.docs_url, m.app.redoc_url)"
    env = {**os.environ, "API_DOCS_ENABLED": "false"}
    out = subprocess.run([sys.executable, "-c", code], env=env, capture_output=True, text=True, check=True)
    assert out.stdout.split() == ["None", "None", "None"]
