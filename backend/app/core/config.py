from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import SecretStr, field_validator
from typing import Optional


class Settings(BaseSettings):
    PROJECT_NAME: str = "Quiz_SP System"
    API_V1_STR: str = "/api/v1"
    
    # Database
    POSTGRES_SERVER: str = "db"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "quiz_db"
    POSTGRES_PORT: int = 5432
    DATABASE_URL: Optional[str] = None

    @property
    def async_database_url(self) -> str:
        if self.DATABASE_URL:
            return self.DATABASE_URL
        return f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}@{self.POSTGRES_SERVER}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"

    # JWT Security
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 # 1 day
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ADMIN_LOGIN_USERNAME: str = ""
    ADMIN_BOOTSTRAP_EMAIL: str = "admin@example.com"
    CORS_ORIGINS: list[str] = ["http://localhost:5173"]
    MEDIA_DIR: str = "media"
    # Interactive API docs (/docs, /redoc, /openapi.json). Disabled in production.
    API_DOCS_ENABLED: bool = True
    PUBLIC_APP_URL: str = "http://localhost:5173"

    @field_validator("SECRET_KEY")
    @classmethod
    def require_private_signing_key(cls, value: str) -> str:
        if len(value) < 32 or value.lower().startswith(("change-this", "change-me")):
            raise ValueError("Set SECRET_KEY to a random secret of at least 32 characters via environment")
        return value

    # Registration: extra disposable-mail domains to refuse, comma separated (the built-in list always applies)
    EXTRA_BLOCKED_EMAIL_DOMAINS: str = ""

    # Cloudflare Turnstile on sign-in and sign-up; off unless both keys are set
    TURNSTILE_SITE_KEY: str = ""
    TURNSTILE_SECRET_KEY: str = ""

    # AI Integration
    AI_BASE_URL: str = "http://localhost:8000/v1"
    AI_API_KEY: str = ""
    AI_MODEL: str = "ag/gemini-3.8-flash-high"
    TTDPT_SERVICE_URL: str = ""
    TTDPT_SERVICE_TOKEN: str = ""
    TTDPT_AUTH_UPSTREAM: str = ""
    TTDPT_VERIFICATION_USERNAME: str = ""
    TTDPT_VERIFICATION_PASSWORD: SecretStr = SecretStr("")
    SMTP_HOST: str = ""
    SMTP_PORT: int = 465
    SMTP_TLS_MODE: str = "ssl"
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM_NAME: str = "Lwent Pro"
    INTEGRATIONS_ENV_FILE: str = ".private/integrations.env"

    model_config = SettingsConfigDict(env_file=".env", extra="allow")


settings = Settings()
