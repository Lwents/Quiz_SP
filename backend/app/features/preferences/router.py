"""The welcome banner each person chose. It follows the account to every device."""
from typing import Literal, get_args

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.features.accounts.models import User
from app.features.auth.deps import get_current_user
from app.features.preferences.models import UserPreference

router = APIRouter(prefix="/preferences", tags=["preferences"])

# The pictures themselves live in frontend/src/features/banners.
Banner = Literal[
    "garden", "stars", "mountain", "treasure", "bookshelf", "train", "planets", "ocean", "lanterns", "piano", "blossom",
    "balloons", "puzzle", "number", "blocks", "rings", "terraces", "bridge", "desk", "aurora", "city",
]
USUAL = "garden"


class Preferences(BaseModel):
    banner: Banner


@router.get("", response_model=Preferences)
async def read_preferences(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    banner = (await db.execute(select(UserPreference.banner).where(UserPreference.user_id == user.id))).scalar_one_or_none()
    # A banner that was taken away since then must not break the page.
    return {"banner": banner if banner in get_args(Banner) else USUAL}


@router.put("", response_model=Preferences)
async def save_preferences(data: Preferences, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await db.execute(insert(UserPreference).values(user_id=user.id, banner=data.banner)
                     .on_conflict_do_update(constraint="uq_user_preferences_user",
                                            set_={"banner": data.banner, "updated_at": func.now()}))
    await db.commit()
    return data
