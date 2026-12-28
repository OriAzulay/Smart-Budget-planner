import pytest
from pydantic import ValidationError
from sqlalchemy import select

from app.config import Settings
from app.models.user import User, UserRole
from app.services.auth_service import verify_password
from create_admin import set_admin_password
from tests.conftest import auth_headers

NEW_USER = {"name": "New User", "email": "new@example.com", "password": "a-long-password"}


@pytest.mark.parametrize("secret", ["short", "your-super-secret-key-change-in-production"])
def test_settings_reject_guessable_secret(secret):
    with pytest.raises(ValidationError) as error:
        Settings(DATABASE_URL="sqlite+aiosqlite://", SECRET_KEY=secret, _env_file=None)
    assert f"'{secret}'" not in str(error.value)


def test_settings_accept_random_secret():
    assert Settings(DATABASE_URL="sqlite+aiosqlite://", SECRET_KEY="x" * 32, _env_file=None)


@pytest.mark.asyncio
async def test_register_requires_login(client):
    assert (await client.post("/auth/register", json=NEW_USER)).status_code == 401


@pytest.mark.asyncio
async def test_register_rejects_regular_user(client, regular_user):
    resp = await client.post("/auth/register", json=NEW_USER, headers=auth_headers(regular_user))
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_register_ignores_role(client, admin_user):
    resp = await client.post(
        "/auth/register", json={**NEW_USER, "role": "admin"}, headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    assert resp.json()["role"] == "user"


@pytest.mark.asyncio
@pytest.mark.parametrize("password", ["1", "elevenchars", "x" * 73])
async def test_register_rejects_bad_password(client, admin_user, password):
    resp = await client.post(
        "/auth/register", json={**NEW_USER, "password": password}, headers=auth_headers(admin_user)
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_set_admin_password_creates_then_updates(db_session):
    email = "admin@admin.com"
    assert await set_admin_password(db_session, email, "first-password") is True
    assert await set_admin_password(db_session, email, "second-password") is False

    users = (await db_session.execute(select(User).where(User.email == email))).scalars().all()
    assert len(users) == 1
    assert users[0].role == UserRole.ADMIN
    assert verify_password("second-password", users[0].hashed_password)
    assert not verify_password("first-password", users[0].hashed_password)


@pytest.mark.asyncio
async def test_set_admin_password_refuses_weak_password_and_regular_user(db_session, regular_user):
    with pytest.raises(ValueError):
        await set_admin_password(db_session, "admin@admin.com", "admin123")
    with pytest.raises(ValueError):
        await set_admin_password(db_session, regular_user.email, "a-long-password")
