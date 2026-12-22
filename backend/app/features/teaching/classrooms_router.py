"""Classes: teachers run them, students join them and see the work given to them."""

import secrets
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.rate_limit import limiter
from app.features.accounts.models import User, UserRole
from app.features.admin.models import AuditLog
from app.features.auth.deps import get_current_user, require_role
from app.features.courses.models import Subject
from app.features.quizzes.models import Quiz, QuizStatus
from app.features.teaching.access import ensure_manages_subject, own_classes, quiz_subject_id
from app.features.teaching.models import Classroom, ClassroomAssignment, ClassroomMember, SubjectTeacher
from app.features.teaching.results import attempts_by_student_and_quiz, summarize
from app.features.teaching.schemas import (
    AddMembers, AssignmentCreate, AssignmentUpdate, ClassroomCreate, ClassroomUpdate, JoinRequest,
)

router = APIRouter(prefix="/classrooms", tags=["classrooms"])
staff_only = require_role(UserRole.TEACHER, UserRole.ADMIN)

# No 0/O or 1/I/L: students often copy the code from a projector.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 8
MAX_MEMBERS = 500


def new_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))


def require_student(user: User) -> None:
    if user.role != UserRole.STUDENT:
        raise HTTPException(403, "Chỉ học viên mới tham gia lớp.")


async def managed_class(db: AsyncSession, user: User, classroom_id: uuid.UUID, *, lock: bool = False) -> Classroom:
    """The class, or 404 when it does not exist or is not this teacher's."""
    query = select(Classroom).where(Classroom.id == classroom_id)
    if user.role != UserRole.ADMIN:
        query = query.where(own_classes(user))
    classroom = (await db.execute(query.with_for_update() if lock else query)).scalar_one_or_none()
    if classroom is None:
        raise HTTPException(404, "Không tìm thấy lớp học.")
    return classroom


def ensure_open(classroom: Classroom) -> None:
    if classroom.is_archived:
        raise HTTPException(409, "Lớp đã lưu trữ. Hãy mở lại lớp trước khi thay đổi.")


async def valid_teacher(db: AsyncSession, teacher_id: uuid.UUID, subject_id: uuid.UUID) -> uuid.UUID:
    found = (await db.execute(select(User.id).join(SubjectTeacher, SubjectTeacher.user_id == User.id).where(
        User.id == teacher_id, User.role == UserRole.TEACHER, User.is_active.is_(True),
        SubjectTeacher.subject_id == subject_id))).scalar_one_or_none()
    if found is None:
        raise HTTPException(400, "Giáo viên này chưa được giao môn của lớp.")
    return found


async def class_cards(db: AsyncSession, condition) -> list:
    query = (select(Classroom, Subject.name, User.full_name)
             .join(Subject, Subject.id == Classroom.subject_id)
             .outerjoin(User, User.id == Classroom.teacher_id)
             .order_by(Classroom.is_archived, Subject.name, Classroom.name))
    rows = (await db.execute(query if condition is None else query.where(condition))).all()
    ids = [classroom.id for classroom, _, _ in rows]

    async def counts(model):
        if not ids:
            return {}
        return dict((await db.execute(select(model.classroom_id, func.count(model.id))
                                      .where(model.classroom_id.in_(ids)).group_by(model.classroom_id))).all())

    members, assignments = await counts(ClassroomMember), await counts(ClassroomAssignment)
    return [{
        "id": str(c.id), "name": c.name, "description": c.description, "is_archived": c.is_archived,
        "join_code": c.join_code, "created_at": c.created_at,
        "subject": {"id": str(c.subject_id), "name": subject_name},
        "teacher": {"id": str(c.teacher_id), "full_name": teacher_name} if c.teacher_id else None,
        "member_count": members.get(c.id, 0), "assignment_count": assignments.get(c.id, 0),
    } for c, subject_name, teacher_name in rows]


async def class_assignments(db: AsyncSession, classroom_ids) -> list:
    if not classroom_ids:
        return []
    return (await db.execute(select(ClassroomAssignment, Quiz).join(Quiz, Quiz.id == ClassroomAssignment.quiz_id)
                             .where(ClassroomAssignment.classroom_id.in_(classroom_ids))
                             .order_by(ClassroomAssignment.created_at))).all()


def assignment_out(assignment: ClassroomAssignment, quiz: Quiz) -> dict:
    return {"id": str(assignment.id), "quiz_id": str(quiz.id), "quiz_title": quiz.title, "quiz_status": quiz.status.value,
            "duration_minutes": quiz.duration_minutes, "max_attempts": quiz.max_attempts,
            "assigned_at": assignment.created_at, "due_at": assignment.due_at}


# ---- Students -------------------------------------------------------------

@router.get("/mine")
async def my_classes(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    """The student's active classes with their work and how far they got."""
    if user.role != UserRole.STUDENT:
        return []
    rows = (await db.execute(
        select(Classroom, Subject.name, User.full_name)
        .join(ClassroomMember, ClassroomMember.classroom_id == Classroom.id)
        .join(Subject, Subject.id == Classroom.subject_id)
        .outerjoin(User, User.id == Classroom.teacher_id)
        .where(ClassroomMember.user_id == user.id, Classroom.is_archived.is_(False))
        .order_by(Classroom.name))).all()
    assignments = [(a, q) for a, q in await class_assignments(db, [c.id for c, _, _ in rows]) if q.status == QuizStatus.PUBLISHED]
    attempts = await attempts_by_student_and_quiz(db, [user.id], {q.id for _, q in assignments})
    by_class: dict = {}
    for a, q in assignments:
        by_class.setdefault(a.classroom_id, []).append(
            {**assignment_out(a, q), "result": summarize(a, attempts.get((user.id, q.id), []))})
    return [{"id": str(c.id), "name": c.name, "description": c.description,
             "subject": {"id": str(c.subject_id), "name": subject_name}, "teacher_name": teacher_name,
             "assignments": by_class.get(c.id, [])} for c, subject_name, teacher_name in rows]


@router.post("/join")
async def join_class(body: JoinRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    require_student(user)
    limiter.check(("class-join", str(user.id)), 10, 600)
    code = "".join(body.code.split()).upper()
    classroom = (await db.execute(select(Classroom).where(Classroom.join_code == code, Classroom.is_archived.is_(False))
                                  .with_for_update())).scalar_one_or_none()
    if classroom is None:
        raise HTTPException(404, "Mã lớp không đúng hoặc lớp đã đóng.")
    result = {"id": str(classroom.id), "name": classroom.name}
    member_ids = set((await db.execute(select(ClassroomMember.user_id).where(
        ClassroomMember.classroom_id == classroom.id))).scalars().all())
    if user.id not in member_ids:
        if len(member_ids) >= MAX_MEMBERS:
            raise HTTPException(409, "Lớp đã đủ số học viên tối đa.")
        db.add(ClassroomMember(classroom_id=classroom.id, user_id=user.id))
        await db.commit()
    return result


@router.delete("/{classroom_id}/membership", status_code=status.HTTP_204_NO_CONTENT)
async def leave_class(classroom_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await db.execute(delete(ClassroomMember).where(ClassroomMember.classroom_id == classroom_id,
                                                   ClassroomMember.user_id == user.id))
    await db.commit()


# ---- Teachers -------------------------------------------------------------

@router.get("")
async def list_classes(db: AsyncSession = Depends(get_db), user: User = Depends(staff_only)):
    return await class_cards(db, None if user.role == UserRole.ADMIN else own_classes(user))


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_class(body: ClassroomCreate, db: AsyncSession = Depends(get_db), user: User = Depends(staff_only)):
    if await db.get(Subject, body.subject_id) is None:
        raise HTTPException(404, "Không tìm thấy môn học.")
    await ensure_manages_subject(db, user, body.subject_id)
    if user.role == UserRole.TEACHER:
        teacher_id: Optional[uuid.UUID] = user.id
    elif body.teacher_id is not None:
        teacher_id = await valid_teacher(db, body.teacher_id, body.subject_id)
    else:
        raise HTTPException(400, "Hãy chọn giáo viên phụ trách lớp.")
    actor = (user.id, user.email)
    for _ in range(5):
        classroom = Classroom(name=body.name, description=(body.description or "").strip() or None,
                              subject_id=body.subject_id, teacher_id=teacher_id, join_code=new_code())
        db.add(classroom)
        db.add(AuditLog(user_id=actor[0], email=actor[1], action="classroom_created"))
        try:
            await db.commit()
        except IntegrityError:  # the random code was already taken
            await db.rollback()
            continue
        await db.refresh(classroom)
        return (await class_cards(db, Classroom.id == classroom.id))[0]
    raise HTTPException(503, "Chưa tạo được mã lớp. Hãy thử lại.")


@router.get("/{classroom_id}")
async def class_detail(classroom_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(staff_only)):
    """Members, assignments and the result of every member for every assignment."""
    await managed_class(db, user, classroom_id)
    card = (await class_cards(db, Classroom.id == classroom_id))[0]
    members = (await db.execute(select(User, ClassroomMember.created_at)
                                .join(ClassroomMember, ClassroomMember.user_id == User.id)
                                .where(ClassroomMember.classroom_id == classroom_id, User.role == UserRole.STUDENT)
                                .order_by(User.full_name, User.email))).all()
    assignments = await class_assignments(db, [classroom_id])
    attempts = await attempts_by_student_and_quiz(db, [u.id for u, _ in members], [q.id for _, q in assignments])
    return {
        **card,
        "assignments": [assignment_out(a, q) for a, q in assignments],
        "members": [{
            "id": str(u.id), "full_name": u.full_name, "email": u.email, "is_active": u.is_active, "joined_at": joined_at,
            "results": {str(a.id): summarize(a, attempts.get((u.id, q.id), [])) for a, q in assignments},
        } for u, joined_at in members],
    }


@router.patch("/{classroom_id}")
async def update_class(classroom_id: uuid.UUID, body: ClassroomUpdate, db: AsyncSession = Depends(get_db),
                       user: User = Depends(staff_only)):
    classroom = await managed_class(db, user, classroom_id, lock=True)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("teacher_id") is not None and changes["teacher_id"] != classroom.teacher_id:
        if user.role != UserRole.ADMIN:
            raise HTTPException(403, "Chỉ quản trị viên được chuyển lớp cho giáo viên khác.")
        classroom.teacher_id = await valid_teacher(db, changes["teacher_id"], classroom.subject_id)
        db.add(AuditLog(user_id=user.id, email=user.email, action="classroom_transferred"))
    if changes.get("name") is not None:
        classroom.name = changes["name"]
    if "description" in changes:
        classroom.description = (changes["description"] or "").strip() or None
    if changes.get("is_archived") is not None:
        classroom.is_archived = changes["is_archived"]
    await db.commit()
    return (await class_cards(db, Classroom.id == classroom_id))[0]


@router.delete("/{classroom_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_class(classroom_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(staff_only)):
    """Remove the class only; the attempts of its students stay."""
    await db.delete(await managed_class(db, user, classroom_id, lock=True))
    db.add(AuditLog(user_id=user.id, email=user.email, action="classroom_deleted"))
    await db.commit()


@router.post("/{classroom_id}/join-code")
async def rotate_join_code(classroom_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(staff_only)):
    classroom = await managed_class(db, user, classroom_id, lock=True)
    code = new_code()
    classroom.join_code = code
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(503, "Chưa tạo được mã lớp. Hãy thử lại.")
    return {"join_code": code}


@router.post("/{classroom_id}/members")
async def add_members(classroom_id: uuid.UUID, body: AddMembers, db: AsyncSession = Depends(get_db),
                      user: User = Depends(staff_only)):
    ensure_open(await managed_class(db, user, classroom_id, lock=True))
    wanted = list(dict.fromkeys(e.strip().lower() for e in body.emails))
    students = {email.lower(): user_id for user_id, email in (await db.execute(
        select(User.id, User.email).where(func.lower(User.email).in_(wanted), User.role == UserRole.STUDENT,
                                          User.is_active.is_(True)))).all()}
    current = set((await db.execute(select(ClassroomMember.user_id).where(
        ClassroomMember.classroom_id == classroom_id))).scalars().all())
    added = [e for e in wanted if e in students and students[e] not in current]
    if len(current) + len(added) > MAX_MEMBERS:
        raise HTTPException(409, f"Mỗi lớp có tối đa {MAX_MEMBERS} học viên.")
    for email in added:
        db.add(ClassroomMember(classroom_id=classroom_id, user_id=students[email]))
    await db.commit()
    return {"added": added, "already_in_class": [e for e in wanted if e in students and e not in added],
            "not_found": [e for e in wanted if e not in students]}


@router.delete("/{classroom_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(classroom_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                        user: User = Depends(staff_only)):
    await managed_class(db, user, classroom_id)
    await db.execute(delete(ClassroomMember).where(ClassroomMember.classroom_id == classroom_id,
                                                   ClassroomMember.user_id == user_id))
    await db.commit()


@router.post("/{classroom_id}/assignments", status_code=status.HTTP_201_CREATED)
async def assign_quiz(classroom_id: uuid.UUID, body: AssignmentCreate, db: AsyncSession = Depends(get_db),
                      user: User = Depends(staff_only)):
    classroom = await managed_class(db, user, classroom_id, lock=True)
    ensure_open(classroom)
    quiz = await db.get(Quiz, body.quiz_id)
    if quiz is None or await quiz_subject_id(db, quiz) != classroom.subject_id:
        raise HTTPException(400, "Đề này không thuộc môn của lớp.")
    if quiz.status != QuizStatus.PUBLISHED:
        raise HTTPException(400, "Chỉ giao được đề đã xuất bản.")
    assignment = ClassroomAssignment(classroom_id=classroom_id, quiz_id=quiz.id, due_at=body.due_at, assigned_by=user.id)
    db.add(assignment)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "Đề này đã được giao cho lớp.")
    await db.refresh(assignment)
    await db.refresh(quiz)
    return assignment_out(assignment, quiz)


async def _assignment(db: AsyncSession, user: User, classroom_id: uuid.UUID, assignment_id: uuid.UUID) -> ClassroomAssignment:
    await managed_class(db, user, classroom_id)
    assignment = await db.get(ClassroomAssignment, assignment_id)
    if assignment is None or assignment.classroom_id != classroom_id:
        raise HTTPException(404, "Không tìm thấy bài đã giao.")
    return assignment


@router.patch("/{classroom_id}/assignments/{assignment_id}")
async def change_due_date(classroom_id: uuid.UUID, assignment_id: uuid.UUID, body: AssignmentUpdate,
                          db: AsyncSession = Depends(get_db), user: User = Depends(staff_only)):
    assignment = await _assignment(db, user, classroom_id, assignment_id)
    assignment.due_at = body.due_at
    await db.commit()
    return {"id": str(assignment_id), "due_at": body.due_at}


@router.delete("/{classroom_id}/assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def withdraw_assignment(classroom_id: uuid.UUID, assignment_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                              user: User = Depends(staff_only)):
    await db.delete(await _assignment(db, user, classroom_id, assignment_id))
    await db.commit()
