"""Rewritten lesson files must reach stored lessons, but never overwrite a teacher's edit."""
import os
from pathlib import Path

import pytest

from app.scripts import lesson_upgrade
from app.scripts.lesson_known_hashes import KNOWN_DRAFT_HASHES

DATA = Path(__file__).resolve().parents[1] / "app" / "data"
COURSES = ("ai_course", "network_course", "network_admin_course")


def test_known_hashes_cover_every_shipped_lesson_file():
    """Every lesson file has earlier versions on record, so stored lessons can be upgraded."""
    for course in COURSES:
        for path in sorted((DATA / course).glob("*.md")):
            assert f"{course}/{path.name}" in KNOWN_DRAFT_HASHES, f"missing history for {course}/{path.name}"


def test_known_hashes_only_name_existing_files():
    for key in KNOWN_DRAFT_HASHES:
        course, name = key.split("/")
        assert (DATA / course / name).is_file(), key


def test_is_shipped_draft_matches_only_exact_earlier_text(monkeypatch):
    shipped = "# Bài cũ\n\n**Mục tiêu:** x\n"
    monkeypatch.setattr(lesson_upgrade, "KNOWN_DRAFT_HASHES", {"ai_course/01_start.md": (lesson_upgrade.digest(shipped),)})
    assert lesson_upgrade.is_shipped_draft("ai_course", "01_start.md", shipped)
    assert not lesson_upgrade.is_shipped_draft("ai_course", "01_start.md", shipped + " ")   # teacher added a space
    assert not lesson_upgrade.is_shipped_draft("ai_course", "01_start.md", shipped.replace("x", "y"))
    assert not lesson_upgrade.is_shipped_draft("ai_course", "02_train_test.md", shipped)    # another lesson's text


@pytest.mark.asyncio
@pytest.mark.skipif(not os.environ.get("TEST_POSTGRES_URL"), reason="requires isolated test PostgreSQL")
@pytest.mark.parametrize("which", ["ai", "network", "admin"])
async def test_seed_replaces_shipped_text_and_keeps_teacher_edits(which, monkeypatch, tmp_path):
    from sqlalchemy import select
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app import db_models  # noqa: F401  (registers every table)
    from app.core.database import Base
    from app.features.courses.models import Lesson, Subject, Topic
    from app.scripts import seed_ai_course, seed_network_admin, seed_network_course

    if which == "ai":
        module, run, course = seed_ai_course, seed_ai_course.seed_ai_course, "ai_course"
        code, name = seed_ai_course.SUBJECT_CODE, "Trí tuệ nhân tạo"
    elif which == "network":
        module, run, course = seed_network_course, seed_network_course.seed_network_course, "network_course"
        code, name = seed_network_course.SUBJECT_CODE, "Mạng máy tính nâng cao"
        monkeypatch.setattr(module, "SLIDE_MEDIA", tmp_path / "slides")
    else:
        module, run, course = seed_network_admin, seed_network_admin.seed_network_admin_course, "network_admin_course"
        code, name = "COMP303", "Quản trị mạng"
        monkeypatch.setattr(module, "MEDIA", tmp_path / "manual.pdf")

    # First topic of the curriculum and its first two lessons: (file, title, minutes).
    curriculum = module.CURRICULUM[0]
    topic_name = curriculum[0]
    lessons = curriculum[-1]
    (file_a, title_a, _), (file_b, title_b, _) = lessons[0], lessons[1]

    shipped_old = "# Bản cũ đã phát hành\n\n**Mục tiêu:** cũ\n"
    teacher_edit = "# Thầy/cô đã sửa bài này\n\n**Mục tiêu:** riêng của thầy/cô\n"
    monkeypatch.setattr(lesson_upgrade, "KNOWN_DRAFT_HASHES", {
        f"{course}/{file_a}": (lesson_upgrade.digest(shipped_old),),
        f"{course}/{file_b}": (),     # no earlier version on record for B
    })

    engine = create_async_engine(os.environ["TEST_POSTGRES_URL"])
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(module, "AsyncSessionLocal", sessions)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)
    try:
        async with sessions() as db:
            subject = Subject(code=code, name=name)
            db.add(subject)
            await db.flush()
            topic = Topic(subject_id=subject.id, name=topic_name, order=1)
            db.add(topic)
            await db.flush()
            db.add_all([
                Lesson(topic_id=topic.id, title=title_a, content=shipped_old, description="cũ", duration_minutes=1, order=1),
                Lesson(topic_id=topic.id, title=title_b, content=teacher_edit, description="riêng", duration_minutes=1, order=2),
            ])
            await db.commit()

        first = await run()
        assert first["updated_lessons" if which != "admin" else "corrected_provisional"] == 1

        async def stored(title):
            async with sessions() as db:
                return (await db.execute(select(Lesson).where(Lesson.title == title))).scalar_one()

        new_a = await stored(title_a)
        new_text = (module.CONTENT_DIR / file_a).read_text(encoding="utf-8")
        assert new_a.content == new_text                      # shipped draft followed the rewritten file
        assert new_a.description == new_text.splitlines()[2].replace("**Mục tiêu:**", "").strip()[:500]
        kept_b = await stored(title_b)
        assert kept_b.content == teacher_edit                 # a teacher's edit is untouched
        assert kept_b.description == "riêng"

        second = await run()                                  # idempotent
        assert second["updated_lessons" if which != "admin" else "corrected_provisional"] == 0
        assert (await stored(title_a)).content == new_text
        assert (await stored(title_b)).content == teacher_edit
    finally:
        await engine.dispose()
