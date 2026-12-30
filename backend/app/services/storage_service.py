"""Unified Storage Service supporting Local Disk, Cloudinary, and AWS S3."""

import io
import logging
import zipfile
from pathlib import Path
from typing import Iterable, Tuple

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class StorageService:
    """Stores, retrieves, and deletes wedding photographs & thumbnails."""

    def __init__(self) -> None:
        self.provider = settings.STORAGE_PROVIDER.lower().strip()
        if self.provider not in ("local", "cloudinary", "s3"):
            logger.warning("Unknown STORAGE_PROVIDER '%s', falling back to 'local'.", self.provider)
            self.provider = "local"

        self._s3_client = None
        self._cloudinary_ready = False

    def _init_cloudinary(self) -> None:
        if self._cloudinary_ready:
            return
        if not (
            settings.CLOUDINARY_CLOUD_NAME
            and settings.CLOUDINARY_API_KEY
            and settings.CLOUDINARY_API_SECRET
        ):
            raise RuntimeError(
                "Cloudinary credentials are missing. Set CLOUDINARY_CLOUD_NAME, "
                "CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
            )
        import cloudinary

        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )
        self._cloudinary_ready = True

    def _get_s3_client(self):
        if self._s3_client is not None:
            return self._s3_client
        if not settings.AWS_S3_BUCKET:
            raise RuntimeError("AWS_S3_BUCKET is not configured.")
        import boto3

        kwargs = {"region_name": settings.AWS_REGION}
        if settings.AWS_ACCESS_KEY_ID and settings.AWS_SECRET_ACCESS_KEY:
            kwargs["aws_access_key_id"] = settings.AWS_ACCESS_KEY_ID
            kwargs["aws_secret_access_key"] = settings.AWS_SECRET_ACCESS_KEY
        self._s3_client = boto3.client("s3", **kwargs)
        return self._s3_client

    def _local_path(self, key: str) -> Path:
        root = settings.storage_root.resolve()
        candidate = (root / key).resolve()
        if not str(candidate).startswith(str(root)):
            raise ValueError("Invalid storage key path traversal attempt.")
        return candidate

    def save_bytes(self, key: str, data: bytes, mime_type: str = "image/jpeg") -> Tuple[str, str]:
        """Save image bytes and return (storage_key, provider_used)."""
        if self.provider == "cloudinary":
            self._init_cloudinary()
            import cloudinary.uploader

            public_id = f"{settings.CLOUDINARY_FOLDER}/{key.rsplit('.', 1)[0]}"
            result = cloudinary.uploader.upload(
                io.BytesIO(data),
                public_id=public_id,
                resource_type="image",
                overwrite=True,
            )
            return result["secure_url"], "cloudinary"

        if self.provider == "s3":
            client = self._get_s3_client()
            client.put_object(
                Bucket=settings.AWS_S3_BUCKET,
                Key=key,
                Body=data,
                ContentType=mime_type,
            )
            return key, "s3"

        # Local disk storage
        target = self._local_path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return key, "local"

    def read_bytes(self, storage_key: str, provider: str | None = None) -> bytes:
        prov = (provider or self.provider).lower()
        if prov == "cloudinary":
            with httpx.Client(timeout=30.0) as client:
                resp = client.get(storage_key)
                resp.raise_for_status()
                return resp.content

        if prov == "s3":
            client = self._get_s3_client()
            obj = client.get_object(Bucket=settings.AWS_S3_BUCKET, Key=storage_key)
            return obj["Body"].read()

        target = self._local_path(storage_key)
        if not target.exists():
            raise FileNotFoundError(f"Stored file not found: {storage_key}")
        return target.read_bytes()

    def get_local_file_path(self, storage_key: str, provider: str | None = None) -> Path | None:
        """Return resolved local filesystem Path when stored on local disk, else None."""
        prov = (provider or self.provider).lower()
        if prov != "local":
            return None
        target = self._local_path(storage_key)
        if not target.exists():
            raise FileNotFoundError(f"Stored file not found: {storage_key}")
        return target

    def delete(self, storage_key: str | None, provider: str | None = None) -> None:
        if not storage_key:
            return
        prov = (provider or self.provider).lower()
        try:
            if prov == "cloudinary":
                self._init_cloudinary()
                import cloudinary.uploader

                # Extract public_id if a secure_url was stored
                marker = f"/{settings.CLOUDINARY_FOLDER}/"
                if marker in storage_key:
                    tail = storage_key.split(marker, 1)[1].rsplit(".", 1)[0]
                    public_id = f"{settings.CLOUDINARY_FOLDER}/{tail}"
                else:
                    public_id = storage_key
                cloudinary.uploader.destroy(public_id, resource_type="image")
            elif prov == "s3":
                client = self._get_s3_client()
                client.delete_object(Bucket=settings.AWS_S3_BUCKET, Key=storage_key)
            else:
                target = self._local_path(storage_key)
                if target.exists():
                    target.unlink()
        except Exception as exc:
            logger.warning("Failed to delete storage key '%s' (%s): %s", storage_key, prov, exc)

    def build_zip_bytes(self, items: Iterable[Tuple[str, str, str]]) -> bytes:
        """Bundle multiple photographs into an in-memory ZIP archive.

        items: iterable of (archive_filename, storage_key, provider)
        """
        buffer = io.BytesIO()
        used_names: dict[str, int] = {}
        with zipfile.ZipFile(buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for orig_name, key, provider in items:
                try:
                    data = self.read_bytes(key, provider)
                except Exception as exc:
                    logger.warning("Skipping missing photo '%s' in ZIP: %s", orig_name, exc)
                    continue
                safe_name = orig_name
                if safe_name in used_names:
                    used_names[safe_name] += 1
                    stem, dot, ext = safe_name.rpartition(".")
                    safe_name = f"{stem}_{used_names[safe_name]}.{ext}" if dot else f"{safe_name}_{used_names[safe_name]}"
                else:
                    used_names[safe_name] = 0
                zf.writestr(safe_name, data)
        buffer.seek(0)
        return buffer.getvalue()


storage_service = StorageService()
