"""Image validation, EXIF orientation normalization, and thumbnail helpers."""

import io
from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
    HEIF_ENABLED = True
except ImportError:
    HEIF_ENABLED = False

from app.config import get_settings

settings = get_settings()

# Allow very high-resolution wedding photos (up to ~250 MP) while keeping DoS protection
Image.MAX_IMAGE_PIXELS = 250_000_000

UPLOAD_CHUNK_SIZE = 4 * 1024 * 1024  # 4 MB chunks

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/heif",
    "image/heic-sequence",
    "image/heif-sequence",
}
PIL_FORMAT_TO_MIME = {
    "JPEG": ("image/jpeg", ".jpg"),
    "MPO": ("image/jpeg", ".jpg"),
    "PNG": ("image/png", ".png"),
    "WEBP": ("image/webp", ".webp"),
    "HEIF": ("image/jpeg", ".jpg"),
    "HEIC": ("image/jpeg", ".jpg"),
}


def format_limit_label(size_mb: int) -> str:
    if size_mb >= 1024 and size_mb % 1024 == 0:
        return f"{size_mb // 1024} GB"
    return f"{size_mb} MB"


async def read_upload_with_limit(
    upload: UploadFile,
    max_bytes: int | None = None,
    filename: str | None = None,
) -> bytes:
    """Read an UploadFile in chunks and abort early with HTTP 413 if it exceeds max_bytes."""
    limit = settings.max_upload_bytes if max_bytes is None else max_bytes
    label = filename or upload.filename or "file"
    total = 0
    chunks: list[bytes] = []
    while True:
        chunk = await upload.read(UPLOAD_CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            limit_mb = max(1, limit // (1024 * 1024))
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File '{label}' exceeds maximum allowed size of {format_limit_label(limit_mb)}.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "photo.jpg").name
    safe = "".join(ch for ch in base if ch.isalnum() or ch in ("-", "_", ".", " ")).strip()
    return safe[:180] or "photo.jpg"


def validate_and_normalize_image(
    data: bytes,
    filename: str,
    content_type: str | None = None,
    max_dimension: int = 2400,
) -> Tuple[bytes, str, str, int, int]:
    """Validate uploaded image bytes, fix EXIF orientation, and return normalized bytes.

    Returns: (normalized_bytes, mime_type, extension, width, height)
    """
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Empty image file: {filename}",
        )

    if len(data) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File '{filename}' exceeds maximum allowed size of {format_limit_label(settings.MAX_UPLOAD_SIZE_MB)}.",
        )

    ext = Path(filename or "").suffix.lower()
    if ext and ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported file extension '{ext}'. Allowed: JPG, JPEG, PNG, WEBP, HEIC, HEIF.",
        )

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES and not content_type.startswith("application/octet-stream"):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported content type '{content_type}'. Allowed: JPEG, JPG, PNG, WEBP, HEIC, HEIF.",
        )

    try:
        with Image.open(io.BytesIO(data)) as img:
            img_format = (img.format or "").upper()
            if img_format not in PIL_FORMAT_TO_MIME:
                raise HTTPException(
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    detail=f"Invalid image format '{img_format or 'unknown'}'. Only JPG, JPEG, PNG, WEBP, HEIC, and HEIF are supported.",
                )
            # Fast JPEG sub-sampled decode when downscaling oversized camera photos
            if img_format in ("JPEG", "MPO") and max(img.size) > max_dimension * 1.5:
                img.draft("RGB", (max_dimension, max_dimension))

            img.load()
            # Apply phone EXIF rotation so faces are upright for AI detection
            img = ImageOps.exif_transpose(img)
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGB")
            elif img.mode == "RGBA" and img_format in ("JPEG", "MPO", "HEIC", "HEIF"):
                background = Image.new("RGB", img.size, (255, 255, 255))
                background.paste(img, mask=img.split()[3])
                img = background
            elif img.mode == "RGBA":
                img = img.convert("RGB")

            if max(img.size) > max_dimension:
                img.thumbnail((max_dimension, max_dimension), Image.Resampling.BILINEAR)

            width, height = img.size
            if width < 64 or height < 64:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Image '{filename}' is too small ({width}x{height}). Minimum 64x64 pixels required.",
                )

            out_buffer = io.BytesIO()
            if img_format == "PNG":
                img.save(out_buffer, format="PNG", compress_level=3)
                mime_type, out_ext = "image/png", ".png"
            elif img_format == "WEBP":
                img.save(out_buffer, format="WEBP", quality=88, method=2)
                mime_type, out_ext = "image/webp", ".webp"
            else:
                img.save(out_buffer, format="JPEG", quality=88)
                mime_type, out_ext = "image/jpeg", ".jpg"

            return out_buffer.getvalue(), mime_type, out_ext, width, height

    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Corrupted or unreadable image file '{filename}': {exc}",
        )


def create_thumbnail_bytes(image_bytes: bytes, max_size: int = 560) -> bytes:
    """Create a fast, crisp JPEG thumbnail for gallery grid loading."""
    with Image.open(io.BytesIO(image_bytes)) as img:
        if (img.format or "").upper() in ("JPEG", "MPO"):
            img.draft("RGB", (max_size, max_size))
        img = ImageOps.exif_transpose(img)
        if img.mode != "RGB":
            img = img.convert("RGB")
        img.thumbnail((max_size, max_size), Image.Resampling.BILINEAR)
        out = io.BytesIO()
        img.save(out, format="JPEG", quality=80)
        return out.getvalue()
