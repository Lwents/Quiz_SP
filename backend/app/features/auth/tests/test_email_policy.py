"""Registration refuses disposable ("mail ảo") addresses and never blocks real mail providers."""
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.features.accounts.schemas import UserCreate
from app.features.auth import router as auth
from app.features.auth.email_policy import email_domain, is_disposable_email, parse_extra_domains


@pytest.mark.parametrize("email", [
    "a@mailinator.com", "A@Mailinator.COM", "  b@yopmail.com  ", "c@10minutemail.com", "d@guerrillamail.com",
    "e@temp-mail.org", "f@sharklasers.com", "g@getnada.com", "h@mail.tm", "i@1secmail.com", "j@dropmail.me",
])
def test_known_disposable_services_are_blocked(email):
    assert is_disposable_email(email)


def test_subdomains_and_trailing_dot_of_a_blocked_domain_are_blocked():
    assert is_disposable_email("x@inbox.mailinator.com")
    assert is_disposable_email("x@a.b.yopmail.com")
    assert is_disposable_email("x@mailinator.com.")


@pytest.mark.parametrize("email", [
    "student@gmail.com", "student@outlook.com", "student@hotmail.com", "student@yahoo.com", "student@icloud.com",
    "student@hnue.edu.vn", "student@lwent.cloud", "student@example.com", "plus+tag@gmail.com", "student@proton.me",
])
def test_real_providers_and_schools_are_not_blocked(email):
    assert not is_disposable_email(email)


def test_lookalike_domains_are_not_blocked_by_suffix():
    # "notmailinator" style names are listed explicitly; an unrelated name that merely ends with the same letters is fine.
    assert not is_disposable_email("x@amailinator.com")
    assert not is_disposable_email("x@mymail.tm.vn")


def test_empty_or_malformed_input_is_not_blocked():
    assert not is_disposable_email("")
    assert not is_disposable_email("no-at-sign")
    assert email_domain("  User@Example.COM. ") == "example.com"


def test_operator_can_add_domains_without_new_code():
    assert not is_disposable_email("x@newtrash.example")
    assert is_disposable_email("x@newtrash.example", "newtrash.example")
    assert is_disposable_email("x@sub.newtrash.example", " other.test , @NewTrash.example \n")
    assert parse_extra_domains("a.com, B.com\nc.com") == frozenset({"a.com", "b.com", "c.com"})


@pytest.mark.anyio
async def test_register_rejects_disposable_mail_before_creating_anything(monkeypatch):
    monkeypatch.setattr(auth, "load_policy", AsyncMock(return_value=SimpleNamespace(registration_enabled=True)))
    db = MagicMock(add=MagicMock(), commit=AsyncMock(), flush=AsyncMock(), execute=AsyncMock())
    with pytest.raises(HTTPException) as error:
        await auth.register(UserCreate(email="Fake.User@Mailinator.com", full_name="Sinh viên thử", password="matkhau12345"), db)
    assert error.value.status_code == 400
    assert error.value.detail["error"]["code"] == "EMAIL_DISPOSABLE"
    assert "email ảo" in error.value.detail["error"]["message"]
    db.execute.assert_not_called()                       # no user lookup, no user created
    added = [call.args[0] for call in db.add.call_args_list]
    assert [getattr(a, "action", None) for a in added] == ["register_blocked_disposable"]  # only an audit entry
    db.commit.assert_awaited_once()
