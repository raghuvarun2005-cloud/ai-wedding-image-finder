"""Public QR-token-scoped wedding guest interface and consent-gated selfie search."""

import json
import time
from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.security import generate_session_token
from app.core.validators import read_upload_with_limit, validate_and_normalize_image
from app.database import get_db
from app.models import EventAccessToken, GuestSearchSession, Photograph, WeddingEvent
from app.schemas import (
    BulkDownloadRequest,
    GuestEventInfoResponse,
    GuestSearchResponse,
    MatchedPhotoItem,
)
from app.services.ai_service import ai_service
from app.services.qr_service import generate_qr_png
from app.services.storage_service import storage_service
from app.services.vector_service import vector_service

router = APIRouter(prefix="/api/guest", tags=["Guest Face Finder"])
settings = get_settings()


def _resolve_valid_event_token(db: Session, token: str) -> tuple[EventAccessToken, WeddingEvent]:
    token_row = db.query(EventAccessToken).filter(EventAccessToken.token == token).first()
    if not token_row or not token_row.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This wedding QR code is invalid or has been revoked.",
        )

    now = datetime.now(timezone.utc)
    if token_row.expires_at:
        exp = token_row.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp < now:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This wedding QR code has expired.",
            )

    event = db.query(WeddingEvent).filter(WeddingEvent.id == token_row.event_id).first()
    if not event or not event.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This wedding event gallery is currently inactive.",
        )

    if event.retention_expires_at:
        ret_exp = event.retention_expires_at
        if ret_exp.tzinfo is None:
            ret_exp = ret_exp.replace(tzinfo=timezone.utc)
        if ret_exp < now:
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="This wedding event has passed its data retention window.",
            )

    return token_row, event


def _build_match_item(photo: Photograph, similarity: float, event_token: str) -> MatchedPhotoItem:
    base = settings.BACKEND_URL.rstrip("/")
    # Display intuitive confidence percentage (clamped 0-99.9%)
    confidence = round(min(max(similarity, 0.0), 0.999) * 100.0, 1)
    return MatchedPhotoItem(
        photo_id=photo.id,
        original_filename=photo.original_filename,
        width=photo.width,
        height=photo.height,
        face_count=photo.face_count,
        similarity=round(similarity, 4),
        confidence_percent=confidence,
        image_url=f"{base}/api/photos/{photo.id}/file?token={event_token}",
        thumbnail_url=f"{base}/api/photos/{photo.id}/thumbnail?token={event_token}",
        download_url=f"{base}/api/photos/{photo.id}/download?token={event_token}",
    )


@router.get("/{event_token}", response_model=GuestEventInfoResponse)
def get_guest_event_info(event_token: str, db: Session = Depends(get_db)):
    token_row, event = _resolve_valid_event_token(db, event_token)
    token_row.scan_count = (token_row.scan_count or 0) + 1
    db.commit()

    total_photos = (
        db.query(func.count(Photograph.id))
        .filter(Photograph.event_id == event.id)
        .scalar()
        or 0
    )
    indexed_photos = (
        db.query(func.count(Photograph.id))
        .filter(Photograph.event_id == event.id, Photograph.processing_status == "completed")
        .scalar()
        or 0
    )

    return GuestEventInfoResponse(
        event_id=event.id,
        title=event.title,
        bride_name=event.bride_name,
        groom_name=event.groom_name,
        event_date=event.event_date,
        venue=event.venue,
        description=event.description,
        total_photos=total_photos,
        indexed_photos=indexed_photos,
        ai_engine=ai_service.engine_name,
        privacy_notice=(
            "Your selfie is processed in memory solely to generate a temporary facial embedding "
            "and find your photographs inside this wedding event. It is deleted immediately after matching."
        ),
    )


@router.get("/{event_token}/qr.png")
def get_public_qr_png(event_token: str, db: Session = Depends(get_db)):
    _resolve_valid_event_token(db, event_token)
    guest_url = f"{settings.FRONTEND_URL.rstrip('/')}/event/{event_token}"
    png_bytes = generate_qr_png(guest_url)
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.post("/{event_token}/search", response_model=GuestSearchResponse)
async def search_guest_photos(
    event_token: str,
    selfie: UploadFile = File(...),
    consent: bool = Form(...),
    db: Session = Depends(get_db),
):
    """Receive a guest selfie, verify consent, extract InsightFace embedding, and search event."""
    if not consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit biometric processing consent is required before analyzing your selfie.",
        )

    token_row, event = _resolve_valid_event_token(db, event_token)
    started = time.perf_counter()

    import asyncio

    raw_bytes = await read_upload_with_limit(
        selfie, filename=selfie.filename or "selfie.jpg"
    )
    # Keep normalized selfie only in RAM — never write selfie to disk/storage
    norm_bytes, _mime, _ext, _w, _h = await asyncio.to_thread(
        validate_and_normalize_image,
        raw_bytes,
        selfie.filename or "selfie.jpg",
        selfie.content_type,
        1024,
    )

    try:
        query_embedding, faces_detected = await asyncio.to_thread(
            ai_service.extract_selfie_embedding, norm_bytes
        )
    finally:
        # Explicitly drop reference to selfie bytes immediately
        del raw_bytes
        del norm_bytes

    consent_time = datetime.now(timezone.utc)
    session_token = generate_session_token()

    if not query_embedding or faces_detected == 0:
        duration_ms = int((time.perf_counter() - started) * 1000)
        session = GuestSearchSession(
            event_id=event.id,
            access_token_id=token_row.id,
            session_token=session_token,
            consent_given=True,
            consent_timestamp=consent_time,
            faces_detected_in_selfie=0,
            match_count=0,
            matched_photo_ids_json="[]",
            search_duration_ms=duration_ms,
            selfie_deleted=settings.DELETE_SELFIE_IMMEDIATELY,
            status="no_face",
        )
        db.add(session)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No clear face was detected in your selfie. Please try again in good lighting looking straight at the camera.",
        )

    threshold = float(event.similarity_threshold or settings.FACE_SIMILARITY_THRESHOLD)
    matched_results = vector_service.search_event_faces(
        db=db,
        event_id=event.id,
        query_embedding=query_embedding,
        threshold=threshold,
        limit=settings.MAX_MATCH_RESULTS,
    )

    duration_ms = int((time.perf_counter() - started) * 1000)
    matched_ids = [r.photograph.id for r in matched_results]

    session = GuestSearchSession(
        event_id=event.id,
        access_token_id=token_row.id,
        session_token=session_token,
        consent_given=True,
        consent_timestamp=consent_time,
        faces_detected_in_selfie=faces_detected,
        match_count=len(matched_results),
        matched_photo_ids_json=json.dumps(matched_ids),
        search_duration_ms=duration_ms,
        selfie_deleted=settings.DELETE_SELFIE_IMMEDIATELY,
        status="completed",
    )
    db.add(session)
    db.commit()

    items = [_build_match_item(r.photograph, r.similarity, event_token) for r in matched_results]
    msg = (
        f"We found {len(items)} wedding moment{'s' if len(items) != 1 else ''} featuring you!"
        if items
        else "No matching photographs were found in this wedding gallery yet. Check back soon as more photos are uploaded."
    )

    return GuestSearchResponse(
        session_token=session_token,
        event_id=event.id,
        bride_name=event.bride_name,
        groom_name=event.groom_name,
        event_title=event.title,
        faces_detected_in_selfie=faces_detected,
        total_matches=len(items),
        search_duration_ms=duration_ms,
        threshold_used=threshold,
        vector_backend=vector_service.backend_name,
        ai_engine=ai_service.engine_name,
        selfie_deleted=settings.DELETE_SELFIE_IMMEDIATELY,
        message=msg,
        matches=items,
    )


@router.post("/{event_token}/download-zip")
def download_selected_zip(
    event_token: str,
    payload: BulkDownloadRequest,
    db: Session = Depends(get_db),
):
    """Download multiple selected photographs from this wedding event as a ZIP file."""
    _token_row, event = _resolve_valid_event_token(db, event_token)
    photos = (
        db.query(Photograph)
        .filter(
            Photograph.event_id == event.id,
            Photograph.id.in_(payload.photo_ids),
        )
        .all()
    )
    if not photos:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No matching photographs found for this event.",
        )

    zip_bytes = storage_service.build_zip_bytes(
        (p.original_filename, p.storage_key, p.storage_provider) for p in photos
    )
    filename = f"{event.slug}-moments.zip"
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
