"""Real AI Facial Recognition Service using InsightFace, OpenCV, and NumPy.

Detects multiple faces per wedding photograph, extracts L2-normalized 512-D ArcFace
embeddings via InsightFace (buffalo_s / buffalo_l), and computes cosine similarity.
Never returns fake or hardcoded matches.
"""

import logging
import threading
from dataclasses import dataclass
from typing import List, Optional

import cv2
import numpy as np

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


@dataclass
class DetectedFaceResult:
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    detection_score: float
    embedding: List[float]
    gender: Optional[str] = None
    age_estimate: Optional[int] = None


class InsightFaceService:
    """Thread-safe lazy singleton wrapper around InsightFace FaceAnalysis."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._app = None
        self._engine_label = f"InsightFace ({settings.INSIGHTFACE_MODEL_NAME})"
        self._load_error: Optional[str] = None

    @property
    def engine_name(self) -> str:
        return self._engine_label

    @property
    def is_loaded(self) -> bool:
        return self._app is not None

    @property
    def load_error(self) -> Optional[str]:
        return self._load_error

    def _ensure_loaded(self):
        if self._app is not None:
            return self._app

        with self._lock:
            if self._app is not None:
                return self._app

            try:
                from insightface.app import FaceAnalysis

                model_dir = str(settings.model_cache_root)
                model_name = settings.INSIGHTFACE_MODEL_NAME
                logger.info(
                    "Loading InsightFace model '%s' from '%s'...",
                    model_name,
                    model_dir,
                )

                app = FaceAnalysis(
                    name=model_name,
                    root=model_dir,
                    allowed_modules=["detection", "recognition"],
                    providers=["CPUExecutionProvider"],
                )
                app.prepare(ctx_id=0, det_size=(640, 640))
                self._app = app
                self._load_error = None
                self._engine_label = f"InsightFace {model_name} (ArcFace 512-D)"
                logger.info("InsightFace model '%s' ready (detection + recognition).", model_name)
                return self._app
            except Exception as exc:
                self._load_error = str(exc)
                logger.exception("Failed to initialize InsightFace: %s", exc)
                raise RuntimeError(
                    f"AI facial recognition engine failed to initialize: {exc}"
                ) from exc

    def warmup(self) -> None:
        """Pre-load the InsightFace model so the first upload/search has zero cold-start delay."""
        try:
            self._ensure_loaded()
        except Exception as exc:
            logger.warning("InsightFace warmup skipped: %s", exc)

    @staticmethod
    def decode_image(image_bytes: bytes) -> np.ndarray:
        """Decode raw image bytes into an OpenCV BGR numpy array."""
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if image is None or image.size == 0:
            raise ValueError("Unable to decode image bytes with OpenCV.")
        return image

    @staticmethod
    def l2_normalize(vector: np.ndarray) -> np.ndarray:
        arr = np.asarray(vector, dtype=np.float32).reshape(-1)
        norm = float(np.linalg.norm(arr))
        if norm <= 1e-12:
            return arr
        return arr / norm

    def detect_and_embed(
        self,
        image_bytes: bytes,
        min_score: Optional[float] = None,
    ) -> List[DetectedFaceResult]:
        """Detect all faces in an image and generate L2-normalized 512-D embeddings."""
        app = self._ensure_loaded()
        img = self.decode_image(image_bytes)
        score_threshold = (
            settings.FACE_DETECTION_SCORE_THRESHOLD if min_score is None else min_score
        )

        # Thread-safe inference because ONNX Runtime / InsightFace calls may run concurrently
        with self._lock:
            faces = app.get(img)

        results: List[DetectedFaceResult] = []
        for face in faces:
            det_score = float(getattr(face, "det_score", 0.0))
            if det_score < score_threshold:
                continue

            raw_embedding = getattr(face, "normed_embedding", None)
            if raw_embedding is None:
                raw_embedding = getattr(face, "embedding", None)
            if raw_embedding is None:
                continue

            normed = self.l2_normalize(raw_embedding)
            if normed.shape[0] != 512:
                logger.warning(
                    "Unexpected embedding dimension %d (expected 512); skipping face.",
                    normed.shape[0],
                )
                continue

            bbox = face.bbox.astype(float).tolist()
            gender_val = getattr(face, "gender", None)
            gender_str = None
            if gender_val is not None:
                gender_str = "male" if int(gender_val) == 1 else "female"

            age_val = getattr(face, "age", None)
            age_int = int(age_val) if age_val is not None else None

            results.append(
                DetectedFaceResult(
                    bbox_x1=max(0.0, bbox[0]),
                    bbox_y1=max(0.0, bbox[1]),
                    bbox_x2=max(0.0, bbox[2]),
                    bbox_y2=max(0.0, bbox[3]),
                    detection_score=det_score,
                    embedding=normed.tolist(),
                    gender=gender_str,
                    age_estimate=age_int,
                )
            )

        # Sort largest faces first (most prominent in selfie or group photo)
        results.sort(
            key=lambda f: (f.bbox_x2 - f.bbox_x1) * (f.bbox_y2 - f.bbox_y1),
            reverse=True,
        )
        return results

    def extract_selfie_embedding(self, selfie_bytes: bytes) -> tuple[List[float], int]:
        """Extract the primary (largest, clearest) face embedding from a guest selfie.

        Returns: (embedding_512, total_faces_detected)
        """
        faces = self.detect_and_embed(selfie_bytes, min_score=0.45)
        if not faces:
            return [], 0
        # Primary face is the largest bounding box
        return faces[0].embedding, len(faces)

    @staticmethod
    def cosine_similarity(vec_a: np.ndarray | List[float], vec_b: np.ndarray | List[float]) -> float:
        a = np.asarray(vec_a, dtype=np.float32)
        b = np.asarray(vec_b, dtype=np.float32)
        denom = float(np.linalg.norm(a) * np.linalg.norm(b))
        if denom <= 1e-12:
            return 0.0
        return float(np.dot(a, b) / denom)


ai_service = InsightFaceService()
