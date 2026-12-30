"""Admin dashboard analytics, recent uploads, and event overview."""

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.security import require_admin
from app.database import get_db
from app.models import (
    DetectedFace,
    EventAccessToken,
    GuestSearchSession,
    Photograph,
    User,
    WeddingEvent,
)
from app.routers.events import serialize_event
from app.schemas import AdminOverviewResponse, RecentUploadItem
from app.services.ai_service import ai_service
from app.services.storage_service import storage_service

router = APIRouter(prefix="/api/admin", tags=["Admin Dashboard"])
settings = get_settings()


@router.get("/overview", response_model=AdminOverviewResponse)
def get_admin_overview(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    total_events = db.query(func.count(WeddingEvent.id)).scalar() or 0
    active_events = (
        db.query(func.count(WeddingEvent.id))
        .filter(WeddingEvent.is_active.is_(True))
        .scalar()
        or 0
    )
    total_photos = db.query(func.count(Photograph.id)).scalar() or 0
    processed_photos = (
        db.query(func.count(Photograph.id))
        .filter(Photograph.processing_status == "completed")
        .scalar()
        or 0
    )
    total_faces = db.query(func.count(DetectedFace.id)).scalar() or 0
    total_searches = db.query(func.count(GuestSearchSession.id)).scalar() or 0
    total_users = db.query(func.count(User.id)).scalar() or 0

    recent_rows = (
        db.query(Photograph, WeddingEvent.title)
        .join(WeddingEvent, Photograph.event_id == WeddingEvent.id)
        .order_by(Photograph.uploaded_at.desc())
        .limit(12)
        .all()
    )

    base = settings.BACKEND_URL.rstrip("/")
    recent_uploads = []
    for photo, event_title in recent_rows:
        tok_row = (
            db.query(EventAccessToken)
            .filter(
                EventAccessToken.event_id == photo.event_id,
                EventAccessToken.is_active.is_(True),
            )
            .order_by(EventAccessToken.created_at.asc())
            .first()
        )
        suffix = f"?token={tok_row.token}" if tok_row else ""
        recent_uploads.append(
            RecentUploadItem(
                id=photo.id,
                event_id=photo.event_id,
                event_title=event_title,
                original_filename=photo.original_filename,
                processing_status=photo.processing_status,
                face_count=photo.face_count,
                file_size_bytes=photo.file_size_bytes,
                uploaded_at=photo.uploaded_at,
                thumbnail_url=f"{base}/api/photos/{photo.id}/thumbnail{suffix}",
            )
        )

    events = db.query(WeddingEvent).order_by(WeddingEvent.created_at.desc()).all()

    return AdminOverviewResponse(
        total_events=total_events,
        active_events=active_events,
        total_photographs=total_photos,
        processed_photographs=processed_photos,
        total_detected_faces=total_faces,
        total_guest_searches=total_searches,
        total_users=total_users,
        database_backend="PostgreSQL + pgvector" if settings.is_postgres else "SQLite (local dev)",
        storage_provider=storage_service.provider,
        ai_engine=ai_service.engine_name,
        recent_uploads=recent_uploads,
        events=[serialize_event(db, ev) for ev in events],
    )
