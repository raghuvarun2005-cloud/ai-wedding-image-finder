"""Wedding event management, QR access tokens, and data retention controls."""

from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.security import generate_event_token, get_current_user, slugify
from app.database import get_db
from app.models import (
    DetectedFace,
    EventAccessToken,
    GuestSearchSession,
    Photograph,
    User,
    WeddingEvent,
)
from app.schemas import (
    AccessTokenCreateRequest,
    AccessTokenResponse,
    EventCreateRequest,
    EventResponse,
    EventStats,
    EventUpdateRequest,
)
from app.services.qr_service import generate_qr_png
from app.services.storage_service import storage_service

router = APIRouter(prefix="/api/events", tags=["Wedding Events"])
settings = get_settings()


def _assert_event_access(event: WeddingEvent, user: User) -> None:
    if user.role != "admin" and event.owner_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this wedding event.",
        )


def get_event_for_user(db: Session, event_id: str, user: User) -> WeddingEvent:
    event = db.query(WeddingEvent).filter(WeddingEvent.id == event_id).first()
    if not event:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wedding event not found.",
        )
    _assert_event_access(event, user)
    return event


def build_event_stats(db: Session, event_id: str) -> EventStats:
    status_counts = (
        db.query(Photograph.processing_status, func.count(Photograph.id))
        .filter(Photograph.event_id == event_id)
        .group_by(Photograph.processing_status)
        .all()
    )
    counts = {st: cnt for st, cnt in status_counts}
    total_photos = sum(counts.values())
    total_faces = (
        db.query(func.count(DetectedFace.id))
        .filter(DetectedFace.event_id == event_id)
        .scalar()
        or 0
    )
    total_searches = (
        db.query(func.count(GuestSearchSession.id))
        .filter(GuestSearchSession.event_id == event_id)
        .scalar()
        or 0
    )
    return EventStats(
        total_photos=total_photos,
        processed_photos=counts.get("completed", 0),
        pending_photos=counts.get("pending", 0),
        processing_photos=counts.get("processing", 0),
        failed_photos=counts.get("failed", 0),
        no_face_photos=counts.get("no_faces", 0),
        total_faces=total_faces,
        total_searches=total_searches,
    )


def serialize_event(db: Session, event: WeddingEvent) -> EventResponse:
    primary_token_row = (
        db.query(EventAccessToken)
        .filter(EventAccessToken.event_id == event.id, EventAccessToken.is_active.is_(True))
        .order_by(EventAccessToken.created_at.asc())
        .first()
    )
    primary_token = primary_token_row.token if primary_token_row else None
    guest_url = (
        f"{settings.FRONTEND_URL.rstrip('/')}/event/{primary_token}" if primary_token else None
    )
    qr_image_url = (
        f"{settings.BACKEND_URL.rstrip('/')}/api/guest/{primary_token}/qr.png"
        if primary_token
        else None
    )
    return EventResponse(
        id=event.id,
        owner_id=event.owner_id,
        title=event.title,
        bride_name=event.bride_name,
        groom_name=event.groom_name,
        slug=event.slug,
        event_date=event.event_date,
        venue=event.venue,
        description=event.description,
        cover_image_url=event.cover_image_url,
        is_active=event.is_active,
        retention_days=event.retention_days,
        retention_expires_at=event.retention_expires_at,
        similarity_threshold=event.similarity_threshold,
        created_at=event.created_at,
        updated_at=event.updated_at,
        primary_token=primary_token,
        guest_url=guest_url,
        qr_image_url=qr_image_url,
        stats=build_event_stats(db, event.id),
    )


@router.get("", response_model=List[EventResponse])
def list_events(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(WeddingEvent)
    if current_user.role != "admin":
        query = query.filter(WeddingEvent.owner_id == current_user.id)
    events = query.order_by(WeddingEvent.created_at.desc()).all()
    return [serialize_event(db, ev) for ev in events]


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    event = WeddingEvent(
        owner_id=current_user.id,
        title=payload.title.strip(),
        bride_name=payload.bride_name.strip(),
        groom_name=payload.groom_name.strip(),
        slug=slugify(f"{payload.bride_name}-{payload.groom_name}"),
        event_date=payload.event_date,
        venue=payload.venue.strip() if payload.venue else None,
        description=payload.description.strip() if payload.description else None,
        retention_days=payload.retention_days,
        retention_expires_at=now + timedelta(days=payload.retention_days),
        similarity_threshold=payload.similarity_threshold,
        is_active=True,
    )
    db.add(event)
    db.flush()

    access_token = EventAccessToken(
        event_id=event.id,
        token=generate_event_token(),
        label="Primary Wedding QR",
        is_active=True,
        expires_at=event.retention_expires_at,
    )
    db.add(access_token)
    db.commit()
    db.refresh(event)
    return serialize_event(db, event)


@router.get("/{event_id}", response_model=EventResponse)
def get_event(
    event_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    return serialize_event(db, event)


@router.patch("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: str,
    payload: EventUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(event, field, value)

    if "retention_days" in update_data and update_data["retention_days"] is not None:
        base_time = event.created_at or datetime.now(timezone.utc)
        if base_time.tzinfo is None:
            base_time = base_time.replace(tzinfo=timezone.utc)
        event.retention_expires_at = base_time + timedelta(days=event.retention_days)

    db.commit()
    db.refresh(event)
    return serialize_event(db, event)


@router.delete("/{event_id}", status_code=status.HTTP_200_OK)
def delete_event(
    event_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Permanently delete a wedding event, its stored photos, and all facial embeddings."""
    event = get_event_for_user(db, event_id, current_user)
    photos = db.query(Photograph).filter(Photograph.event_id == event.id).all()
    for p in photos:
        storage_service.delete(p.storage_key, p.storage_provider)
        storage_service.delete(p.thumbnail_key, p.storage_provider)

    db.delete(event)
    db.commit()
    from app.services.vector_service import vector_service
    vector_service.invalidate_event(event_id)
    return {
        "deleted": True,
        "event_id": event_id,
        "photos_purged": len(photos),
        "message": "Wedding event and all associated photographs and biometric embeddings permanently deleted.",
    }


@router.get("/{event_id}/qr")
def download_event_qr(
    event_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    token_row = (
        db.query(EventAccessToken)
        .filter(EventAccessToken.event_id == event.id, EventAccessToken.is_active.is_(True))
        .order_by(EventAccessToken.created_at.asc())
        .first()
    )
    if not token_row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active QR access token found for this event. Create one first.",
        )
    guest_url = f"{settings.FRONTEND_URL.rstrip('/')}/event/{token_row.token}"
    png_bytes = generate_qr_png(guest_url)
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={
            "Content-Disposition": f'inline; filename="qr-{event.slug}.png"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/{event_id}/tokens", response_model=List[AccessTokenResponse])
def list_event_tokens(
    event_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    tokens = (
        db.query(EventAccessToken)
        .filter(EventAccessToken.event_id == event.id)
        .order_by(EventAccessToken.created_at.desc())
        .all()
    )
    return [
        AccessTokenResponse(
            id=t.id,
            event_id=t.event_id,
            token=t.token,
            label=t.label,
            is_active=t.is_active,
            expires_at=t.expires_at,
            scan_count=t.scan_count,
            created_at=t.created_at,
            guest_url=f"{settings.FRONTEND_URL.rstrip('/')}/event/{t.token}",
            qr_image_url=f"{settings.BACKEND_URL.rstrip('/')}/api/guest/{t.token}/qr.png",
        )
        for t in tokens
    ]


@router.post("/{event_id}/tokens", response_model=AccessTokenResponse, status_code=status.HTTP_201_CREATED)
def create_event_token(
    event_id: str,
    payload: AccessTokenCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    expires_at = None
    if payload.expires_in_days:
        expires_at = datetime.now(timezone.utc) + timedelta(days=payload.expires_in_days)
    elif event.retention_expires_at:
        expires_at = event.retention_expires_at

    t = EventAccessToken(
        event_id=event.id,
        token=generate_event_token(),
        label=payload.label.strip(),
        is_active=True,
        expires_at=expires_at,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return AccessTokenResponse(
        id=t.id,
        event_id=t.event_id,
        token=t.token,
        label=t.label,
        is_active=t.is_active,
        expires_at=t.expires_at,
        scan_count=t.scan_count,
        created_at=t.created_at,
        guest_url=f"{settings.FRONTEND_URL.rstrip('/')}/event/{t.token}",
        qr_image_url=f"{settings.BACKEND_URL.rstrip('/')}/api/guest/{t.token}/qr.png",
    )


@router.delete("/{event_id}/tokens/{token_id}", status_code=status.HTTP_200_OK)
def revoke_event_token(
    event_id: str,
    token_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    t = (
        db.query(EventAccessToken)
        .filter(EventAccessToken.id == token_id, EventAccessToken.event_id == event.id)
        .first()
    )
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Access token not found.")
    t.is_active = False
    db.commit()
    return {"revoked": True, "token_id": token_id}
