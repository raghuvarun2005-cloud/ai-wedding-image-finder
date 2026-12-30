"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    APP_NAME: str = "AI Wedding Moments"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False

    # Database (PostgreSQL + pgvector recommended; SQLite supported for local dev)
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'wedding_moments.db').as_posix()}"

    # Security / JWT
    SECRET_KEY: str = "dev-only-secret-change-in-production-ai-wedding-moments-9f8e7d6c"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720

    # Initial Admin bootstrap (only used when users table is empty)
    ADMIN_EMAIL: str = "admin@aiweddingmoments.com"
    ADMIN_PASSWORD: str = "ChangeMe123!"
    ADMIN_FULL_NAME: str = "Studio Administrator"

    # URLs & CORS
    FRONTEND_URL: str = "http://localhost:5173"
    BACKEND_URL: str = "http://localhost:8000"
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Storage: local | cloudinary | s3
    STORAGE_PROVIDER: str = "local"
    LOCAL_STORAGE_PATH: str = str(BASE_DIR / "storage")

    # Cloudinary
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""
    CLOUDINARY_FOLDER: str = "ai-wedding-moments"

    # AWS S3
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_REGION: str = "us-east-1"
    AWS_S3_BUCKET: str = ""
    AWS_S3_PUBLIC_BASE_URL: str = ""

    # AI Facial Recognition (InsightFace)
    INSIGHTFACE_MODEL_NAME: str = "buffalo_s"
    INSIGHTFACE_MODEL_DIR: str = str(BASE_DIR / "models_cache")
    FACE_DETECTION_SCORE_THRESHOLD: float = 0.50
    FACE_SIMILARITY_THRESHOLD: float = 0.40
    MAX_MATCH_RESULTS: int = 100

    # Uploads & Retention
    MAX_UPLOAD_SIZE_MB: int = 1024
    DEFAULT_RETENTION_DAYS: int = 90
    DELETE_SELFIE_IMMEDIATELY: bool = True

    @property
    def allowed_origins_list(self) -> List[str]:
        origins = [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        if self.FRONTEND_URL and self.FRONTEND_URL not in origins:
            origins.append(self.FRONTEND_URL)
        return origins

    @property
    def is_postgres(self) -> bool:
        return self.DATABASE_URL.lower().startswith("postgresql")

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def storage_root(self) -> Path:
        p = Path(self.LOCAL_STORAGE_PATH)
        if not p.is_absolute():
            p = BASE_DIR / p
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def model_cache_root(self) -> Path:
        p = Path(self.INSIGHTFACE_MODEL_DIR)
        if not p.is_absolute():
            p = BASE_DIR / p
        p.mkdir(parents=True, exist_ok=True)
        return p


@lru_cache()
def get_settings() -> Settings:
    return Settings()
