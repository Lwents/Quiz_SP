"""What happens to a teacher's courses when the account changes."""

import uuid

from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.teaching.models import SubjectTeacher


async def release_teacher(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Drop the course assignments. Classes go to the other teachers of the course."""
    await db.execute(delete(SubjectTeacher).where(SubjectTeacher.user_id == user_id))
