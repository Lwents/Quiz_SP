"""Server-side enforcement of per-course access passwords.

A course (subject) is locked when it has a SubjectAccess row. Students must unlock it
once with the password; the unlock is stored per user and bound to the current
password hash. Teachers and admins always have access. Every content endpoint calls
these helpers, so hiding things in the UI is never the only protection.
"""

import hmac
import uuid
from typing import Iterable, Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import password_fingerprint
from app.features.courses.models import SubjectAccess, SubjectUnlock
from app.features.quizzes.models import Quiz
from app.features.courses.models import Subject, Topic
from app.features.accounts.models import User, UserRole

MIN_COURSE_PASSWORD_LENGTH = 6
MAX_COURSE_PASSWORD_BYTES = 72  # bcrypt limit


def is_staff(user: User) -> bool:
    return user.role in (UserRole.TEACHER, UserRole.ADMIN)


def unlock_matches(unlock: Optional[SubjectUnlock], access: Optional[SubjectAccess]) -> bool:
    if access is None:
        return True
    return bool(unlock and hmac.compare_digest(unlock.password_fp, password_fingerprint(access.password_hash)))


async def course_access_state(db: AsyncSession, user: User, subject_ids: Iterable[uuid.UUID]) -> dict:
    """Return {subject_id: (is_locked, has_access)} for the given subjects."""
    ids = {sid for sid in subject_ids if sid is not None}
    if not ids:
        return {}
    accesses = {row.subject_id: row for row in (await db.execute(
        select(SubjectAccess).where(SubjectAccess.subject_id.in_(ids)))).scalars().all()}
    unlocks = {}
    if accesses and not is_staff(user):
        unlocks = {row.subject_id: row for row in (await db.execute(
            select(SubjectUnlock).where(SubjectUnlock.user_id == user.id,
                                        SubjectUnlock.subject_id.in_(list(accesses))))).scalars().all()}
    state = {}
    for sid in ids:
        access = accesses.get(sid)
        locked = access is not None
        state[sid] = (locked, (not locked) or is_staff(user) or unlock_matches(unlocks.get(sid), access))
    return state


async def blocked_subject_ids(db: AsyncSession, user: User) -> set:
    """Locked subjects this user has not unlocked (always empty for staff)."""
    if is_staff(user):
        return set()
    locked_ids = (await db.execute(select(SubjectAccess.subject_id))).scalars().all()
    state = await course_access_state(db, user, locked_ids)
    return {sid for sid, (_, has_access) in state.items() if not has_access}


def course_locked_error(subject: Optional[Subject], subject_id: uuid.UUID) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={"error": {
            "code": "COURSE_LOCKED",
            "message": "Khóa học này đã được khóa. Hãy nhập mật khẩu để vào học.",
            "subject_id": str(subject_id),
            "subject_name": subject.name if subject else None,
        }},
    )


async def ensure_subject_access(db: AsyncSession, user: User, subject_id: Optional[uuid.UUID]) -> None:
    if subject_id is None or is_staff(user):
        return
    state = await course_access_state(db, user, [subject_id])
    if subject_id in state and not state[subject_id][1]:
        raise course_locked_error(await db.get(Subject, subject_id), subject_id)


async def quiz_subject_id(db: AsyncSession, quiz: Quiz) -> Optional[uuid.UUID]:
    if quiz.subject_id is not None:
        return quiz.subject_id
    if quiz.topic_id is not None:
        topic = await db.get(Topic, quiz.topic_id)
        return topic.subject_id if topic else None
    return None


async def ensure_quiz_access(db: AsyncSession, user: User, quiz: Quiz) -> None:
    if is_staff(user):
        return
    await ensure_subject_access(db, user, await quiz_subject_id(db, quiz))


def validate_new_course_password(password: str) -> None:
    if len(password) < MIN_COURSE_PASSWORD_LENGTH:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "COURSE_PASSWORD_TOO_SHORT",
                              "message": f"Mật khẩu khóa học phải có ít nhất {MIN_COURSE_PASSWORD_LENGTH} ký tự"}},
        )
    if len(password.encode("utf-8")) > MAX_COURSE_PASSWORD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "COURSE_PASSWORD_TOO_LONG",
                              "message": "Mật khẩu khóa học quá dài (tối đa 72 byte)"}},
        )
    if password != password.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "COURSE_PASSWORD_WHITESPACE",
                              "message": "Mật khẩu khóa học không được bắt đầu hoặc kết thúc bằng khoảng trắng"}},
        )
