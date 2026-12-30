"""Pydantic v2 request and response schemas."""

from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ---------- Auth ----------

class UserRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=200)
    studio_name: Optional[str] = Field(default=None, max_length=200)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: EmailStr
    full_name: str
    studio_name: Optional[str] = None
    role: str
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


# ---------- Events & Tokens ----------

class EventCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=250)
    bride_name: str = Field(min_length=1, max_length=150)
    groom_name: str = Field(min_length=1, max_length=150)
    event_date: Optional[date] = None
    venue: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = Field(default=None, max_length=2000)
    retention_days: int = Field(default=90, ge=1, le=730)
    similarity_threshold: float = Field(default=0.40, ge=0.20, le=0.90)


class EventUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=250)
    bride_name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    groom_name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    event_date: Optional[date] = None
    venue: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = Field(default=None, max_length=2000)
    is_active: Optional[bool] = None
    retention_days: Optional[int] = Field(default=None, ge=1, le=730)
    similarity_threshold: Optional[float] = Field(default=None, ge=0.20, le=0.90)


class AccessTokenResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    event_id: str
    token: str
    label: str
    is_active: bool
    expires_at: Optional[datetime] = None
    scan_count: int
    created_at: datetime
    guest_url: Optional[str] = None
    qr_image_url: Optional[str] = None


class AccessTokenCreateRequest(BaseModel):
    label: str = Field(default="Additional Guest QR", min_length=1, max_length=120)
    expires_in_days: Optional[int] = Field(default=None, ge=1, le=730)


class EventStats(BaseModel):
    total_photos: int = 0
    processed_photos: int = 0
    pending_photos: int = 0
    processing_photos: int = 0
    failed_photos: int = 0
    no_face_photos: int = 0
    total_faces: int = 0
    total_searches: int = 0


class EventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    owner_id: str
    title: str
    bride_name: str
    groom_name: str
    slug: str
    event_date: Optional[date] = None
    venue: Optional[str] = None
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    is_active: bool
    retention_days: int
    retention_expires_at: Optional[datetime] = None
    similarity_threshold: float
    created_at: datetime
    updated_at: datetime
    primary_token: Optional[str] = None
    guest_url: Optional[str] = None
    qr_image_url: Optional[str] = None
    stats: EventStats = Field(default_factory=EventStats)


# ---------- Photographs ----------

class DetectedFaceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    detection_score: float
    gender: Optional[str] = None
    age_estimate: Optional[int] = None


class PhotographResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    event_id: str
    original_filename: str
    storage_provider: str
    mime_type: str
    file_size_bytes: int
    width: Optional[int] = None
    height: Optional[int] = None
    processing_status: str
    face_count: int
    error_message: Optional[str] = None
    uploaded_at: datetime
    processed_at: Optional[datetime] = None
    image_url: str
    thumbnail_url: str
    download_url: str


class UploadBatchResponse(BaseModel):
    uploaded_count: int
    skipped_count: int
    errors: List[str] = Field(default_factory=list)
    photographs: List[PhotographResponse] = Field(default_factory=list)


class ProcessEventResponse(BaseModel):
    event_id: str
    queued_count: int
    message: str


# ---------- Guest Interface ----------

class GuestEventInfoResponse(BaseModel):
    event_id: str
    title: str
    bride_name: str
    groom_name: str
    event_date: Optional[date] = None
    venue: Optional[str] = None
    description: Optional[str] = None
    total_photos: int
    indexed_photos: int
    ai_engine: str
    privacy_notice: str


class MatchedPhotoItem(BaseModel):
    photo_id: str
    original_filename: str
    width: Optional[int] = None
    height: Optional[int] = None
    face_count: int
    similarity: float
    confidence_percent: float
    image_url: str
    thumbnail_url: str
    download_url: str


class GuestSearchResponse(BaseModel):
    session_token: str
    event_id: str
    bride_name: str
    groom_name: str
    event_title: str
    faces_detected_in_selfie: int
    total_matches: int
    search_duration_ms: int
    threshold_used: float
    vector_backend: str
    ai_engine: str
    selfie_deleted: bool
    message: str
    matches: List[MatchedPhotoItem] = Field(default_factory=list)


class BulkDownloadRequest(BaseModel):
    photo_ids: List[str] = Field(min_length=1, max_length=200)


# ---------- Admin Dashboard ----------

class RecentUploadItem(BaseModel):
    id: str
    event_id: str
    event_title: str
    original_filename: str
    processing_status: str
    face_count: int
    file_size_bytes: int
    uploaded_at: datetime
    thumbnail_url: str


class AdminOverviewResponse(BaseModel):
    total_events: int
    active_events: int
    total_photographs: int
    processed_photographs: int
    total_detected_faces: int
    total_guest_searches: int
    total_users: int
    database_backend: str
    storage_provider: str
    ai_engine: str
    recent_uploads: List[RecentUploadItem] = Field(default_factory=list)
    events: List[EventResponse] = Field(default_factory=list)
