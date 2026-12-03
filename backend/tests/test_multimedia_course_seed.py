"""The multimedia course is added next to existing lessons without touching them."""
import os
from pathlib import Path

import pytest

from app.scripts import lesson_upgrade, seed_multimedia_course as seed

COURSE_FILES = sorted(p.name for p in seed.CONTENT_DIR.glob("*.md"))


def test_every_lesson_file_is_in_the_curriculum_exactly_once():
    listed = [filename for _, _, _, lessons in seed.CURRICULUM for filename, _, _ in lessons]
    assert sorted(listed) == COURSE_FILES
    assert len(listed) == len(set(listed))


def test_lesson_files_follow_the_page_format():
    for name in COURSE_FILES:
        lines = (seed.CONTENT_DIR / name).read_text(encoding="utf-8").splitlines()
        assert lines[0].startswith("# "), name
        assert lines[1] == "", name
        assert lines[2].startswith("**Mục tiêu:**"), name
        assert "## Ôn lại kiến thức cần có" in "\n".join(lines), name


def test_new_chapters_sort_after_the_existing_ones():
    assert min(order for _, _, order, _ in seed.CURRICULUM) > 6


@pytest.mark.asyncio
@pytest.mark.skipif(not os.environ.get("TEST_POSTGRES_URL"), reason="requires isolated test PostgreSQL")
async def test_seed_adds_chapters_and_keeps_existing_lessons(monkeypatch):
    from sqlalchemy import func, select
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from app import db_models  # noqa: F401  (registers every table)
    from app.core.database import Base
    from app.features.courses.models import Lesson, Subject, Topic

    engine = create_async_engine(os.environ["TEST_POSTGRES_URL"])
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(seed, "AsyncSessionLocal", sessions)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.drop_all)
        await connection.run_sync(Base.metadata.create_all)
    try:
        hand_made = "# Bài viết tay\n\nNội dung do giáo viên nhập, không có trong mã nguồn."
        async with sessions() as db:
            subject = Subject(code=seed.SUBJECT_CODE, name=seed.SUBJECT_NAME)
            db.add(subject)
            await db.flush()
            old_topic = Topic(subject_id=subject.id, name="Chương 1: Tổng quan", order=1)
            db.add(old_topic)
            await db.flush()
            db.add(Lesson(topic_id=old_topic.id, title="Bài 1.1: Khái niệm", content=hand_made, duration_minutes=10, order=1))
            await db.commit()

        first = await seed.seed_multimedia_course()
        assert first["added_topics"] == 3 and first["added_lessons"] == 14 and first["updated_lessons"] == 0

        async with sessions() as db:
            assert (await db.execute(select(func.count(Topic.id)))).scalar_one() == 4          # 1 old + 3 new
            assert (await db.execute(select(func.count(Lesson.id)))).scalar_one() == 15        # 1 old + 14 new
            kept = (await db.execute(select(Lesson).where(Lesson.title == "Bài 1.1: Khái niệm"))).scalar_one()
            assert kept.content == hand_made                                                   # untouched

        second = await seed.seed_multimedia_course()                                           # idempotent
        assert second["added_topics"] == 0 and second["added_lessons"] == 0 and second["updated_lessons"] == 0

        # A shipped earlier text is replaced; a teacher's edit is kept.
        shipped_old = "# Bản cũ đã phát hành\n\n**Mục tiêu:** cũ\n"
        teacher_edit = "# Thầy/cô sửa\n\n**Mục tiêu:** riêng\n"
        first_file, first_title = seed.CURRICULUM[0][3][0][0], seed.CURRICULUM[0][3][0][1]
        second_file, second_title = seed.CURRICULUM[0][3][1][0], seed.CURRICULUM[0][3][1][1]
        monkeypatch.setattr(lesson_upgrade, "KNOWN_DRAFT_HASHES", {
            f"{seed.COURSE_DIR}/{first_file}": (lesson_upgrade.digest(shipped_old),),
        })
        async with sessions() as db:
            for title, text in ((first_title, shipped_old), (second_title, teacher_edit)):
                lesson = (await db.execute(select(Lesson).where(Lesson.title == title))).scalar_one()
                lesson.content = text
            await db.commit()
        third = await seed.seed_multimedia_course()
        assert third["updated_lessons"] == 1
        async with sessions() as db:
            replaced = (await db.execute(select(Lesson).where(Lesson.title == first_title))).scalar_one()
            kept_edit = (await db.execute(select(Lesson).where(Lesson.title == second_title))).scalar_one()
            assert replaced.content == (seed.CONTENT_DIR / first_file).read_text(encoding="utf-8")
            assert kept_edit.content == teacher_edit
    finally:
        await engine.dispose()
