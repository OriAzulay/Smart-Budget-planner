from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, EmailStr, StringConstraints, field_validator

from app.models.user import UserRole
from app.services.auth_service import validate_password


class UserCreate(BaseModel):
    """User creation schema."""

    name: str
    email: EmailStr
    password: str
    # Set to start a new, separate household. Left out, the user joins the admin's own.
    household_name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)
    ] | None = None

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_password(v)


class UserUpdate(BaseModel):
    """User update schema."""

    name: str | None = None
    email: EmailStr | None = None
    role: UserRole | None = None
    is_active: bool | None = None


class UserRead(BaseModel):
    """User read schema."""

    id: UUID
    name: str
    email: str
    role: UserRole
    is_active: bool
    household_name: str
    created_at: datetime

    class Config:
        from_attributes = True
