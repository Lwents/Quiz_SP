"""Admin popups: only internal links, saved with the announcement, hidden per user."""
import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest
from pydantic import ValidationError

from app.features.accounts.models import User, UserRole
from app.features.admin import router as admin
from app.features.admin.models import Announcement, AnnouncementPopup


def notice(**extra):
    return admin.NoticeInput(title="Có lịch thi mới", message="Chụp ảnh là AI đọc giúp.", **extra)


@pytest.mark.parametrize("link", ["https://evil.example", "//evil.example", "javascript:alert(1)", "exam-schedule", "/a b", "/\\\\evil.example"])
def test_popup_button_cannot_leave_the_site(link):
    with pytest.raises(ValidationError):
        notice(popup=True, link_url=link)


def test_popup_accepts_internal_page_and_uploaded_image():
    data = notice(popup=True, link_url=" /exam-schedule ", link_label="  ", image_url="https://lwent.cloud/quiz/media/question-images/a.png")
    assert data.link_url == "/exam-schedule" and data.link_label is None and data.image_url.endswith("a.png")
    assert notice(image_url="").image_url is None
    with pytest.raises(ValidationError):
        notice(image_url="javascript:alert(1)")


@pytest.mark.anyio
@pytest.mark.parametrize("popup", [True, False])
async def test_publish_adds_a_popup_row_only_when_asked(popup):
    added = []

    async def flush():
        added[0].id = uuid.uuid4()

    db = MagicMock(add=MagicMock(side_effect=added.append), flush=flush, commit=AsyncMock())
    actor = User(id=uuid.uuid4(), email="admin@example.com", role=UserRole.ADMIN)
    await admin.publish(notice(popup=popup, link_url="/exam-schedule"), db, actor)
    popups = [a for a in added if isinstance(a, AnnouncementPopup)]
    assert [type(a) for a in added][0] is Announcement
    assert len(popups) == (1 if popup else 0)
    if popup:
        assert popups[0].announcement_id == added[0].id and popups[0].link_url == "/exam-schedule"
