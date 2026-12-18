"""Read an exam timetable from a photo or pasted text with the AI configured under Tích hợp."""

import json
import re
from datetime import date
from typing import Optional

import httpx
from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.features.exam_schedule.logic import parse_ai_exams
from app.features.integrations.service import ai_runtime

MAX_IMAGE_CHARS = 3_000_000
MAX_TEXT_CHARS = 6_000
IMAGE_RE = re.compile(r"^data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$")

PROMPT = (
    "Bạn đọc lịch thi của sinh viên Việt Nam. Trích tất cả các môn có ngày thi trong nội dung được cung cấp.\n"
    "Chỉ trả về JSON hợp lệ, không giải thích, theo dạng:\n"
    '{"exams":[{"subject":"tên môn","date":"YYYY-MM-DD","time":"HH:MM hoặc null","room":"phòng hoặc null","form":"hình thức thi hoặc null"}]}\n'
    "Quy tắc: giữ nguyên tên môn học như trong lịch; đổi ngày dạng dd/mm/yyyy sang YYYY-MM-DD; "
    "nếu thiếu năm thì dùng năm gần nhất sau ngày hôm nay là {today}; không bịa môn hay ngày không có trong nội dung; "
    "bỏ qua môn không có ngày thi."
)


def validate_input(image: Optional[str], text: Optional[str]) -> None:
    if not image and not (text or "").strip():
        raise HTTPException(400, "Hãy tải ảnh lịch thi hoặc dán nội dung lịch thi.")
    if image and (len(image) > MAX_IMAGE_CHARS or not IMAGE_RE.match(image)):
        raise HTTPException(400, "Ảnh không hợp lệ hoặc quá lớn. Hãy dùng ảnh PNG, JPG hoặc WebP nhỏ hơn 2 MB.")
    if text and len(text) > MAX_TEXT_CHARS:
        raise HTTPException(400, f"Nội dung dài tối đa {MAX_TEXT_CHARS} ký tự.")


def _reply_text(response: httpx.Response) -> str:
    if "text/event-stream" not in response.headers.get("content-type", ""):
        return response.json()["choices"][0]["message"]["content"]
    pieces = []
    for line in response.text.splitlines():
        if line.startswith("data: ") and line[6:].strip() != "[DONE]":
            try:
                pieces.append(json.loads(line[6:])["choices"][0].get("delta", {}).get("content", ""))
            except (ValueError, KeyError, IndexError, TypeError):
                continue
    return "".join(pieces)


async def extract_exams(db: AsyncSession, *, image: Optional[str], text: Optional[str], today: date) -> list[dict]:
    validate_input(image, text)
    config, key = await ai_runtime(db)
    if not key:
        raise HTTPException(503, "Chức năng AI chưa được cấu hình. Bạn vẫn có thể nhập lịch thi bằng tay.")
    content: list[dict] = [{"type": "text", "text": PROMPT.replace("{today}", today.isoformat())}]
    if text and text.strip():
        content.append({"type": "text", "text": "Nội dung lịch thi:\n" + text.strip()})
    if image:
        content.append({"type": "image_url", "image_url": {"url": image}})
    try:
        async with httpx.AsyncClient(timeout=90, follow_redirects=False) as client:
            response = await client.post(
                f"{config.base_url}/chat/completions",
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={"model": (config.vision_model if image else "") or config.model,
                      "messages": [{"role": "user", "content": content}],
                      "stream": False, "temperature": 0, "max_tokens": 2500},
            )
        response.raise_for_status()
        reply = _reply_text(response)
    except httpx.TimeoutException:
        raise HTTPException(504, "AI phản hồi quá lâu. Hãy thử lại hoặc nhập tay.") from None
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError):
        raise HTTPException(502, "Không gọi được AI để đọc lịch thi. Hãy thử lại hoặc nhập tay.") from None
    if not isinstance(reply, str) or not reply.strip():
        raise HTTPException(502, "AI không trả về nội dung. Hãy thử lại hoặc nhập tay.")
    return parse_ai_exams(reply, today)
