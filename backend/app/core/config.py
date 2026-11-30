"""Application settings, read from environment variables (prefix `PI_`) or `backend/.env`."""
from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
REPO_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(BACKEND_DIR / ".env"), env_prefix="PI_", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    # No default secret is shipped. Production refuses to start without one;
    # development generates one on first run and keeps it in the storage folder.
    secret_key: str | None = None
    access_token_minutes: int = 12 * 60

    database_url: str = f"sqlite:///{BACKEND_DIR / 'data' / 'app.db'}"
    redis_url: str | None = None

    ml_dir: Path = REPO_DIR / "ml"
    models_dir: Path | None = None            # defaults to <ml_dir>/models
    inference_device: str | None = None       # cuda / mps / cpu; auto-detected when unset
    storage_dir: Path = BACKEND_DIR / "data" / "storage"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    max_text_chars: int = 20_000
    max_upload_bytes: int = 10 * 1024 * 1024
    rate_limit_auth_per_minute: int = 10
    rate_limit_analysis_per_minute: int = 30
    log_level: str = "INFO"

    @property
    def models_path(self) -> Path:
        return self.models_dir or self.ml_dir / "models"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def resolved_secret(self) -> str:
        if self.secret_key:
            return self.secret_key
        if self.environment == "production":
            raise RuntimeError("PI_SECRET_KEY must be set in production.")
        if self.environment == "test":
            return "test-only-" + "0" * 32
        path = self.storage_dir / ".dev_secret"
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(secrets.token_urlsafe(48))
            path.chmod(0o600)
        return path.read_text().strip()


@lru_cache
def get_settings() -> Settings:
    return Settings()
