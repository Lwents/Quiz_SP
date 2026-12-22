import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.features.quizzes.models import Question, QuestionType
from app.features.quizzes.models import DifficultyLevel
from app.features.accounts.models import User, UserRole
from app.features.quizzes.schemas import QuestionCreate, QuestionUpdate, QuestionTeacherResponse
from app.features.auth.deps import require_role
from app.features.teaching.access import ensure_edits_question, ensure_reads_question, visible_question_filter

router = APIRouter(prefix="/questions", tags=["questions"])


@router.get("", response_model=List[QuestionTeacherResponse])
async def list_questions(
    type: Optional[QuestionType] = None,
    difficulty: Optional[DifficultyLevel] = None,
    search: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))
):
    query = select(Question)
    visible = visible_question_filter(current_user)
    if visible is not None:
        query = query.where(visible)
    if type:
        query = query.where(Question.type == type)
    if difficulty:
        query = query.where(Question.difficulty == difficulty)
    if search:
        query = query.where(Question.content.ilike(f"%{search}%"))

    query = query.order_by(Question.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("", response_model=QuestionTeacherResponse, status_code=status.HTTP_201_CREATED)
async def create_question(
    q_in: QuestionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))
):
    question = Question(
        **q_in.model_dump(),
        created_by=current_user.id
    )
    db.add(question)
    await db.commit()
    await db.refresh(question)
    return question


@router.get("/{question_id}", response_model=QuestionTeacherResponse)
async def get_question(
    question_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))
):
    question = await db.get(Question, question_id)
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "QUESTION_NOT_FOUND", "message": "Question not found"}}
        )
    await ensure_reads_question(db, current_user, question)
    return question


@router.patch("/{question_id}", response_model=QuestionTeacherResponse)
async def update_question(
    question_id: uuid.UUID,
    q_in: QuestionUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))
):
    question = await db.get(Question, question_id)
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "QUESTION_NOT_FOUND", "message": "Question not found"}}
        )
    await ensure_edits_question(db, current_user, question)

    for field, val in q_in.model_dump(exclude_unset=True).items():
        setattr(question, field, val)

    await db.commit()
    await db.refresh(question)
    return question


@router.delete("/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(
    question_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))
):
    question = await db.get(Question, question_id)
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": {"code": "QUESTION_NOT_FOUND", "message": "Question not found"}}
        )
    await ensure_edits_question(db, current_user, question)

    # Bảo vệ dữ liệu lịch sử thi: nếu câu hỏi này đã có trong lượt làm bài của học sinh thì không được xóa
    from app.features.attempts.models import AttemptAnswer
    from sqlalchemy import func
    ans_res = await db.execute(
        select(func.count(AttemptAnswer.id)).where(AttemptAnswer.question_id == question_id)
    )
    ans_count = ans_res.scalar() or 0
    if ans_count > 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "error": {
                    "code": "QUESTION_HAS_ATTEMPTS",
                    "message": f"Câu hỏi này đã được ghi nhận trong {ans_count} bài làm của học sinh. Không thể xóa để đảm bảo tính toàn vẹn của lịch sử và kết quả thi."
                }
            }
        )

    await db.delete(question)
    await db.commit()
    return None
