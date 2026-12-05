"""Nạp câu hỏi "Xử lý dữ liệu" và "Xử lý dữ liệu (BT)" (môn COMP228) từ các lượt learning2ne1 đã lưu.

- Dữ liệu: app/data/xldl_questions.json (dựng từ các lượt làm bài: câu từng được chấm ĐÚNG mới có đáp án).
- Ảnh: assets/xldl_questions/ được chép vào /app/media/question-images.
- Câu đã có đáp án -> đề XUẤT BẢN theo từng chủ đề.
- Câu chưa lần nào đúng -> đề NHÁP theo từng chủ đề, không có đáp án; các đáp án đã thử sai ghi trong phần giải thích.
- Idempotent: câu đã có trong đề (theo `source_l2_key`) không bị thêm lại; trạng thái đề đã có không bị đổi.

Chạy trong container backend:
    python -m app.scripts.seed_xldl_quizzes
Trên CSDL local trống (chưa có môn COMP228) đặt SEED_CREATE_SUBJECT=1 để tạo môn/chủ đề thử.
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
from pathlib import Path

from sqlalchemy import select

from app import db_models  # noqa: F401  (đăng ký mọi bảng)
from app.core.database import AsyncSessionLocal
from app.features.courses.models import Subject, Topic
from app.features.quizzes.models import DifficultyLevel, Question, QuestionType, Quiz, QuizQuestion, QuizStatus


CATALOG = Path(__file__).resolve().parents[1] / "data" / "xldl_questions.json"
ASSETS = Path(__file__).resolve().parents[2] / "assets" / "xldl_questions"
MEDIA = Path("/app/media/question-images")
IMAGE_BASE = "/media/question-images"
SUBJECT_CODE = "COMP228"
TOPIC_NAME = "Ôn tập cuối môn: Bộ câu hỏi Learning"
LETTERS = "ABCDEFGHIJKLMNOP"

TOPICS = {
    "xldl": ("Xử lý dữ liệu", "xu-ly-du-lieu"),
    "xldl_bt": ("Xử lý dữ liệu (Bài tập)", "xu-ly-du-lieu-bai-tap"),
}


def _build(item: dict) -> tuple[QuestionType, dict, str | None]:
    kind = item["type"]
    verified = item["status"] == "correct"
    config: dict = {
        "source": "learning2ne1.com",
        "source_l2_key": f"{item['topic']}:{item['source_id']}",
        "answer_source": "saved_learning_results" if verified else "unverified",
        "times_seen": item["times_seen"],
        "times_correct": item["times_correct"],
    }
    if item["images"]:
        config["image_url"] = f"{IMAGE_BASE}/{item['images'][0]}"
        config["image_alt"] = "Hình minh họa câu hỏi"
    explanation = None
    if not verified:
        tried = item.get("wrong_tried") or []
        explanation = "Chưa có đáp án đã xác nhận. Các đáp án đã thử và bị chấm SAI: " + (
            "; ".join(tried) if tried else "(chưa có)"
        )

    if kind in ("multiple_choice", "single_choice"):
        options = [{"id": LETTERS[i], "text": text} for i, text in enumerate(item["options"])]
        by_text = {o["text"]: o["id"] for o in options}
        correct = [by_text[t] for t in item.get("correct") or []]
        config["options"] = options
        if kind == "single_choice":
            config["correct"] = correct[0] if correct else None
            return QuestionType.SINGLE_CHOICE, config, explanation
        config["correct"] = correct
        return QuestionType.MULTIPLE_CHOICE, config, explanation
    if kind == "fill_blank":
        config["accepted_answers"] = item.get("accepted") or []
        config["case_sensitive"] = False
        return QuestionType.FILL_BLANK, config, explanation
    if kind == "matching":
        config["left_items"] = item["left"]
        config["right_items"] = item["right"]
        config["pairs"] = [{"left": l, "right": r} for l, r in item.get("pairs") or []]
        return QuestionType.MATCHING, config, explanation
    raise ValueError(f"Loại câu không hỗ trợ: {kind}")


async def _quiz(db, *, title: str, slug: str, description: str, subject, topic, status, created_by) -> Quiz:
    quiz = (await db.execute(select(Quiz).where(Quiz.slug == slug))).scalar_one_or_none()
    if quiz is None:
        quiz = Quiz(
            title=title, slug=slug, description=description,
            subject_id=subject.id, topic_id=topic.id, difficulty=DifficultyLevel.MEDIUM,
            duration_minutes=0, pass_score=0.0, max_attempts=0,
            shuffle_questions=False, shuffle_answers=False, show_answer_after_submit=True,
            status=status, created_by=created_by,
        )
        db.add(quiz)
        await db.flush()
    return quiz


async def seed_xldl_quizzes() -> dict:
    items = json.loads(CATALOG.read_text(encoding="utf-8"))
    MEDIA.mkdir(parents=True, exist_ok=True)
    for item in items:
        for name in item["images"]:
            assert (ASSETS / name).is_file(), name
    for source in sorted(ASSETS.iterdir()):
        destination = MEDIA / source.name
        if not destination.is_file() or destination.read_bytes() != source.read_bytes():
            shutil.copyfile(source, destination)

    async with AsyncSessionLocal() as db:
        subject = (await db.execute(select(Subject).where(Subject.code == SUBJECT_CODE))).scalar_one_or_none()
        if subject is None and os.environ.get("SEED_CREATE_SUBJECT") == "1":
            subject = Subject(code=SUBJECT_CODE, name="Truyền thông đa phương tiện")
            db.add(subject)
            await db.flush()
        if subject is None:
            raise SystemExit(f"Không có môn {SUBJECT_CODE}")
        topic = (await db.execute(
            select(Topic).where(Topic.subject_id == subject.id, Topic.name == TOPIC_NAME)
        )).scalar_one_or_none()
        if topic is None and os.environ.get("SEED_CREATE_SUBJECT") == "1":
            topic = Topic(subject_id=subject.id, name=TOPIC_NAME, order=6)
            db.add(topic)
            await db.flush()
        if topic is None:
            raise SystemExit(f"Không có chủ đề {TOPIC_NAME}")
        # người tạo: theo các đề sẵn có cùng chủ đề (nếu có)
        created_by = (await db.execute(
            select(Quiz.created_by).where(Quiz.topic_id == topic.id, Quiz.created_by.is_not(None)).limit(1)
        )).scalar_one_or_none()

        report = {}
        for key, (name, slug) in TOPICS.items():
            group = [i for i in items if i["topic"] == key]
            ok = [i for i in group if i["status"] == "correct"]
            bad = [i for i in group if i["status"] != "correct"]
            for subset, status, title, quiz_slug, desc in (
                (ok, QuizStatus.PUBLISHED, f"{name} — {len(ok)} câu", f"ttdpt-{slug}",
                 f"Các câu chủ đề {name} đã được chấm ĐÚNG trên learning2ne1 (đáp án theo bài làm đúng)."),
                (bad, QuizStatus.DRAFT, f"{name} — {len(bad)} câu chưa có đáp án (nháp)", f"ttdpt-{slug}-chua-co-dap-an",
                 f"Các câu chủ đề {name} chưa lần nào được chấm ĐÚNG. Cần bổ sung đáp án trước khi xuất bản."),
            ):
                if not subset:
                    continue
                quiz = await _quiz(db, title=title, slug=quiz_slug, description=desc,
                                   subject=subject, topic=topic, status=status, created_by=created_by)
                linked = (await db.execute(
                    select(Question, QuizQuestion.order)
                    .join(QuizQuestion, QuizQuestion.question_id == Question.id)
                    .where(QuizQuestion.quiz_id == quiz.id)
                )).all()
                existing = {q.config.get("source_l2_key") for q, _ in linked}
                order = max((o for _, o in linked), default=0) + 1
                added = 0
                for item in subset:
                    qtype, config, explanation = _build(item)
                    if config["source_l2_key"] in existing:
                        continue
                    question = Question(type=qtype, content=item["content"], config=config, explanation=explanation,
                                        points=1.0, difficulty=DifficultyLevel.MEDIUM, created_by=created_by)
                    db.add(question)
                    await db.flush()
                    db.add(QuizQuestion(quiz_id=quiz.id, question_id=question.id, order=order))
                    order += 1
                    added += 1
                report[quiz.title] = {"status": quiz.status.value, "catalog": len(subset), "added": added}
        await db.commit()
        return report


if __name__ == "__main__":
    print(json.dumps(asyncio.run(seed_xldl_quizzes()), ensure_ascii=False, indent=1))
