"""Which optional pages learners see. Hiding one keeps its data and its other endpoints."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.features.accounts.models import User, UserRole
from app.features.admin.models import AdminSetting, AuditLog
from app.features.auth.deps import get_current_user, require_role

router = APIRouter(tags=["switches"])
KEY = "learner_features"


class LearnerFeatures(BaseModel):
    classes: bool = False
    exam_schedule: bool = True
    chatbot: bool = True
    tools: bool = True
    answer_suggestions: bool = True
    auto_subject_art: bool = False


@router.get("/features", response_model=LearnerFeatures)
async def read_features(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    value = (await db.execute(select(AdminSetting.value).where(AdminSetting.key == KEY))).scalar_one_or_none()
    return LearnerFeatures.model_validate(value or {})


@router.put("/admin/features", response_model=LearnerFeatures)
async def save_features(data: LearnerFeatures, db: AsyncSession = Depends(get_db),
                        actor: User = Depends(require_role(UserRole.ADMIN))):
    row = (await db.execute(select(AdminSetting).where(AdminSetting.key == KEY).with_for_update())).scalar_one_or_none()
    if row is None:
        db.add(AdminSetting(key=KEY, value=data.model_dump()))
    else:
        row.value = data.model_dump()
    db.add(AuditLog(user_id=actor.id, email=actor.email, action="features_updated"))
    await db.commit()
    return data
