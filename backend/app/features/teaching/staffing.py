"""What happens to a teacher's work when the account stops being a teacher."""

import uuid

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.teaching.models import Classroom, SubjectTeacher


async def release_teacher(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Drop the course assignments; refuse while classes would be left without a teacher."""
    running = (await db.execute(select(func.count(Classroom.id)).where(
        Classroom.teacher_id == user_id, Classroom.is_archived.is_(False)))).scalar_one()
    if running:
        raise HTTPException(409, f"Giáo viên còn {running} lớp đang mở. Hãy chuyển lớp cho giáo viên khác hoặc lưu trữ lớp trước.")
    await db.execute(delete(SubjectTeacher).where(SubjectTeacher.user_id == user_id))
