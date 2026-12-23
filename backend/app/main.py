from pathlib import Path
import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from app import db_models  # noqa: F401  (registers every model table)
from app.core.config import settings
from app.core.media_signing import MediaFiles
from app.core.request_limits import RequestSizeLimitMiddleware
from app.features.accounts.router import router as accounts_router
from app.features.admin.router import inbox_router as admin_inbox_router, router as admin_router
from app.features.ai.router import router as ai_router
from app.features.answer_suggestions.router import router as answer_suggestions_router
from app.features.answer_suggestions import verification as learning_verification
from app.features.attempts.router import router as attempts_router
from app.features.auth.router import router as auth_router
from app.features.backups.router import router as backups_router
from app.features.courses.lessons_router import router as lessons_router
from app.features.exam_schedule.router import router as exam_schedule_router
from app.features.exam_schedule.reminders import reminder_worker
from app.features.issue_reports.router import router as issue_reports_router
from app.features.pins.router import router as pins_router
from app.features.answer_access.router import router as answer_access_router
from app.features.courses.subjects_router import router as subjects_router
from app.features.integrations.router import router as integrations_router
from app.features.media.router import router as media_router
from app.features.preferences.router import router as preferences_router
from app.features.presence.router import router as presence_router
from app.features.quizzes.questions_router import router as questions_router
from app.features.quizzes.router import router as quizzes_router
from app.features.stats.router import router as stats_router
from app.features.switches.router import router as switches_router
from app.features.teaching.assignments_router import router as teaching_router
from app.features.teaching.classrooms_router import router as classrooms_router
from app.features.ttdpt_tools.router import router as ttdpt_tools_router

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
    answer_suggestions_router,
    exam_schedule_router,
    issue_reports_router,
    pins_router,
    answer_access_router,
    teaching_router,
    classrooms_router,
    ttdpt_tools_router,
    switches_router,
    preferences_router,
]
from app.features.attempts.lifecycle import expiry_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    workers = [asyncio.create_task(expiry_worker(), name="attempt-expiry"),
               asyncio.create_task(reminder_worker(), name="exam-reminders")]
    if learning_verification.enabled():
        workers.append(asyncio.create_task(learning_verification.poll(), name="learning-answer-verification"))
    try:
        yield
    finally:
        for worker in workers:
            worker.cancel()
        for worker in workers:
            with suppress(asyncio.CancelledError):
                await worker

app = FastAPI(
    lifespan=lifespan,
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json" if settings.API_DOCS_ENABLED else None,
    docs_url="/docs" if settings.API_DOCS_ENABLED else None,
    redoc_url="/redoc" if settings.API_DOCS_ENABLED else None,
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
MEDIA_FRAME_ANCESTORS = [origin for origin in settings.CORS_ORIGINS if origin.startswith(("https://", "http://"))]
MEDIA_DIR = Path(settings.MEDIA_DIR)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
# Course slides need a signed link (see core/media_signing.py); question images do not.
app.mount("/media", MediaFiles(directory=MEDIA_DIR), name="media")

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
    # Read the path before routing: mounts (like /media) rewrite scope["root_path"].
    path = request.url.path.removeprefix(request.scope.get("root_path", ""))
    is_api = request.url.path.startswith(settings.API_V1_STR)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    if path.startswith("/media/"):
        # Lesson pages embed slide PDFs in an <iframe>; allow only our own frontends
        # (X-Frame-Options cannot list origins, so use CSP frame-ancestors instead).
        response.headers["Content-Security-Policy"] = "frame-ancestors " + " ".join(["'self'", *MEDIA_FRAME_ANCESTORS])
    else:
        response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if is_api:
        response.headers["Cache-Control"] = "no-store"
    return response

# Include Routers
app.add_middleware(RequestSizeLimitMiddleware)
for feature_router in FEATURE_ROUTERS:
    app.include_router(feature_router, prefix=settings.API_V1_STR)


@app.get("/health")
async def health_check():
    return {"status": "ok", "project": settings.PROJECT_NAME}
