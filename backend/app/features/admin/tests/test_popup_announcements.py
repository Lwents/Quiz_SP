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


def rows(*values):
    out = []
    for value in values:
        result = MagicMock()
        result.scalar_one_or_none.return_value = value
        out.append(result)
    return out


@pytest.mark.anyio
@pytest.mark.parametrize("show_again", [False, True])
async def test_edit_changes_text_and_popup_and_can_show_it_again(show_again):
    nid = uuid.uuid4()
    old = Announcement(id=nid, title="Cũ", message="Nội dung cũ", audience="ALL")
    popup = AnnouncementPopup(announcement_id=nid, image_url=None, link_url="/practice", link_label=None)
    calls = rows(old, popup) + [MagicMock(), MagicMock()]
    db = MagicMock(execute=AsyncMock(side_effect=calls), add=MagicMock(), delete=AsyncMock(), commit=AsyncMock())
    data = admin.NoticeUpdate(title="Mới", message="Nội dung mới", audience="STUDENT", popup=True,
                              link_url="/exam-schedule", show_again=show_again)
    await admin.update_notice(nid, data, db, User(id=uuid.uuid4(), email="admin@example.com", role=UserRole.ADMIN))
    assert (old.title, old.message, old.audience) == ("Mới", "Nội dung mới", "STUDENT")
    assert popup.link_url == "/exam-schedule"
    assert db.execute.await_count == (4 if show_again else 2)  # hidden marks are cleared only when asked
    db.delete.assert_not_awaited()


@pytest.mark.anyio
async def test_edit_can_turn_the_popup_off_and_reports_missing_notice():
    nid = uuid.uuid4()
    popup = AnnouncementPopup(announcement_id=nid)
    db = MagicMock(execute=AsyncMock(side_effect=rows(Announcement(id=nid, title="a", message="b"), popup)),
                   add=MagicMock(), delete=AsyncMock(), commit=AsyncMock())
    actor = User(id=uuid.uuid4(), email="admin@example.com", role=UserRole.ADMIN)
    await admin.update_notice(nid, admin.NoticeUpdate(title="a", message="b", popup=False), db, actor)
    db.delete.assert_awaited_once_with(popup)
    missing = MagicMock(execute=AsyncMock(side_effect=rows(None)))
    with pytest.raises(admin.HTTPException) as error:
        await admin.update_notice(nid, admin.NoticeUpdate(title="a", message="b"), missing, actor)
    assert error.value.status_code == 404
