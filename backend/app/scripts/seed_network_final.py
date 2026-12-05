"""Nạp đề "Ôn tập chuyên sâu Mạng nâng cao — hiểu bản chất" (nặng các chương cuối).

- Câu hỏi nằm trong app/data/network_final_questions.json (do slide K74 biên soạn lại).
- Hình minh họa nằm trong assets/network_final_questions/ và được chép vào thư mục media.
- Idempotent: câu đã có (theo `source_network_key`) sẽ không bị nạp lại.
- Đề được tạo ở trạng thái DRAFT; giáo viên xem trước rồi mới xuất bản.

Chạy trong container backend:
    python -m app.scripts.seed_network_final
"""

from __future__ import annotations

import asyncio
import json
import shutil
from pathlib import Path

from sqlalchemy import select

from app import db_models  # noqa: F401  (đăng ký mọi bảng)
from app.core.database import AsyncSessionLocal
from app.features.courses.models import Subject, Topic
from app.features.quizzes.models import DifficultyLevel, Question, QuestionType, Quiz, QuizQuestion, QuizStatus


CATALOG = Path(__file__).resolve().parents[1] / "data" / "network_final_questions.json"
ASSETS = Path(__file__).resolve().parents[2] / "assets" / "network_final_questions"
MEDIA = Path("/app/media/question-images")
IMAGE_BASE = "/media/question-images"
SUBJECT_CODE = "COMP356"
TOPIC_NAME = "Ôn tập tổng hợp"
QUIZ_SLUG = "on-tap-chuyen-sau-mang-nang-cao-ban-chat"
QUIZ_TITLE = "Ôn tập chuyên sâu Mạng nâng cao — hiểu bản chất (nặng Chương 4–7)"
QUIZ_DESCRIPTION = (
    "Đề ôn tập biên soạn từ slide K74, tập trung vào các chương cuối (MANET, định tuyến, AODV, OLSR, mô phỏng). "
    "Phần lớn là câu chọn NHIỀU đáp án với các phương án nhiễu tinh vi, có câu kèm hình/sơ đồ: "
    "chỉ làm đúng khi hiểu bản chất. Mỗi câu có giải thích và chỉ dẫn slide."
)

# thứ tự hiển thị cố định (đã xáo trộn) cho câu sắp xếp và câu ghép nối
ORDERING_SHOW = [2, 0, 4, 3, 1]
MATCHING_RIGHT_SHOW = [2, 3, 0, 1]
LEVELS = {"EASY": DifficultyLevel.EASY, "MEDIUM": DifficultyLevel.MEDIUM, "HARD": DifficultyLevel.HARD}


def _content(item: dict) -> str:
    text = item["content"]
    for number, name in enumerate(item["images"], start=1):
        text += f"\n\n![Hình minh họa {number}]({IMAGE_BASE}/{name})"
    return text


def _build(item: dict) -> tuple[QuestionType, dict]:
    kind = item["type"]
    base = {
        "answer_source": "slide_k74",
        "source_network_key": "final:" + item["key"],
        "chapter": item["chapter"],
        "slide_ref": item["ref"],
    }
    if kind == "multiple_choice":
        return QuestionType.MULTIPLE_CHOICE, {**base, "options": item["options"], "correct": item["correct"]}
    if kind == "single_choice":
        return QuestionType.SINGLE_CHOICE, {**base, "options": item["options"], "correct": item["correct"][0]}
    if kind == "ordering":
        correct = item["items_correct"]
        return QuestionType.ORDERING, {**base, "items": [correct[i] for i in ORDERING_SHOW], "correct_order": correct}
    if kind == "matching":
        pairs = item["pairs"]
        rights = [p[1] for p in pairs]
        return QuestionType.MATCHING, {
            **base,
            "left_items": [p[0] for p in pairs],
            "right_items": [rights[i] for i in MATCHING_RIGHT_SHOW if i < len(rights)],
            "pairs": [{"left": p[0], "right": p[1]} for p in pairs],
        }
    raise ValueError(f"Loại câu không hỗ trợ: {kind}")


async def seed_network_final() -> dict:
    items = json.loads(CATALOG.read_text(encoding="utf-8"))
    MEDIA.mkdir(parents=True, exist_ok=True)
    # chép TẤT CẢ ảnh của đề (kể cả ảnh nhúng thẳng trong nội dung câu hỏi)
    for item in items:
        for name in item["images"]:
            assert (ASSETS / name).is_file(), name
    for source in sorted(ASSETS.glob("*.png")):
        destination = MEDIA / source.name
        if not destination.is_file() or destination.read_bytes() != source.read_bytes():
            shutil.copyfile(source, destination)

    async with AsyncSessionLocal() as db:
        subject = (await db.execute(select(Subject).where(Subject.code == SUBJECT_CODE))).scalar_one()
        topic = (await db.execute(
            select(Topic).where(Topic.subject_id == subject.id, Topic.name == TOPIC_NAME)
        )).scalar_one()
        quiz = (await db.execute(select(Quiz).where(Quiz.slug == QUIZ_SLUG))).scalar_one_or_none()
        if quiz is None:
            quiz = Quiz(
                title=QUIZ_TITLE,
                slug=QUIZ_SLUG,
                description=QUIZ_DESCRIPTION,
                subject_id=subject.id,
                topic_id=topic.id,
                difficulty=DifficultyLevel.HARD,
                duration_minutes=75,
                pass_score=5.0,
                max_attempts=0,
                shuffle_questions=True,
                shuffle_answers=True,
                show_answer_after_submit=True,
                status=QuizStatus.DRAFT,
            )
            db.add(quiz)
            await db.flush()

        linked = (await db.execute(
            select(Question, QuizQuestion.order)
            .join(QuizQuestion, QuizQuestion.question_id == Question.id)
            .where(QuizQuestion.quiz_id == quiz.id)
        )).all()
        existing = {q.config.get("source_network_key") for q, _ in linked}
        next_order = max((order for _, order in linked), default=0) + 1

        added = 0
        for item in items:
            key = "final:" + item["key"]
            if key in existing:
                continue
            qtype, config = _build(item)
            question = Question(
                type=qtype,
                content=_content(item),
                config=config,
                explanation=item["explanation"],
                points=1.0,
                difficulty=LEVELS[item["difficulty"]],
                created_by=quiz.created_by,
            )
            db.add(question)
            await db.flush()
            db.add(QuizQuestion(quiz_id=quiz.id, question_id=question.id, order=next_order))
            existing.add(key)
            next_order += 1
            added += 1

        await db.commit()
        return {"quiz_id": str(quiz.id), "status": quiz.status.value, "questions_in_catalog": len(items), "added": added}


if __name__ == "__main__":
    print(asyncio.run(seed_network_final()))
