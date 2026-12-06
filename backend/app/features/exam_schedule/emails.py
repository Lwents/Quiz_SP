"""The reminder email, built from the shared Lwent Pro layout."""

from datetime import date
from html import escape
from typing import Optional

from app.core.email_templates import BRAND_NAME, _layout

WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]


def format_date(value: date) -> str:
    return f"{WEEKDAYS[value.weekday()]}, {value.day:02d}/{value.month:02d}/{value.year}"


def _when(days: int) -> str:
    return "hôm nay" if days == 0 else "ngày mai" if days == 1 else f"còn {days} ngày"


def reminder_email(*, subject_name: str, exam_date: date, days: int, start_time: Optional[str], room: Optional[str],
                   exam_form: Optional[str], link: str, per_day: int = 0, question_total: int = 0) -> tuple[str, str, str]:
    title_when = _when(days)
    subject = f"Nhắc lịch thi: {subject_name} {title_when}"
    rows = [("Môn", subject_name), ("Ngày thi", format_date(exam_date))]
    if start_time:
        rows.append(("Giờ thi", start_time))
    if room:
        rows.append(("Phòng", room))
    if exam_form:
        rows.append(("Hình thức", exam_form))
    tip = ""
    if per_day and question_total:
        tip = f"Gợi ý: ôn khoảng {per_day} câu mỗi ngày để làm hết {question_total} câu trong ngân hàng đề của môn."
    text = (
        f"Chào bạn,\n\nMôn {subject_name} {title_when} sẽ thi.\n"
        + "\n".join(f"- {k}: {v}" for k, v in rows)
        + (f"\n\n{tip}" if tip else "")
        + f"\n\nMở lịch thi và ôn luyện: {link}\n\nĐánh dấu \"Đã ôn xong\" trong trang Lịch thi để dừng nhắc môn này."
    )
    table = "".join(
        f'<tr><td style="padding:8px 12px;color:#64748b;font-size:14px;width:110px;">{escape(k)}</td>'
        f'<td style="padding:8px 12px;color:#0f172a;font-size:15px;font-weight:700;">{escape(v)}</td></tr>'
        for k, v in rows
    )
    safe_link = escape(link, quote=True)
    content = f"""
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0 0;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;">{table}</table>
                {f'<p style="margin:16px 0 0;padding:14px 16px;border-radius:10px;background:#eff6ff;color:#334155;font-size:14px;line-height:1.6;">{escape(tip)}</p>' if tip else ''}
                <p style="margin:22px 0 0;text-align:center;">
                  <a href="{safe_link}" style="display:inline-block;padding:14px 24px;border-radius:10px;background:#245bff;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">Mở lịch thi và ôn luyện</a>
                </p>"""
    html_body = _layout(
        preheader=f"{subject_name} {title_when}. Đừng quên ôn tập.",
        title=f"{subject_name}: {title_when} thi",
        intro="Đây là lời nhắc lịch thi bạn đã đặt trên " + BRAND_NAME + ".",
        content=content,
        footer='Bạn nhận thư này vì đã bật nhắc qua email. Đánh dấu "Đã ôn xong" hoặc tắt nhắc trong trang Lịch thi để dừng.',
    )
    return subject, text, html_body
