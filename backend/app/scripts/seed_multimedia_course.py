"""Add the multimedia-communications lessons written from the lecture slides.

The chapters are added to the existing subject COMP228 (created if missing).
Lessons that already exist, including ones a teacher wrote by hand, are never
removed. A lesson from this course is replaced by a rewritten file only while its
stored text is still an earlier shipped version; a teacher's edit is kept.
"""

from pathlib import Path

from sqlalchemy import select

from app import db_models  # noqa: F401  (registers every model table)
from app.core.database import AsyncSessionLocal
from app.features.courses.models import Lesson, Subject, Topic
from app.scripts.lesson_upgrade import is_shipped_draft


SUBJECT_CODE = "COMP228"
SUBJECT_NAME = "Truyền thông đa phương tiện"
COURSE_DIR = "multimedia_course"
CONTENT_DIR = Path(__file__).resolve().parents[1] / "data" / COURSE_DIR

# (chapter name, description, chapter order, [(file, lesson title, minutes)]).
# Orders 7-9 place the chapters after the five chapters and the review topic
# that already exist for this subject (orders 0-6).
CURRICULUM = [
    (
        "Chương 6: Nhập môn và dữ liệu đa phương tiện",
        "Truyền thông đa phương tiện là gì, các loại dữ liệu, mô hình truyền thông và hệ phân tán.",
        7,
        [
            ("01_what_is_multimedia_communication.md", "Truyền thông đa phương tiện là gì?", 15),
            ("02_data_signal_types.md", "Dữ liệu, tín hiệu và phân loại dữ liệu đa phương tiện", 18),
            ("03_text_image_video_audio.md", "Văn bản, ảnh, video và âm thanh", 20),
            ("04_communication_model.md", "Mô hình truyền dữ liệu đơn giản và nhiệm vụ của truyền thông", 15),
            ("05_distributed_multimedia.md", "Hệ phân tán đa phương tiện và các ứng dụng", 18),
        ],
    ),
    (
        "Chương 7: Thông tin, tín hiệu và đường truyền",
        "Tín hiệu tương tự và số, nhiễu, SNR, BER, các loại trễ và bài tập tính thời gian truyền.",
        8,
        [
            ("06_information_signal_analog_digital.md", "Thông tin, dữ liệu, tín hiệu: tương tự và số", 20),
            ("07_noise_snr_ber.md", "Nhiễu, băng thông, SNR và tỷ lệ lỗi bit", 22),
            ("08_delays.md", "Các loại trễ trong truyền thông", 18),
            ("09_duplex_and_delay_exercises.md", "Phương thức liên lạc và bài tập tính thời gian truyền", 25),
        ],
    ),
    (
        "Chương 8: Mã hóa và nén dữ liệu",
        "Biểu diễn mã, đa thức, PCM, mã đường truyền, HDB3 và thuật toán Huffman.",
        9,
        [
            ("10_code_representation.md", "Biểu diễn mã: liệt kê, ma trận và cây", 20),
            ("11_polynomial_and_pcm.md", "Biểu diễn mã bằng đa thức và biến đổi PCM", 25),
            ("12_line_codes.md", "Mã đường truyền: Unipolar, Polar, Bipolar, Manchester", 25),
            ("13_hdb3.md", "Mã HDB3", 20),
            ("14_huffman.md", "Thuật toán Huffman", 25),
        ],
    ),
]


def objective_of(markdown: str) -> str:
    return markdown.splitlines()[2].replace("**Mục tiêu:**", "").strip()[:500]


async def seed_multimedia_course() -> dict:
    added_topics = 0
    added_lessons = 0
    updated_lessons = 0
    async with AsyncSessionLocal() as db:
        subject = (await db.execute(select(Subject).where(Subject.code == SUBJECT_CODE))).scalar_one_or_none()
        if subject is None:
            subject = Subject(
                code=SUBJECT_CODE,
                name=SUBJECT_NAME,
                description="Truyền thông đa phương tiện: dữ liệu, tín hiệu, đường truyền và mã hóa.",
            )
            db.add(subject)
            await db.flush()

        for topic_name, topic_description, topic_order, lessons in CURRICULUM:
            topic = (await db.execute(select(Topic).where(
                Topic.subject_id == subject.id, Topic.name == topic_name
            ))).scalar_one_or_none()
            if topic is None:
                topic = Topic(subject_id=subject.id, name=topic_name, description=topic_description, order=topic_order)
                db.add(topic)
                await db.flush()
                added_topics += 1

            for lesson_order, (filename, title, duration) in enumerate(lessons, start=1):
                content = (CONTENT_DIR / filename).read_text(encoding="utf-8")
                if not content.startswith("# ") or not content.splitlines()[2].startswith("**Mục tiêu:**"):
                    raise ValueError(f"Invalid multimedia lesson: {filename}")
                existing = (await db.execute(select(Lesson).where(
                    Lesson.topic_id == topic.id, Lesson.title == title
                ))).scalar_one_or_none()
                if existing is not None:
                    if existing.content != content and is_shipped_draft(COURSE_DIR, filename, existing.content):
                        existing.content = content
                        existing.description = objective_of(content)
                        existing.duration_minutes = duration
                        updated_lessons += 1
                    continue
                db.add(Lesson(
                    topic_id=topic.id, title=title, description=objective_of(content),
                    content=content, duration_minutes=duration, order=lesson_order,
                ))
                added_lessons += 1

        await db.commit()
    return {
        "topics": len(CURRICULUM),
        "lessons": sum(len(item[3]) for item in CURRICULUM),
        "added_topics": added_topics,
        "added_lessons": added_lessons,
        "updated_lessons": updated_lessons,
    }
