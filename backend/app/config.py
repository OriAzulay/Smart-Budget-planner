from pydantic import field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings from environment variables."""

    DATABASE_URL: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080

    @field_validator("SECRET_KEY")
    @classmethod
    def reject_guessable_secret(cls, v: str) -> str:
        """The secret signs every login token, so a published or short one is no protection."""
        if "change-in-production" in v or len(v) < 32:
            raise ValueError(
                "SECRET_KEY must be a random value of at least 32 characters. Generate one with: "
                'python -c "import secrets; print(secrets.token_urlsafe(48))"'
            )
        return v

    class Config:
        env_file = ".env"
        # Keeps a rejected secret out of the error output.
        hide_input_in_errors = True
        case_sensitive = True


settings = Settings()
