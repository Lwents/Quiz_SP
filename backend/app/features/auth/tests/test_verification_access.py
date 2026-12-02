"""Unconfirmed accounts cannot use old tokens or appear as verified to admins."""
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.features.auth import deps
from app.features.auth import router as auth
from app.features.accounts import router as users
from app.features.admin.policy import AdminPolicy
from app.features.accounts.models import UserRole
from app.features.auth.schemas import LoginRequest, RefreshRequest


def result(row):
    value = MagicMock()
    value.scalar_one_or_none.return_value = row
    return value


def account():
    return SimpleNamespace(id=uuid.uuid4(), email='pending@example.com',
                           hashed_password='test-hash', is_active=True)


def request():
    return Request({'type': 'http', 'method': 'GET', 'path': '/api/v1/auth/me', 'headers': []})


@pytest.mark.asyncio
async def test_pending_login_never_issues_session(monkeypatch):
    user = account()
    lock = MagicMock()
    lock.scalar.return_value = 0
    db = MagicMock(execute=AsyncMock(side_effect=[result(user), lock,
        result(SimpleNamespace(verified_at=None))]), commit=AsyncMock())
    monkeypatch.setattr(auth, 'load_policy', AsyncMock(return_value=AdminPolicy()))
    monkeypatch.setattr(auth, 'verify_password', lambda *_: True)
    with pytest.raises(HTTPException) as error:
        await auth.login(LoginRequest(email=user.email, password='example-password'), db)
    assert error.value.status_code == 403
    assert error.value.detail['error']['code'] == 'EMAIL_NOT_VERIFIED'
    db.add.assert_not_called()
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize('optional', [False, True])
@pytest.mark.parametrize('pending', [False, True])
async def test_access_tokens_respect_verification(monkeypatch, optional, pending):
    user = account()
    row = SimpleNamespace(verified_at=None if pending else datetime.now(timezone.utc))
    db = MagicMock(execute=AsyncMock(side_effect=[result(user), result(row)]))
    monkeypatch.setattr(deps, 'decode_token', lambda _: {'sub': str(user.id), 'type': 'access'})
    monkeypatch.setattr(deps, 'token_matches_user', lambda *_: True)
    validate = AsyncMock()
    monkeypatch.setattr(deps, 'validate_session', validate)
    if pending and not optional:
        with pytest.raises(HTTPException) as error:
            await deps.get_current_user(request(), db, 'old-access-token')
        assert error.value.status_code == 403
    else:
        method = deps.get_optional_current_user if optional else deps.get_current_user
        actual = await method(request(), db, 'old-access-token')
        assert actual is (None if pending else user)
    assert validate.await_count == (0 if pending else 1)


@pytest.mark.asyncio
async def test_pending_refresh_cannot_issue_new_tokens(monkeypatch):
    user = account()
    db = MagicMock(execute=AsyncMock(side_effect=[result(user), result(SimpleNamespace(verified_at=None))]),
                   commit=AsyncMock())
    monkeypatch.setattr(auth, 'decode_token', lambda _: {'sub': str(user.id), 'type': 'refresh'})
    monkeypatch.setattr(auth, 'token_matches_user', lambda *_: True)
    validate = AsyncMock()
    monkeypatch.setattr(auth, 'validate_session', validate)
    with pytest.raises(HTTPException) as error:
        await auth.refresh_token_endpoint(RefreshRequest(refresh_token='old-refresh-token'), db)
    assert error.value.status_code == 403
    validate.assert_not_awaited()
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_admin_list_distinguishes_pending_verified_and_legacy():
    now = datetime.now(timezone.utc)
    accounts = [SimpleNamespace(id=uuid.uuid4(), email=f'student{i}@example.com', full_name='Student',
        role=UserRole.STUDENT, is_active=True, avatar_url=None, created_at=now) for i in range(3)]
    user_rows = MagicMock()
    user_rows.scalars.return_value.all.return_value = accounts
    verification_rows = MagicMock()
    verification_rows.scalars.return_value.all.return_value = [
        SimpleNamespace(user_id=accounts[0].id, verified_at=None),
        SimpleNamespace(user_id=accounts[1].id, verified_at=now)]
    logins = MagicMock()
    logins.all.return_value = [(accounts[1].id, now)]
    db = SimpleNamespace(execute=AsyncMock(side_effect=[user_rows, verification_rows, logins]))
    data = await users.list_users_for_admin(search='', role=None, active=None, limit=50, offset=0,
                                           db=db, current_user=SimpleNamespace(role=UserRole.ADMIN))
    assert [u['email_verification_status'] for u in data] == ['PENDING', 'VERIFIED', 'LEGACY']
    assert data[0]['last_login_at'] is None
    assert data[1]['last_login_at'] == now
    assert all('token_hash' not in u for u in data)
