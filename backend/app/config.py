"""Application settings, read from environment variables or backend/.env."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_DIR = BACKEND_DIR.parent
DATA_DIR = REPO_DIR / "data"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    jwt_secret: str = "dev-only-secret-change-me-in-backend-env-file"
    jwt_days: int = 7
    cookie_secure: bool = True
    database_url: str = f"sqlite:///{(DATA_DIR / 'app.db').as_posix()}"
    frontend_dist: Path = REPO_DIR / "frontend" / "dist"
    model_dir: Path = REPO_DIR / "model"  # HRV_6h_XGBoost files + demo_wearable.csv
    demo_weather: bool = True
    policy_version: str = "2026-12-v1"
    demo_email: str = "demo@example.com"
    demo_password: str = "mejorate-demo"


settings = Settings()
