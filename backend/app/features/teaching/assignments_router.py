"""Administrators decide which courses each teacher is responsible for."""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.features.accounts.models import User, UserRole
from app.features.admin.models import AuditLog
from app.features.auth.deps import require_role
from app.features.courses.models import Subject
from app.features.teaching.models import Classroom, SubjectTeacher
from app.features.teaching.schemas import SubjectAssignment

router = APIRouter(prefix="/teaching", tags=["teaching"])
admin_only = require_role(UserRole.ADMIN)


@router.get("/teachers")
async def list_teachers(db: AsyncSession = Depends(get_db), _: User = Depends(admin_only)):
    teachers = (await db.execute(select(User).where(User.role == UserRole.TEACHER).order_by(User.full_name))).scalars().all()
    subjects: dict = {}
    for user_id, subject_id in (await db.execute(select(SubjectTeacher.user_id, SubjectTeacher.subject_id))).all():
        subjects.setdefault(user_id, []).append(str(subject_id))
    return [{"id": str(t.id), "full_name": t.full_name, "email": t.email, "is_active": t.is_active,
             "subject_ids": subjects.get(t.id, [])} for t in teachers]


@router.put("/teachers/{user_id}/subjects")
async def set_teacher_subjects(user_id: uuid.UUID, body: SubjectAssignment, db: AsyncSession = Depends(get_db),
                               admin: User = Depends(admin_only)):
    """Replace the courses of one teacher."""
    # Locking the account keeps two administrators from interleaving their changes.
    teacher = (await db.execute(select(User).where(User.id == user_id).with_for_update())).scalar_one_or_none()
    if teacher is None or teacher.role != UserRole.TEACHER:
        raise HTTPException(404, "Không tìm thấy tài khoản giáo viên.")
    wanted = set(body.subject_ids)
    known = set((await db.execute(select(Subject.id).where(Subject.id.in_(wanted)))).scalars().all()) if wanted else set()
    if known != wanted:
        raise HTTPException(400, "Có môn học không tồn tại.")
    current = set((await db.execute(select(SubjectTeacher.subject_id).where(SubjectTeacher.user_id == user_id))).scalars().all())
    dropped = current - wanted
    if dropped:
        running = (await db.execute(select(func.count(Classroom.id)).where(
            Classroom.teacher_id == user_id, Classroom.subject_id.in_(dropped), Classroom.is_archived.is_(False)))).scalar_one()
        if running:
            raise HTTPException(409, f"Giáo viên còn {running} lớp đang mở ở môn bị bỏ. Hãy chuyển lớp cho giáo viên khác hoặc lưu trữ lớp trước.")
        await db.execute(delete(SubjectTeacher).where(SubjectTeacher.user_id == user_id, SubjectTeacher.subject_id.in_(dropped)))
    for subject_id in wanted - current:
        db.add(SubjectTeacher(subject_id=subject_id, user_id=user_id, assigned_by=admin.id))
    db.add(AuditLog(user_id=admin.id, email=admin.email, action="teacher_subjects_set"))
    await db.commit()
    return {"subject_ids": [str(s) for s in wanted]}
