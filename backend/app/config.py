"""Application configuration using pydantic-settings for environment variable management."""

from typing import Optional

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from environment variables.

    All settings have sensible defaults for local development.
    Override via environment variables or a .env file.
    """

    OPENF1_BASE_URL: str = "https://api.openf1.org/v1"
    POLLING_INTERVAL: int = 5  # seconds
    CACHE_TTL_LIVE: int = 10  # seconds
    CACHE_TTL_HISTORICAL: int = 86400  # seconds (24 hours)
    DB_PATH: str = "f1_dashboard.db"
    API_KEY: Optional[str] = None

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "case_sensitive": True,
    }


def get_settings() -> Settings:
    """Create and return application settings instance."""
    return Settings()
