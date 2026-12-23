"""Turnstile is off without keys, and blocks sign-up requests without a valid token once configured."""
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi import HTTPException

from app.core import turnstile
from app.core.config import settings
from app.features.auth import router as auth


def configure(monkeypatch, site="site", secret="secret"):
    monkeypatch.setattr(settings, "TURNSTILE_SITE_KEY", site)
    monkeypatch.setattr(settings, "TURNSTILE_SECRET_KEY", secret)


async def code_of(token):
    with pytest.raises(HTTPException) as caught:
        await turnstile.require_turnstile(token)
    return caught.value.status_code, caught.value.detail["error"]["code"]


@pytest.mark.asyncio
@pytest.mark.parametrize("site,secret", [("", ""), ("site", ""), ("", "secret")])
async def test_disabled_unless_both_keys_are_set(monkeypatch, site, secret):
    configure(monkeypatch, site, secret)
    await turnstile.require_turnstile(None)
    assert await auth.turnstile_config() == {"site_key": None}


@pytest.mark.asyncio
async def test_token_is_required_and_checked(monkeypatch):
    configure(monkeypatch)
    verify = AsyncMock(return_value=False)
    monkeypatch.setattr(turnstile, "siteverify", verify)
    assert await code_of(None) == (400, "TURNSTILE_REQUIRED")
    assert await code_of("x" * 2049) == (400, "TURNSTILE_REQUIRED")
    verify.assert_not_awaited()
    assert await code_of("bad") == (400, "TURNSTILE_FAILED")
    verify.return_value = True
    await turnstile.require_turnstile("good")
    assert await auth.turnstile_config() == {"site_key": "site"}


@pytest.mark.asyncio
async def test_cloudflare_outage_does_not_let_requests_through(monkeypatch):
    configure(monkeypatch)
    monkeypatch.setattr(turnstile, "siteverify", AsyncMock(side_effect=httpx.ConnectError("down")))
    assert await code_of("token") == (503, "TURNSTILE_UNAVAILABLE")


@pytest.mark.parametrize("path,protected", [("/auth/register", True), ("/auth/login", False)])
def test_only_sign_up_asks_for_the_human_check(path, protected):
    route = next(r for r in auth.router.routes if r.path == path)
    assert (turnstile.require_turnstile in [d.dependency for d in route.dependencies]) is protected
