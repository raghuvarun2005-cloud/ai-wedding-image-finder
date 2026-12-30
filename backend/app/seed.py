"""Bootstrap initial administrator user (no fake photos or fake AI matches)."""

import logging

from app.config import get_settings
from app.core.security import hash_password
from app.database import SessionLocal
from app.models import User

logger = logging.getLogger(__name__)
settings = get_settings()


def bootstrap_admin() -> None:
    db = SessionLocal()
    try:
        admin_email = settings.ADMIN_EMAIL.lower().strip()
        existing = db.query(User).filter(User.email == admin_email).first()
        if existing:
            return
        admin = User(
            email=admin_email,
            hashed_password=hash_password(settings.ADMIN_PASSWORD),
            full_name=settings.ADMIN_FULL_NAME,
            studio_name="AI Wedding Moments HQ",
            role="admin",
            is_active=True,
        )
        db.add(admin)
        db.commit()
        logger.info("Bootstrapped default admin account: %s", admin_email)
    finally:
        db.close()
