"""API endpoints for submitting and reviewing user issue reports."""

from datetime import datetime, timezone
from typing import Literal, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.rate_limit import limiter
from app.features.accounts.models import User, UserRole
from app.features.auth.deps import get_current_user, require_role
from app.features.issue_reports.models import IssueReport

router = APIRouter(tags=["issue-reports"])

Category = Literal["wrong_answer", "display", "broken_action", "other"]
ReportStatus = Literal["OPEN", "RESOLVED"]
MAX_SCREENSHOT_CHARS = 700_000
ALLOWED_SCREENSHOT_PREFIXES = (
    "data:image/jpeg;base64,",
    "data:image/png;base64,",
    "data:image/webp;base64,",
)


class IssueReportCreate(BaseModel):
    category: Category = "other"
    message: str = Field(min_length=3, max_length=2000)
    page_path: str = Field(default="", max_length=300)
    context_label: Optional[str] = Field(default=None, max_length=255)
    question_id: Optional[uuid.UUID] = None
    lesson_id: Optional[uuid.UUID] = None
    quiz_id: Optional[uuid.UUID] = None
    device_info: Optional[str] = Field(default=None, max_length=200)
    screenshot_data: Optional[str] = Field(default=None, max_length=MAX_SCREENSHOT_CHARS)


class IssueReportUpdate(BaseModel):
    status: ReportStatus
    admin_note: Optional[str] = Field(default=None, max_length=1000)


def _clean_opt(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


def _clean_screenshot(value: Optional[str]) -> Optional[str]:
    cleaned = _clean_opt(value)
    if cleaned is None:
        return None
    if len(cleaned) > MAX_SCREENSHOT_CHARS or not cleaned.startswith(ALLOWED_SCREENSHOT_PREFIXES):
        raise HTTPException(status_code=422, detail="Ảnh đính kèm không hợp lệ hoặc quá lớn (tối đa ~500 KB).")
    return cleaned


def _serialize(report: IssueReport, reporter: Optional[User] = None) -> dict:
    return {
        "id": str(report.id),
        "user_id": str(report.user_id),
        "reporter_name": reporter.full_name if reporter else "",
        "reporter_email": reporter.email if reporter else "",
        "reporter_role": (reporter.role.value if hasattr(reporter.role, "value") else str(reporter.role)) if reporter else "",
        "category": report.category,
        "message": report.message,
        "page_path": report.page_path,
        "context_label": report.context_label,
        "question_id": str(report.question_id) if report.question_id else None,
        "lesson_id": str(report.lesson_id) if report.lesson_id else None,
        "quiz_id": str(report.quiz_id) if report.quiz_id else None,
        "device_info": report.device_info,
        "screenshot_data": report.screenshot_data,
        "status": report.status,
        "admin_note": report.admin_note,
        "resolved_at": report.resolved_at.isoformat() if report.resolved_at else None,
        "created_at": report.created_at.isoformat() if report.created_at else None,
        "updated_at": report.updated_at.isoformat() if report.updated_at else None,
    }


@router.post("/issue-reports", status_code=status.HTTP_201_CREATED)
async def create_issue_report(
    payload: IssueReportCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    message = payload.message.strip()
    if len(message) < 3:
        raise HTTPException(status_code=422, detail="Hãy mô tả ngắn gọn lỗi bạn gặp phải.")
    screenshot_data = _clean_screenshot(payload.screenshot_data)
    limiter.check(("issue-report", str(current_user.id)), 5, 600)
    report = IssueReport(
        user_id=current_user.id,
        category=payload.category,
        message=message,
        page_path=payload.page_path.strip()[:300],
        context_label=_clean_opt(payload.context_label),
        question_id=payload.question_id,
        lesson_id=payload.lesson_id,
        quiz_id=payload.quiz_id,
        device_info=_clean_opt(payload.device_info),
        screenshot_data=screenshot_data,
        status="OPEN",
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return {"id": str(report.id), "status": report.status, "created_at": report.created_at.isoformat()}


@router.get("/admin/issue-reports")
async def list_issue_reports(
    status_filter: Optional[ReportStatus] = Query(default=None, alias="status"),
    limit: int = Query(default=100, ge=1, le=200),
    _: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    open_count = (await db.execute(
        select(func.count(IssueReport.id)).where(IssueReport.status == "OPEN")
    )).scalar_one()

    stmt = (
        select(IssueReport, User)
        .join(User, User.id == IssueReport.user_id)
        .order_by(case((IssueReport.status == "OPEN", 0), else_=1), IssueReport.created_at.desc())
        .limit(limit)
    )
    if status_filter:
        stmt = stmt.where(IssueReport.status == status_filter)
    rows = (await db.execute(stmt)).all()
    return {
        "open_count": int(open_count or 0),
        "items": [_serialize(report, reporter) for report, reporter in rows],
    }


@router.patch("/admin/issue-reports/{report_id}")
async def update_issue_report(
    report_id: uuid.UUID,
    payload: IssueReportUpdate,
    _: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    row = (await db.execute(
        select(IssueReport, User).join(User, User.id == IssueReport.user_id).where(IssueReport.id == report_id)
    )).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo lỗi.")
    report, reporter = row
    report.status = payload.status
    report.admin_note = _clean_opt(payload.admin_note)
    report.resolved_at = datetime.now(timezone.utc) if payload.status == "RESOLVED" else None
    await db.commit()
    await db.refresh(report)
    return _serialize(report, reporter)


@router.delete("/admin/issue-reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_issue_report(
    report_id: uuid.UUID,
    _: User = Depends(require_role(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    report = (await db.execute(select(IssueReport).where(IssueReport.id == report_id))).scalar_one_or_none()
    if report is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy báo lỗi.")
    await db.delete(report)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
