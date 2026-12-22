"""Server-side enforcement of per-course access passwords.

A course (subject) is locked when it has a SubjectAccess row. Students must unlock it
once with the password; the unlock is stored per user and bound to the current
password hash. A student in an active class of the course needs no password. Admins
open everything, teachers only the courses assigned to them. Every content endpoint
calls these helpers, so hiding things in the UI is never the only protection.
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
from app.features.courses.models import Subject
from app.features.accounts.models import User, UserRole
from app.features.teaching.access import class_subject_ids, ensure_manages_subject, managed_subject_ids, quiz_subject_id

MIN_COURSE_PASSWORD_LENGTH = 6
MAX_COURSE_PASSWORD_BYTES = 72  # bcrypt limit


def is_admin(user: User) -> bool:
    return user.role == UserRole.ADMIN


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
    if is_admin(user):
        return {sid: (sid in accesses, True) for sid in ids}
    if user.role == UserRole.TEACHER:
        managed = await managed_subject_ids(db, user)
        return {sid: (sid in accesses, sid in managed) for sid in ids}
    unlocks, in_class = {}, set()
    if accesses:
        unlocks = {row.subject_id: row for row in (await db.execute(
            select(SubjectUnlock).where(SubjectUnlock.user_id == user.id,
                                        SubjectUnlock.subject_id.in_(list(accesses))))).scalars().all()}
        in_class = await class_subject_ids(db, user)
    return {sid: (sid in accesses, sid in in_class or unlock_matches(unlocks.get(sid), accesses.get(sid))) for sid in ids}


async def blocked_subject_ids(db: AsyncSession, user: User) -> set:
    """Subjects whose content this user may not open (always empty for administrators)."""
    if is_admin(user):
        return set()
    # Only a password closes a course for students; teachers see nothing but their own courses.
    candidates = select(Subject.id) if user.role == UserRole.TEACHER else select(SubjectAccess.subject_id)
    state = await course_access_state(db, user, (await db.execute(candidates)).scalars().all())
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
    if is_admin(user):
        return
    if user.role == UserRole.TEACHER:
        await ensure_manages_subject(db, user, subject_id)
        return
    if subject_id is None:
        return
    state = await course_access_state(db, user, [subject_id])
    if subject_id in state and not state[subject_id][1]:
        raise course_locked_error(await db.get(Subject, subject_id), subject_id)


async def ensure_quiz_access(db: AsyncSession, user: User, quiz: Quiz) -> None:
    if is_admin(user):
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
