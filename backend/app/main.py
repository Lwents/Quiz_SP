from pathlib import Path
import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app import db_models  # noqa: F401  (registers every model table)
from app.core.config import settings
from app.core.request_limits import RequestSizeLimitMiddleware
from app.features.accounts.router import router as accounts_router
from app.features.admin.router import inbox_router as admin_inbox_router, router as admin_router
from app.features.ai.router import router as ai_router
from app.features.attempts.router import router as attempts_router
from app.features.auth.router import router as auth_router
from app.features.backups.router import router as backups_router
from app.features.courses.lessons_router import router as lessons_router
from app.features.courses.subjects_router import router as subjects_router
from app.features.integrations.router import router as integrations_router
from app.features.media.router import router as media_router
from app.features.presence.router import router as presence_router
from app.features.quizzes.questions_router import router as questions_router
from app.features.quizzes.router import router as quizzes_router
from app.features.stats.router import router as stats_router

# Every feature exposes its HTTP routes here; order is kept from the original
# registration so overlapping paths resolve exactly as before.
FEATURE_ROUTERS = [
    auth_router,
    accounts_router,
    subjects_router,
    quizzes_router,
    questions_router,
    attempts_router,
    stats_router,
    ai_router,
    lessons_router,
    backups_router,
    media_router,
    admin_router,
    admin_inbox_router,
    presence_router,
    integrations_router,
]

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Question screenshots and illustrations live outside the application image so
# they remain available after a backend rebuild/restart.
MEDIA_DIR = Path(settings.MEDIA_DIR)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=MEDIA_DIR), name="media")

# Standardized Error Handling
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logging.getLogger(__name__).exception("Unhandled application error")
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "INTERNAL_SERVER_ERROR", "message": "Internal server error"}}
    )


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request.url.path.startswith(settings.API_V1_STR):
        response.headers["Cache-Control"] = "no-store"
    return response

# Include Routers
app.add_middleware(RequestSizeLimitMiddleware)
for feature_router in FEATURE_ROUTERS:
    app.include_router(feature_router, prefix=settings.API_V1_STR)


@app.get("/health")
async def health_check():
    return {"status": "ok", "project": settings.PROJECT_NAME}
