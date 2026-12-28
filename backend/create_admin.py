"""Create the admin user, or set a new password for an existing one.

Asks for the password in the terminal, so it is never stored in code or shell history.
Run `alembic upgrade head` first; the schema is owned by Alembic migrations.

Usage: python create_admin.py [email]
"""
import asyncio
import getpass
import os
import sys
from pathlib import Path

# .env and the SQLite file are resolved relative to backend/, wherever this is run from.
os.chdir(Path(__file__).resolve().parent)

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal
from app.models.user import User, UserRole
from app.services.auth_service import hash_password, validate_password
from app.services.household_service import get_or_create_first_household

DEFAULT_EMAIL = "admin@admin.com"


async def set_admin_password(session: AsyncSession, email: str, password: str) -> bool:
    """Set the admin's password. Returns True if the user had to be created."""
    validate_password(password)
    result = await session.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user is not None and user.role != UserRole.ADMIN:
        raise ValueError(f"{email} exists but is not an admin")

    created = user is None
    if created:
        household = await get_or_create_first_household(session)
        session.add(
            User(
                household_id=household.id,
                email=email,
                name="Admin User",
                hashed_password=hash_password(password),
                role=UserRole.ADMIN,
                is_active=True,
            )
        )
    else:
        user.hashed_password = hash_password(password)
    await session.commit()
    return created


async def main() -> None:
    email = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_EMAIL
    print(f"Setting the password for {email} (typing stays hidden)")
    password = getpass.getpass("New password: ")
    if password != getpass.getpass("Repeat password: "):
        sys.exit("The passwords don't match. Nothing was changed.")

    async with AsyncSessionLocal() as session:
        try:
            created = await set_admin_password(session, email, password)
        except ValueError as e:
            sys.exit(f"{e}. Nothing was changed.")
    print("Admin user created." if created else "Password updated.")


if __name__ == "__main__":
    asyncio.run(main())
