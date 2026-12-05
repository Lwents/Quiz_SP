"""Learners read questions without a verified answer key and propose answers; staff review them.

Open questions are those with config.answer_source == "unverified" that belong to a
non-archived quiz of a course the learner may open. Only presentation fields leave
the server for learners; accepting a suggestion writes it into the answer key.
"""

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.rate_limit import limiter
from app.features.accounts.models import User, UserRole
from app.features.answer_suggestions import logic
from app.features.answer_suggestions.models import AnswerSuggestion, SuggestionStatus
from app.features.auth.deps import get_current_user, require_role
from app.features.courses.access import blocked_subject_ids
from app.features.quizzes.models import Question, Quiz, QuizQuestion, QuizStatus
from app.features.quizzes.student_view import student_question_config

router = APIRouter(prefix="/answer-suggestions", tags=["answer-suggestions"])


def _error(code: int, key: str, message: str) -> HTTPException:
    return HTTPException(status_code=code, detail={"error": {"code": key, "message": message}})


class SuggestionIn(BaseModel):
    answer: Any
    note: Optional[str] = Field(default=None, max_length=500)

    @field_validator("note")
    @classmethod
    def strip_note(cls, value):
        return (value or "").strip() or None


async def _open_rows(db: AsyncSession, user: User):
    """(question, quiz) for open questions the user may read, in quiz order."""
    blocked = await blocked_subject_ids(db, user)
    rows = (await db.execute(
        select(Question, Quiz, QuizQuestion.order)
        .join(QuizQuestion, QuizQuestion.question_id == Question.id)
        .join(Quiz, Quiz.id == QuizQuestion.quiz_id)
        .options(selectinload(Quiz.topic), selectinload(Quiz.subject))
        .where(Quiz.status != QuizStatus.ARCHIVED, Question.config["answer_source"].astext == logic.UNVERIFIED)
        .order_by(Quiz.title, QuizQuestion.order)
    )).all()
    out = []
    for question, quiz, _ in rows:
        subject_id = quiz.subject_id or (quiz.topic.subject_id if quiz.topic else None)
        if subject_id in blocked:
            continue
        out.append((question, quiz))
    return out


def _learner_config(question: Question) -> dict:
    config = student_question_config(question.type, question.config, question.id)
    if logic.kind_of(question.type) == "matching" and not config.get("left_items"):
        left, right = logic.matching_sides(question.config or {})
        config["left_items"], config["right_items"] = left, sorted(right)
    return config


@router.get("/open")
async def list_open_questions(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    rows = await _open_rows(db, user)
    ids = [q.id for q, _ in rows]
    mine = {}
    counts = {}
    if ids:
        mine = {s.question_id: s for s in (await db.execute(
            select(AnswerSuggestion).where(AnswerSuggestion.user_id == user.id, AnswerSuggestion.question_id.in_(ids))
        )).scalars()}
        counts = dict((await db.execute(
            select(AnswerSuggestion.question_id, func.count()).where(AnswerSuggestion.question_id.in_(ids))
            .group_by(AnswerSuggestion.question_id)
        )).all())
    groups: dict = {}
    for question, quiz in rows:
        group = groups.setdefault(quiz.id, {
            "quiz_id": str(quiz.id), "quiz_title": quiz.title,
            "subject_name": quiz.subject.name if quiz.subject else None, "questions": [],
        })
        own = mine.get(question.id)
        group["questions"].append({
            "id": str(question.id),
            "type": logic.kind_of(question.type),
            "content": question.content,
            "config": _learner_config(question),
            # For unverified questions the explanation only lists answers already graded wrong.
            "explanation": question.explanation,
            "suggestion_count": counts.get(question.id, 0),
            "my_suggestion": None if own is None else {
                "answer": own.answer, "note": own.note, "status": own.status.value,
                "answer_text": logic.describe_answer(question.type, question.config, own.answer),
            },
        })
    return {"total": len(rows), "groups": list(groups.values())}


@router.post("/questions/{question_id}")
async def suggest_answer(question_id: uuid.UUID, data: SuggestionIn,
                         db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    limiter.check(("answer-suggestion", str(user.id)), 30, 60)
    row = next(((q, z) for q, z in await _open_rows(db, user) if q.id == question_id), None)
    if row is None:
        raise _error(status.HTTP_404_NOT_FOUND, "QUESTION_NOT_OPEN", "Câu hỏi không còn nhận đề xuất đáp án.")
    question = row[0]
    try:
        answer = logic.normalize_answer(question.type, question.config, data.answer)
    except ValueError as exc:
        raise _error(status.HTTP_422_UNPROCESSABLE_ENTITY, "INVALID_ANSWER", str(exc))
    suggestion = (await db.execute(select(AnswerSuggestion).where(
        AnswerSuggestion.question_id == question.id, AnswerSuggestion.user_id == user.id
    ))).scalar_one_or_none()
    if suggestion is None:
        suggestion = AnswerSuggestion(question_id=question.id, user_id=user.id, answer=answer)
        db.add(suggestion)
    suggestion.answer = answer
    suggestion.note = data.note
    suggestion.status = SuggestionStatus.PENDING
    suggestion.reviewed_by = None
    suggestion.reviewed_at = None
    await db.commit()
    return {"status": suggestion.status.value, "answer": answer,
            "answer_text": logic.describe_answer(question.type, question.config, answer)}


@router.get("")
async def list_suggestions(status_filter: Optional[SuggestionStatus] = None, db: AsyncSession = Depends(get_db),
                           staff: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))):
    query = (select(AnswerSuggestion, Question, User)
             .join(Question, Question.id == AnswerSuggestion.question_id)
             .join(User, User.id == AnswerSuggestion.user_id)
             .order_by(AnswerSuggestion.updated_at.desc()))
    if status_filter:
        query = query.where(AnswerSuggestion.status == status_filter)
    rows = (await db.execute(query.limit(500))).all()
    qids = {q.id for _, q, _ in rows}
    quiz_titles: dict = {}
    if qids:
        for qid, title in (await db.execute(
            select(QuizQuestion.question_id, Quiz.title).join(Quiz, Quiz.id == QuizQuestion.quiz_id)
            .where(QuizQuestion.question_id.in_(qids))
        )).all():
            quiz_titles.setdefault(qid, []).append(title)
    return [{
        "id": str(s.id), "status": s.status.value, "created_at": s.created_at, "updated_at": s.updated_at,
        "note": s.note, "answer": s.answer,
        "answer_text": logic.describe_answer(q.type, q.config, s.answer),
        "user": {"full_name": u.full_name, "email": u.email},
        "question": {
            "id": str(q.id), "type": logic.kind_of(q.type), "content": q.content,
            "image_url": (q.config or {}).get("image_url"), "explanation": q.explanation,
            "still_open": logic.is_open(q.config), "quizzes": quiz_titles.get(q.id, []),
        },
    } for s, q, u in rows]


async def _review(db: AsyncSession, suggestion_id: uuid.UUID, staff: User):
    suggestion = await db.get(AnswerSuggestion, suggestion_id)
    if suggestion is None:
        raise _error(status.HTTP_404_NOT_FOUND, "SUGGESTION_NOT_FOUND", "Không tìm thấy đề xuất.")
    suggestion.reviewed_by = staff.id
    suggestion.reviewed_at = datetime.now(timezone.utc)
    return suggestion


@router.post("/{suggestion_id}/accept")
async def accept_suggestion(suggestion_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                            staff: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))):
    suggestion = await _review(db, suggestion_id, staff)
    question = await db.get(Question, suggestion.question_id)
    try:
        answer = logic.normalize_answer(question.type, question.config, suggestion.answer)
        question.config = logic.apply_answer(question.type, question.config, answer)
    except ValueError as exc:
        raise _error(status.HTTP_422_UNPROCESSABLE_ENTITY, "INVALID_ANSWER", str(exc))
    question.explanation = logic.accepted_explanation(question.explanation)
    suggestion.status = SuggestionStatus.ACCEPTED
    # The key is now set: close the other pending proposals for this question.
    for other in (await db.execute(select(AnswerSuggestion).where(
        AnswerSuggestion.question_id == question.id, AnswerSuggestion.id != suggestion.id,
        AnswerSuggestion.status == SuggestionStatus.PENDING,
    ))).scalars():
        other.status = SuggestionStatus.REJECTED
        other.reviewed_by = staff.id
        other.reviewed_at = suggestion.reviewed_at
    await db.commit()
    return {"status": suggestion.status.value, "question_id": str(question.id)}


@router.post("/{suggestion_id}/reject")
async def reject_suggestion(suggestion_id: uuid.UUID, db: AsyncSession = Depends(get_db),
                            staff: User = Depends(require_role(UserRole.TEACHER, UserRole.ADMIN))):
    suggestion = await _review(db, suggestion_id, staff)
    suggestion.status = SuggestionStatus.REJECTED
    await db.commit()
    return {"status": suggestion.status.value}
