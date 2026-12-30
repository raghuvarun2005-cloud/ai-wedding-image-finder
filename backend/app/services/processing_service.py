"""Asynchronous wedding photograph face-detection and embedding pipeline."""

import logging
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import List

from app.database import SessionLocal
from app.models import DetectedFace, FaceEmbedding, Photograph
from app.services.ai_service import ai_service
from app.services.storage_service import storage_service
from app.services.vector_service import vector_service

logger = logging.getLogger(__name__)

# Bounded worker pool: parallelizes disk I/O, JPEG decode, and DB writes alongside AI inference
_WORKERS = min(4, max(2, os.cpu_count() or 2))
_executor = ThreadPoolExecutor(max_workers=_WORKERS, thread_name_prefix="ai-face-worker")


def process_single_photograph(photo_id: str) -> None:
    """Run InsightFace detection & embedding extraction for one photograph."""
    db = SessionLocal()
    event_id = None
    try:
        photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
        if not photo:
            return

        event_id = photo.event_id
        storage_key = photo.storage_key
        storage_provider = photo.storage_provider
        original_filename = photo.original_filename
        needs_cleanup = (photo.face_count or 0) > 0 or photo.processed_at is not None

        photo.processing_status = "processing"
        photo.error_message = None
        db.commit()

        # Perform disk I/O and AI inference outside DB write transaction
        image_bytes = storage_service.read_bytes(storage_key, storage_provider)
        detected_faces = ai_service.detect_and_embed(image_bytes)

        # Single atomic commit for cleanup + bulk inserts + status update
        if needs_cleanup:
            db.query(FaceEmbedding).filter(FaceEmbedding.photograph_id == photo_id).delete()
            db.query(DetectedFace).filter(DetectedFace.photograph_id == photo_id).delete()

        engine_label = ai_service.engine_name[:64]
        face_rows: List[DetectedFace] = []
        emb_rows: List[FaceEmbedding] = []

        for face in detected_faces:
            face_id = str(uuid.uuid4())
            face_rows.append(
                DetectedFace(
                    id=face_id,
                    event_id=event_id,
                    photograph_id=photo_id,
                    bbox_x1=face.bbox_x1,
                    bbox_y1=face.bbox_y1,
                    bbox_x2=face.bbox_x2,
                    bbox_y2=face.bbox_y2,
                    detection_score=face.detection_score,
                    gender=face.gender,
                    age_estimate=face.age_estimate,
                )
            )
            emb_rows.append(
                FaceEmbedding(
                    id=str(uuid.uuid4()),
                    event_id=event_id,
                    photograph_id=photo_id,
                    detected_face_id=face_id,
                    model_name=engine_label,
                    dimensions=len(face.embedding),
                    embedding=face.embedding,
                )
            )

        if face_rows:
            db.add_all(face_rows)
            db.add_all(emb_rows)

        photo.face_count = len(detected_faces)
        photo.processing_status = "completed" if detected_faces else "no_faces"
        photo.processed_at = datetime.now(timezone.utc)
        photo.error_message = None
        db.commit()

        # Keep cached event embedding matrix fresh immediately
        vector_service.invalidate_event(event_id)

        logger.info(
            "Processed photo %s (%s): %d face(s) detected.",
            photo_id,
            original_filename,
            len(detected_faces),
        )
    except Exception as exc:
        logger.exception("Error processing photograph %s: %s", photo_id, exc)
        db.rollback()
        photo = db.query(Photograph).filter(Photograph.id == photo_id).first()
        if photo:
            photo.processing_status = "failed"
            photo.error_message = str(exc)[:1000]
            photo.processed_at = datetime.now(timezone.utc)
            db.commit()
        if event_id:
            vector_service.invalidate_event(event_id)
    finally:
        db.close()


def enqueue_photographs(photo_ids: List[str]) -> int:
    """Schedule photographs for background face processing."""
    if not photo_ids:
        return 0
    for pid in photo_ids:
        _executor.submit(process_single_photograph, pid)
    return len(photo_ids)


def shutdown_processing_pool() -> None:
    _executor.shutdown(wait=False)
