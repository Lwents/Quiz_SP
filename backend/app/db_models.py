"""Import every feature's SQLAlchemy models so Base.metadata is complete.

Anything that creates tables, inspects metadata (backups) or runs outside the
web app (scripts) must import this module once before using the database.
"""
from app.features.accounts import models as accounts_models  # noqa: F401
from app.features.admin import models as admin_models  # noqa: F401
from app.features.answer_access import models as answer_access_models  # noqa: F401
from app.features.answer_suggestions import models as answer_suggestions_models  # noqa: F401
from app.features.attempts import models as attempts_models  # noqa: F401
from app.features.auth import models as auth_models  # noqa: F401
from app.features.courses import models as courses_models  # noqa: F401
from app.features.exam_schedule import models as exam_schedule_models  # noqa: F401
from app.features.issue_reports import models as issue_reports_models  # noqa: F401
from app.features.pins import models as pins_models  # noqa: F401
from app.features.preferences import models as preferences_models  # noqa: F401
from app.features.presence import models as presence_models  # noqa: F401
from app.features.quizzes import models as quizzes_models  # noqa: F401
from app.features.teaching import models as teaching_models  # noqa: F401
