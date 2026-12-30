"""SQLAlchemy ORM models for AI Wedding Moments.

Supports PostgreSQL + pgvector (native Vector(512) column and cosine distance <=> operator)
and falls back cleanly to JSON float-list storage on SQLite for local development.
"""

import json
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    TypeDecorator,
)
from sqlalchemy.orm import relationship

from app.config import get_settings
from app.database import Base

settings = get_settings()

# Conditional native pgvector column type for PostgreSQL
if settings.is_postgres:
    try:
        from pgvector.sqlalchemy import Vector as PgVectorType
        EmbeddingColumnType = PgVectorType(512)
    except ImportError:  # pragma: no cover
        EmbeddingColumnType = None
else:
    EmbeddingColumnType = None


class PortableVector(TypeDecorator):
    """Stores 512-D embeddings as JSON on SQLite when pgvector is not active."""

    impl = Text
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, str):
            return value
        return json.dumps([float(x) for x in value])

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if isinstance(value, list):
            return value
        return json.loads(value)


VECTOR_TYPE = EmbeddingColumnType if EmbeddingColumnType is not None else PortableVector()


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_uuid)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(200), nullable=False)
    studio_name = Column(String(200), nullable=True)
    role = Column(String(32), nullable=False, default="photographer")  # admin | photographer
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    events = relationship(
        "WeddingEvent",
        back_populates="owner",
        cascade="all, delete-orphan",
    )


class WeddingEvent(Base):
    __tablename__ = "wedding_events"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(250), nullable=False)
    bride_name = Column(String(150), nullable=False)
    groom_name = Column(String(150), nullable=False)
    slug = Column(String(160), unique=True, nullable=False, index=True)
    event_date = Column(Date, nullable=True)
    venue = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)
    cover_image_url = Column(String(500), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    retention_days = Column(Integer, nullable=False, default=settings.DEFAULT_RETENTION_DAYS)
    retention_expires_at = Column(
        DateTime(timezone=True),
        default=lambda: utcnow() + timedelta(days=settings.DEFAULT_RETENTION_DAYS),
        nullable=True,
    )
    similarity_threshold = Column(Float, nullable=False, default=settings.FACE_SIMILARITY_THRESHOLD)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    owner = relationship("User", back_populates="events")
    access_tokens = relationship(
        "EventAccessToken",
        back_populates="event",
        cascade="all, delete-orphan",
    )
    photographs = relationship(
        "Photograph",
        back_populates="event",
        cascade="all, delete-orphan",
    )
    search_sessions = relationship(
        "GuestSearchSession",
        back_populates="event",
        cascade="all, delete-orphan",
    )


class EventAccessToken(Base):
    """Scoped access token encoded into wedding QR codes."""

    __tablename__ = "event_access_tokens"

    id = Column(String(36), primary_key=True, default=new_uuid)
    event_id = Column(String(36), ForeignKey("wedding_events.id", ondelete="CASCADE"), nullable=False, index=True)
    token = Column(String(128), unique=True, nullable=False, index=True)
    label = Column(String(120), nullable=False, default="Primary Wedding QR")
    is_active = Column(Boolean, nullable=False, default=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    scan_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    event = relationship("WeddingEvent", back_populates="access_tokens")


class Photograph(Base):
    __tablename__ = "photographs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    event_id = Column(String(36), ForeignKey("wedding_events.id", ondelete="CASCADE"), nullable=False, index=True)
    original_filename = Column(String(255), nullable=False)
    storage_key = Column(String(500), nullable=False)
    thumbnail_key = Column(String(500), nullable=True)
    storage_provider = Column(String(32), nullable=False, default="local")
    mime_type = Column(String(64), nullable=False, default="image/jpeg")
    file_size_bytes = Column(Integer, nullable=False, default=0)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    processing_status = Column(
        String(32),
        nullable=False,
        default="pending",
        index=True,
    )  # pending | processing | completed | no_faces | failed
    face_count = Column(Integer, nullable=False, default=0)
    error_message = Column(Text, nullable=True)
    uploaded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    processed_at = Column(DateTime(timezone=True), nullable=True)

    event = relationship("WeddingEvent", back_populates="photographs")
    detected_faces = relationship(
        "DetectedFace",
        back_populates="photograph",
        cascade="all, delete-orphan",
    )


class DetectedFace(Base):
    __tablename__ = "detected_faces"

    id = Column(String(36), primary_key=True, default=new_uuid)
    event_id = Column(String(36), ForeignKey("wedding_events.id", ondelete="CASCADE"), nullable=False, index=True)
    photograph_id = Column(String(36), ForeignKey("photographs.id", ondelete="CASCADE"), nullable=False, index=True)
    bbox_x1 = Column(Float, nullable=False)
    bbox_y1 = Column(Float, nullable=False)
    bbox_x2 = Column(Float, nullable=False)
    bbox_y2 = Column(Float, nullable=False)
    detection_score = Column(Float, nullable=False, default=0.0)
    gender = Column(String(16), nullable=True)
    age_estimate = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    photograph = relationship("Photograph", back_populates="detected_faces")
    embedding = relationship(
        "FaceEmbedding",
        back_populates="detected_face",
        uselist=False,
        cascade="all, delete-orphan",
    )


class FaceEmbedding(Base):
    """512-dimensional L2-normalized InsightFace ArcFace embedding vector."""

    __tablename__ = "face_embeddings"
    __table_args__ = (
        Index("ix_face_embeddings_event_photo", "event_id", "photograph_id"),
    )

    id = Column(String(36), primary_key=True, default=new_uuid)
    event_id = Column(String(36), ForeignKey("wedding_events.id", ondelete="CASCADE"), nullable=False, index=True)
    photograph_id = Column(String(36), ForeignKey("photographs.id", ondelete="CASCADE"), nullable=False, index=True)
    detected_face_id = Column(
        String(36),
        ForeignKey("detected_faces.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    model_name = Column(String(64), nullable=False, default="buffalo_s")
    dimensions = Column(Integer, nullable=False, default=512)
    embedding = Column(VECTOR_TYPE, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    detected_face = relationship("DetectedFace", back_populates="embedding")


class GuestSearchSession(Base):
    """Audit log of consent-verified guest face searches (selfie bytes are NOT stored)."""

    __tablename__ = "guest_search_sessions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    event_id = Column(String(36), ForeignKey("wedding_events.id", ondelete="CASCADE"), nullable=False, index=True)
    access_token_id = Column(
        String(36),
        ForeignKey("event_access_tokens.id", ondelete="SET NULL"),
        nullable=True,
    )
    session_token = Column(String(96), unique=True, nullable=False, index=True)
    consent_given = Column(Boolean, nullable=False, default=False)
    consent_timestamp = Column(DateTime(timezone=True), nullable=True)
    faces_detected_in_selfie = Column(Integer, nullable=False, default=0)
    match_count = Column(Integer, nullable=False, default=0)
    matched_photo_ids_json = Column(Text, nullable=False, default="[]")
    search_duration_ms = Column(Integer, nullable=False, default=0)
    selfie_deleted = Column(Boolean, nullable=False, default=True)
    status = Column(String(32), nullable=False, default="completed")  # completed | no_face | error
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    event = relationship("WeddingEvent", back_populates="search_sessions")
