"""Short-lived signed links for protected media (course slide PDFs).

Course slide files have predictable names, so they are not served to anyone who
merely knows the path. Endpoints that already checked course access return the
slide URL with `exp` and `sig` query parameters; the /media mount only serves a
protected file when the signature is valid and not expired. Question images keep
their unguessable random names and stay unsigned.
"""

import hashlib
import hmac
import time
from typing import Optional
from urllib.parse import parse_qs, unquote, urlencode, urlsplit, urlunsplit

from fastapi.staticfiles import StaticFiles
from starlette.responses import PlainTextResponse

from app.core.config import settings

PROTECTED_PREFIXES = ("course-slides/",)
LINK_TTL_SECONDS = 6 * 60 * 60
_MEDIA_MARKER = "/media/"
_SIGNATURE_PARAMS = {"exp", "sig"}


def _media_path(url_path: str) -> Optional[str]:
    """'.../media/course-slides/a.pdf' -> 'course-slides/a.pdf' (decoded)."""
    index = url_path.find(_MEDIA_MARKER)
    if index < 0:
        return None
    return unquote(url_path[index + len(_MEDIA_MARKER):])


def is_protected(media_path: str) -> bool:
    return media_path.startswith(PROTECTED_PREFIXES)


def _signature(media_path: str, expires: int) -> str:
    message = f"media:{media_path}:{expires}".encode()
    return hmac.new(settings.SECRET_KEY.encode(), message, hashlib.sha256).hexdigest()


def strip_media_signature(url: Optional[str]) -> Optional[str]:
    """Remove exp/sig from a URL so signed links are never stored in the database."""
    if not url:
        return url
    parts = urlsplit(url)
    query = [(k, v) for k, values in parse_qs(parts.query, keep_blank_values=True).items()
             for v in values if k not in _SIGNATURE_PARAMS]
    return urlunsplit(parts._replace(query=urlencode(query)))


def sign_media_url(url: Optional[str], *, now: Optional[float] = None) -> Optional[str]:
    """Add a fresh signature to a protected media URL; other URLs are returned unchanged."""
    if not url:
        return url
    clean = strip_media_signature(url)
    parts = urlsplit(clean)
    media_path = _media_path(parts.path)
    if media_path is None or not is_protected(media_path):
        return url
    expires = int((now if now is not None else time.time()) + LINK_TTL_SECONDS)
    query = parse_qs(parts.query, keep_blank_values=True)
    pairs = [(k, v) for k, values in query.items() for v in values]
    pairs += [("exp", str(expires)), ("sig", _signature(media_path, expires))]
    return urlunsplit(parts._replace(query=urlencode(pairs)))


def verify_media_signature(media_path: str, exp: Optional[str], sig: Optional[str], *, now: Optional[float] = None) -> bool:
    if not exp or not sig or not exp.isdigit():
        return False
    expires = int(exp)
    if expires < (now if now is not None else time.time()):
        return False
    return hmac.compare_digest(sig, _signature(media_path, expires))


class MediaFiles(StaticFiles):
    """StaticFiles that requires a valid signature for protected folders."""

    async def get_response(self, path, scope):
        normalized = path.replace("\\", "/").lstrip("/")
        if is_protected(normalized):
            query = parse_qs(scope.get("query_string", b"").decode("latin-1"))
            exp = (query.get("exp") or [None])[0]
            sig = (query.get("sig") or [None])[0]
            if not verify_media_signature(normalized, exp, sig):
                return PlainTextResponse("Liên kết tài liệu đã hết hạn hoặc không hợp lệ.", status_code=403)
        return await super().get_response(path, scope)
