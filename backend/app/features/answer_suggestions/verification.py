"""Drive Learning2ne1 verification through the private TTDPT worker."""

import asyncio
from datetime import datetime, timedelta, timezone
import logging
import re
from urllib.parse import urlsplit
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select, update

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.features.answer_suggestions import logic
from app.features.answer_suggestions.models import AnswerSuggestion, AnswerVerification, SuggestionStatus
from app.features.quizzes.models import Question, Quiz, QuizQuestion, QuizStatus
from app.features.ttdpt_tools import router as worker
from app.features.ttdpt_tools.identity import UpstreamIdentity

MAX_ROUNDS = 20
TARGETS = {
    "xldl": ("34", "ttdpt-xu-ly-du-lieu"),
    "xldl_bt": ("45", "ttdpt-xu-ly-du-lieu-bai-tap"),
}
SUPPORTED = (*logic.CHOICE_TYPES, *logic.TEXT_TYPES)
SUCCESS = "Đáp án của bạn đã được Learning2ne1 chấm đúng và thêm vào đề luyện tập. Cảm ơn bạn đã đóng góp!"


def prompt_key(value) -> str:
    return " ".join(str(value or "").split()).casefold()


def image_name(value) -> str:
    if not isinstance(value, str) or not value:
        return ""
    return urlsplit(value).path.rstrip("/").rsplit("/", 1)[-1].casefold()


def enabled() -> bool:
    # A local frontend that delegates identity to the VPS must send writes to
    # that VPS's answer-suggestions API, not the local copy of its database.
    return worker.enabled() and not settings.TTDPT_AUTH_UPSTREAM


def service_account() -> tuple[str, str] | None:
    username = settings.TTDPT_VERIFICATION_USERNAME.strip()
    password = settings.TTDPT_VERIFICATION_PASSWORD.get_secret_value()
    return (username, password) if username and password else None


def source_for(question, quiz):
    if logic.kind_of(question.type) not in SUPPORTED:
        return None
    key = (question.config or {}).get("source_l2_key")
    if not isinstance(key, str):
        return None
    group, _, source_id = key.partition(":")
    target = TARGETS.get(group)
    if not target or not re.fullmatch(r"[0-9]{1,16}", source_id):
        return None
    topic, slug = target
    if quiz.slug != f"{slug}-chua-co-dap-an" or not quiz.subject or quiz.subject.code != "COMP228":
        return None
    return {"topicId": topic, "sourceQuestionId": source_id, "prompt": " ".join(question.content.split()),
            "requiresImage": bool((question.config or {}).get("image_url")),
            "sourceKey": key, "targetSlug": slug, "subjectId": str(quiz.subject_id),
            "type": logic.kind_of(question.type)}


def submitted_values(question, answer) -> list[str]:
    if logic.kind_of(question.type) in logic.TEXT_TYPES:
        return [answer]
    options = {str(item["id"]): " ".join(item["text"].split()) for item in question.config.get("options", [])}
    return [options[value] for value in (answer if isinstance(answer, list) else [answer])]


def view(job: AnswerVerification) -> dict:
    return {"id": str(job.id), "status": job.status, "scanned": job.scanned,
            "max_rounds": MAX_ROUNDS, "message": job.message}


async def start(db, job: AnswerVerification, username: str, password: str):
    source = job.source
    try:
        await worker.call(UpstreamIdentity(id=job.user_id), "POST", "/api/verify", json={
            "jobId": str(job.id), "topicId": source["topicId"], "sourceQuestionId": source["sourceQuestionId"],
            "prompt": source["prompt"], "requiresImage": source.get("requiresImage", False),
            "answer": "\n".join(source["values"]),
            "username": username, "password": password,
        })
    except HTTPException as err:
        # An HTTP timeout may still have accepted the request. Let the worker's
        # persisted job state settle before declaring it failed.
        if err.status_code < 500:
            finish(job, "error", str(err.detail))
            await db.commit()


def finish(job, status: str, message: str):
    job.status = status
    job.message = message
    job.finished_at = datetime.now(timezone.utc)


def matched_receipt(job, result: dict) -> bool:
    source = job.source
    actual_question_id = result.get("questionId")
    image_matches = (
        not source.get("requiresImage")
        or (image_name(result.get("expectedImageUrl"))
            and image_name(result.get("expectedImageUrl")) == image_name(result.get("matchedImageUrl")))
    )
    return (
        result.get("id") == str(job.id)
        and result.get("status") == "graded"
        and result.get("sourceQuestionId", source.get("sourceQuestionId")) == source.get("sourceQuestionId")
        and isinstance(actual_question_id, str)
        and bool(re.fullmatch(r"[A-Za-z0-9_-]{1,64}", actual_question_id))
        and prompt_key(result.get("expectedPrompt")) == prompt_key(source["prompt"])
        and prompt_key(result.get("question")) == prompt_key(source["prompt"])
        and image_matches
        and result.get("submittedAnswer") == source["values"]
        and bool(re.fullmatch(r"[A-Za-z0-9_-]+", str(result.get("gradedAttemptId") or "")))
    )


async def apply_receipt(db, job, result: dict):
    if not matched_receipt(job, result):
        finish(job, "error", "Kết quả chấm không khớp với câu hỏi và đáp án đã gửi.")
        return
    suggestion = await db.get(AnswerSuggestion, job.suggestion_id)
    question = await db.get(Question, suggestion.question_id, with_for_update=True)
    await db.refresh(suggestion)
    if suggestion.status != SuggestionStatus.PENDING or suggestion.answer != job.answer or not logic.is_open(question.config):
        finish(job, "closed", "Câu hỏi hoặc đề xuất đã được cập nhật trong lúc kiểm chứng.")
        return
    source = job.source
    if (prompt_key(question.content) != prompt_key(source["prompt"])
            or question.config.get("source_l2_key") != source["sourceKey"]
            or logic.kind_of(question.type) != source["type"]):
        finish(job, "closed", "Nội dung câu hỏi đã thay đổi trong lúc kiểm chứng.")
        return
    try:
        normalized = logic.normalize_answer(question.type, question.config, job.answer)
        if submitted_values(question, normalized) != source["values"]:
            raise ValueError("Answer options changed")
    except (KeyError, ValueError):
        finish(job, "closed", "Phương án trả lời đã thay đổi trong lúc kiểm chứng.")
        return
    if result.get("verdict") == "SAI":
        suggestion.status = SuggestionStatus.REJECTED
        suggestion.reviewed_at = datetime.now(timezone.utc)
        finish(job, "wrong", "Learning2ne1 chấm đáp án này sai. Bạn có thể thử đáp án khác.")
        return
    if result.get("verdict") != "ĐÚNG":
        finish(job, "error", "Learning2ne1 chưa trả kết quả đúng hoặc sai cho câu này.")
        return
    target = await db.scalar(select(Quiz).where(
        Quiz.slug == source["targetSlug"], Quiz.subject_id == UUID(source["subjectId"]),
        Quiz.status == QuizStatus.PUBLISHED,
    ).with_for_update())
    if target is None:
        finish(job, "error", "Không tìm thấy đề luyện tập đã xuất bản để thêm câu hỏi.")
        return
    linked = await db.scalar(select(QuizQuestion.id).join(Question).where(
        QuizQuestion.quiz_id == target.id,
        Question.config["source_l2_key"].astext == source["sourceKey"],
    ))
    if linked is not None:
        finish(job, "closed", "Câu hỏi này đã có trong đề luyện tập.")
        return
    order = await db.scalar(select(func.max(QuizQuestion.order)).where(QuizQuestion.quiz_id == target.id))
    db.add(QuizQuestion(quiz_id=target.id, question_id=question.id, order=(order or 0) + 1))
    question.config = {**logic.apply_answer(question.type, question.config, normalized),
                       "answer_source": "learning2ne1_verified_suggestion",
                       "learning_published_quiz": str(target.id),
                       "learning_published_at": datetime.now(timezone.utc).isoformat()}
    question.explanation = logic.accepted_explanation(
        question.explanation, "Đáp án do học viên đề xuất và đã được Learning2ne1 chấm đúng.",
    )
    suggestion.status = SuggestionStatus.ACCEPTED
    suggestion.reviewed_at = datetime.now(timezone.utc)
    await db.execute(update(AnswerSuggestion).where(
        AnswerSuggestion.question_id == question.id, AnswerSuggestion.id != suggestion.id,
        AnswerSuggestion.status == SuggestionStatus.PENDING,
    ).values(status=SuggestionStatus.REJECTED, reviewed_at=suggestion.reviewed_at))
    finish(job, "accepted", SUCCESS)


async def refresh(db, job: AnswerVerification):
    try:
        result = await worker.call(UpstreamIdentity(id=job.user_id), "GET", "/api/verify", params={"path": str(job.id)})
    except HTTPException as err:
        age = datetime.now(timezone.utc) - job.created_at
        if (err.status_code == 404 and age > timedelta(seconds=30)) or age > timedelta(minutes=45):
            finish(job, "error", "Phiên kiểm chứng bị gián đoạn. Bạn có thể thử lại.")
        return
    scanned = result.get("scanned")
    if isinstance(scanned, int):
        job.scanned = min(MAX_ROUNDS, max(0, scanned))
    state = result.get("status")
    if state == "searching":
        return
    if state == "graded":
        await apply_receipt(db, job, result)
    elif state == "not_found":
        finish(job, "not_found", "Không gặp câu hỏi sau 20 đề. Đề xuất vẫn được lưu để kiểm tra sau.")
    else:
        finish(job, "error", result.get("message") or "Phiên kiểm chứng bị gián đoạn. Bạn có thể thử lại.")


async def poll():
    log = logging.getLogger(__name__)
    while True:
        try:
            async with AsyncSessionLocal() as db:
                jobs = (await db.scalars(select(AnswerVerification).where(
                    AnswerVerification.status == "searching",
                ).order_by(AnswerVerification.created_at).limit(10).with_for_update(skip_locked=True))).all()
                for job in jobs:
                    await refresh(db, job)
                await db.commit()
        except Exception:
            log.exception("Could not process answer verification results")
        await asyncio.sleep(3)
