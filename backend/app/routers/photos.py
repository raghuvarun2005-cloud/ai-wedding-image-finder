"""Photograph upload, async processing, management, and secure media serving."""

import asyncio
import uuid
from typing import List, Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.security import get_current_user
from app.core.validators import (
    create_thumbnail_bytes,
    read_upload_with_limit,
    sanitize_filename,
    validate_and_normalize_image,
)
from app.database import get_db
from app.models import DetectedFace, EventAccessToken, Photograph, User
from app.routers.events import get_event_for_user
from app.schemas import (
    DetectedFaceResponse,
    PhotographResponse,
    ProcessEventResponse,
    UploadBatchResponse,
)
from app.services.processing_service import enqueue_photographs, process_single_photograph
from app.services.storage_service import storage_service
from app.services.vector_service import vector_service

router = APIRouter(tags=["Photographs"])
settings = get_settings()


def serialize_photo(photo: Photograph, event_token: Optional[str] = None) -> PhotographResponse:
    base = settings.BACKEND_URL.rstrip("/")
    suffix = f"?token={event_token}" if event_token else ""
    return PhotographResponse(
        id=photo.id,
        event_id=photo.event_id,
        original_filename=photo.original_filename,
        storage_provider=photo.storage_provider,
        mime_type=photo.mime_type,
        file_size_bytes=photo.file_size_bytes,
        width=photo.width,
        height=photo.height,
        processing_status=photo.processing_status,
        face_count=photo.face_count,
        error_message=photo.error_message,
        uploaded_at=photo.uploaded_at,
        processed_at=photo.processed_at,
        image_url=f"{base}/api/photos/{photo.id}/file{suffix}",
        thumbnail_url=f"{base}/api/photos/{photo.id}/thumbnail{suffix}",
        download_url=f"{base}/api/photos/{photo.id}/download{suffix}",
    )


def _authorize_photo_read(
    db: Session,
    photo: Photograph,
    event_token: Optional[str] = None,
    auth_token: Optional[str] = None,
) -> None:
    """Allow reading a photo ONLY with a valid event QR token for that exact event,
    or a valid owner/admin JWT."""
    if event_token:
        tok_id = (
            db.query(EventAccessToken.id)
            .filter(
                EventAccessToken.token == event_token,
                EventAccessToken.event_id == photo.event_id,
                EventAccessToken.is_active.is_(True),
            )
            .scalar()
        )
        if tok_id:
            return

    if auth_token:
        try:
            payload = jwt.decode(auth_token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
            user_id = payload.get("sub")
            if user_id:
                user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
                if user and (user.role == "admin" or photo.event.owner_id == user.id):
                    return
        except JWTError:
            pass

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Unauthorized access to this wedding photograph.",
    )


@router.get("/api/events/{event_id}/photos", response_model=List[PhotographResponse])
def list_event_photos(
    event_id: str,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    query = db.query(Photograph).filter(Photograph.event_id == event.id)
    if status_filter and status_filter != "all":
        query = query.filter(Photograph.processing_status == status_filter)
    photos = query.order_by(Photograph.uploaded_at.desc()).all()

    primary_tok = (
        db.query(EventAccessToken)
        .filter(EventAccessToken.event_id == event.id, EventAccessToken.is_active.is_(True))
        .order_by(EventAccessToken.created_at.asc())
        .first()
    )
    tok_val = primary_tok.token if primary_tok else None
    return [serialize_photo(p, event_token=tok_val) for p in photos]


@router.post("/api/events/{event_id}/photos/upload", response_model=UploadBatchResponse, status_code=status.HTTP_201_CREATED)
async def upload_event_photos(
    event_id: str,
    files: List[UploadFile] = File(...),
    auto_process: bool = Form(default=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files were provided for upload.",
        )

    uploaded_photos: List[Photograph] = []
    errors: List[str] = []

    def _process_and_store_upload(
        raw_bytes: bytes,
        safe_name: str,
        content_type: str | None,
        ev_id: str,
    ):
        norm_bytes, mime_type, ext, width, height = validate_and_normalize_image(
            raw_bytes, safe_name, content_type
        )
        thumb_bytes = create_thumbnail_bytes(norm_bytes)
        photo_id = str(uuid.uuid4())
        orig_key = f"events/{ev_id}/originals/{photo_id}{ext}"
        thumb_key = f"events/{ev_id}/thumbs/{photo_id}.jpg"
        saved_key, provider = storage_service.save_bytes(orig_key, norm_bytes, mime_type)
        saved_thumb_key, _ = storage_service.save_bytes(thumb_key, thumb_bytes, "image/jpeg")
        return (
            photo_id,
            saved_key,
            saved_thumb_key,
            provider,
            mime_type,
            len(norm_bytes),
            width,
            height,
        )

    for upload in files:
        safe_name = sanitize_filename(upload.filename or "photo.jpg")
        try:
            raw_bytes = await read_upload_with_limit(upload, filename=safe_name)
            (
                photo_id,
                saved_key,
                saved_thumb_key,
                provider,
                mime_type,
                file_size,
                width,
                height,
            ) = await asyncio.to_thread(
                _process_and_store_upload,
                raw_bytes,
                safe_name,
                upload.content_type,
                event.id,
            )

            photo = Photograph(
                id=photo_id,
                event_id=event.id,
                original_filename=safe_name,
                storage_key=saved_key,
                thumbnail_key=saved_thumb_key,
                storage_provider=provider,
                mime_type=mime_type,
                file_size_bytes=file_size,
                width=width,
                height=height,
                processing_status="pending",
                face_count=0,
            )
            db.add(photo)
            uploaded_photos.append(photo)
        except HTTPException as exc:
            errors.append(f"{safe_name}: {exc.detail}")
        except Exception as exc:
            errors.append(f"{safe_name}: {exc}")

    db.commit()
    for p in uploaded_photos:
        db.refresh(p)

    if auto_process and uploaded_photos:
        enqueue_photographs([p.id for p in uploaded_photos])

    primary_tok = (
        db.query(EventAccessToken)
        .filter(EventAccessToken.event_id == event.id, EventAccessToken.is_active.is_(True))
        .order_by(EventAccessToken.created_at.asc())
        .first()
    )
    tok_val = primary_tok.token if primary_tok else None

    return UploadBatchResponse(
        uploaded_count=len(uploaded_photos),
        skipped_count=len(errors),
        errors=errors,
        photographs=[serialize_photo(p, event_token=tok_val) for p in uploaded_photos],
    )


@router.post("/api/events/{event_id}/photos/process", response_model=ProcessEventResponse)
def trigger_event_processing(
    event_id: str,
    reprocess_all: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = get_event_for_user(db, event_id, current_user)
    query = db.query(Photograph).filter(Photograph.event_id == event.id)
    if not reprocess_all:
        query = query.filter(Photograph.processing_status.in_(["pending", "failed"]))
    photos = query.all()
    if not photos:
        return ProcessEventResponse(
            event_id=event.id,
            queued_count=0,
            message="All photographs in this event are already processed.",
        )

    for p in photos:
        p.processing_status = "pending"
    db.commit()

    queued = enqueue_photographs([p.id for p in photos])
    return ProcessEventResponse(
        event_id=event.id,
        queued_count=queued,
        message=f"Queued {queued} photograph(s) for AI face detection and embedding extraction.",
    )


@router.post("/api/photos/{photo_id}/process", response_model=PhotographResponse)
def process_photo_now(
    photo_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph not found.")
    get_event_for_user(db, photo.event_id, current_user)
    process_single_photograph(photo.id)
    db.refresh(photo)
    return serialize_photo(photo)


@router.get("/api/photos/{photo_id}/faces", response_model=List[DetectedFaceResponse])
def list_photo_faces(
    photo_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph not found.")
    get_event_for_user(db, photo.event_id, current_user)
    faces = db.query(DetectedFace).filter(DetectedFace.photograph_id == photo.id).all()
    return [DetectedFaceResponse.model_validate(f) for f in faces]


@router.delete("/api/photos/{photo_id}")
def delete_photo(
    photo_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph not found.")
    get_event_for_user(db, photo.event_id, current_user)

    event_id = photo.event_id
    storage_service.delete(photo.storage_key, photo.storage_provider)
    storage_service.delete(photo.thumbnail_key, photo.storage_provider)
    db.delete(photo)
    db.commit()
    vector_service.invalidate_event(event_id)
    return {"deleted": True, "photo_id": photo_id}


@router.get("/api/photos/{photo_id}/file")
def serve_photo_file(
    photo_id: str,
    token: Optional[str] = Query(default=None),
    auth: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph not found.")
    _authorize_photo_read(db, photo, event_token=token, auth_token=auth)

    cache_headers = {"Cache-Control": "private, max-age=86400, immutable"}
    try:
        local_path = storage_service.get_local_file_path(photo.storage_key, photo.storage_provider)
        if local_path is not None:
            return FileResponse(path=str(local_path), media_type=photo.mime_type, headers=cache_headers)
        data = storage_service.read_bytes(photo.storage_key, photo.storage_provider)
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored image not found.")
    return Response(content=data, media_type=photo.mime_type, headers=cache_headers)


@router.get("/api/photos/{photo_id}/thumbnail")
def serve_photo_thumbnail(
    photo_id: str,
    token: Optional[str] = Query(default=None),
    auth: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph not found.")
    _authorize_photo_read(db, photo, event_token=token, auth_token=auth)

    key = photo.thumbnail_key or photo.storage_key
    media_type = "image/jpeg" if photo.thumbnail_key else photo.mime_type
    cache_headers = {"Cache-Control": "private, max-age=86400, immutable"}
    try:
        local_path = storage_service.get_local_file_path(key, photo.storage_provider)
        if local_path is not None:
            return FileResponse(path=str(local_path), media_type=media_type, headers=cache_headers)
        data = storage_service.read_bytes(key, photo.storage_provider)
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored thumbnail not found.")
    return Response(content=data, media_type=media_type, headers=cache_headers)


@router.get("/api/photos/{photo_id}/download")
def download_photo_file(
    photo_id: str,
    token: Optional[str] = Query(default=None),
    auth: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph not found.")
    _authorize_photo_read(db, photo, event_token=token, auth_token=auth)

    safe_dl = sanitize_filename(photo.original_filename)
    try:
        local_path = storage_service.get_local_file_path(photo.storage_key, photo.storage_provider)
        if local_path is not None:
            return FileResponse(
                path=str(local_path),
                media_type=photo.mime_type,
                filename=safe_dl,
                headers={"Cache-Control": "private, max-age=86400, immutable"},
            )
        data = storage_service.read_bytes(photo.storage_key, photo.storage_provider)
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored image not found.")
    return Response(
        content=data,
        media_type=photo.mime_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_dl}"'},
    )
