"""Event-scoped facial embedding similarity search using PostgreSQL pgvector or NumPy.

Guarantees every search is strictly restricted to the specified wedding event_id.
Deduplicates multiple matched faces within the same photograph by keeping the highest score.
"""

import threading
from dataclasses import dataclass
from typing import List, Optional, Tuple

import numpy as np
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import FaceEmbedding, Photograph

settings = get_settings()


@dataclass
class PhotoMatchResult:
    photograph: Photograph
    similarity: float


class VectorSearchService:
    """Performs cosine similarity search over 512-D InsightFace embeddings."""

    def __init__(self) -> None:
        self._cache_lock = threading.Lock()
        # event_id -> (list of photo_ids aligned with rows, normalized float32 matrix shape [N, 512])
        self._event_cache: dict[str, Tuple[List[str], np.ndarray]] = {}

    def invalidate_event(self, event_id: Optional[str] = None) -> None:
        """Invalidate cached embeddings for one event (or all events if None)."""
        with self._cache_lock:
            if event_id is None:
                self._event_cache.clear()
            else:
                self._event_cache.pop(event_id, None)

    @property
    def backend_name(self) -> str:
        return "pgvector (PostgreSQL cosine distance)" if settings.is_postgres else "NumPy cosine similarity (SQLite dev, cached)"

    def search_event_faces(
        self,
        db: Session,
        event_id: str,
        query_embedding: List[float],
        threshold: float,
        limit: int = 100,
    ) -> List[PhotoMatchResult]:
        if not query_embedding:
            return []

        if settings.is_postgres:
            return self._search_pgvector(db, event_id, query_embedding, threshold, limit)
        return self._search_numpy(db, event_id, query_embedding, threshold, limit)

    def _search_pgvector(
        self,
        db: Session,
        event_id: str,
        query_embedding: List[float],
        threshold: float,
        limit: int,
    ) -> List[PhotoMatchResult]:
        # pgvector cosine_distance = 1 - cosine_similarity
        max_distance = 1.0 - float(threshold)
        distance_expr = FaceEmbedding.embedding.cosine_distance(query_embedding)

        rows = (
            db.query(Photograph, (1.0 - distance_expr).label("similarity"))
            .join(FaceEmbedding, FaceEmbedding.photograph_id == Photograph.id)
            .filter(
                FaceEmbedding.event_id == event_id,
                Photograph.event_id == event_id,
                Photograph.processing_status == "completed",
                distance_expr <= max_distance,
            )
            .order_by(distance_expr.asc())
            .all()
        )

        best_by_photo: dict[str, PhotoMatchResult] = {}
        for photo, sim in rows:
            score = float(sim)
            existing = best_by_photo.get(photo.id)
            if existing is None or score > existing.similarity:
                best_by_photo[photo.id] = PhotoMatchResult(photograph=photo, similarity=score)

        results = sorted(best_by_photo.values(), key=lambda r: r.similarity, reverse=True)
        return results[:limit]

    def _get_or_build_event_matrix(
        self,
        db: Session,
        event_id: str,
    ) -> Tuple[List[str], np.ndarray]:
        with self._cache_lock:
            cached = self._event_cache.get(event_id)
            if cached is not None:
                return cached

        # Strict event_id isolation; load only embedding vector + photo_id
        rows = (
            db.query(FaceEmbedding.photograph_id, FaceEmbedding.embedding)
            .join(Photograph, FaceEmbedding.photograph_id == Photograph.id)
            .filter(
                FaceEmbedding.event_id == event_id,
                Photograph.event_id == event_id,
                Photograph.processing_status == "completed",
            )
            .all()
        )
        if not rows:
            empty = ([], np.empty((0, 512), dtype=np.float32))
            with self._cache_lock:
                self._event_cache[event_id] = empty
            return empty

        photo_ids = [r[0] for r in rows]
        matrix = np.vstack([np.asarray(r[1], dtype=np.float32) for r in rows])
        norms = np.linalg.norm(matrix, axis=1, keepdims=True)
        norms[norms <= 1e-12] = 1.0
        matrix = matrix / norms

        entry = (photo_ids, matrix)
        with self._cache_lock:
            self._event_cache[event_id] = entry
        return entry

    def _search_numpy(
        self,
        db: Session,
        event_id: str,
        query_embedding: List[float],
        threshold: float,
        limit: int,
    ) -> List[PhotoMatchResult]:
        photo_ids, matrix = self._get_or_build_event_matrix(db, event_id)
        if not photo_ids or matrix.shape[0] == 0:
            return []

        q = np.asarray(query_embedding, dtype=np.float32)
        q_norm = float(np.linalg.norm(q))
        if q_norm <= 1e-12:
            return []
        q = q / q_norm

        similarities = matrix @ q
        matched_indices = np.nonzero(similarities >= threshold)[0]
        if matched_indices.size == 0:
            return []

        best_score_by_photo_id: dict[str, float] = {}
        for idx in matched_indices:
            pid = photo_ids[int(idx)]
            score = float(similarities[int(idx)])
            prev = best_score_by_photo_id.get(pid)
            if prev is None or score > prev:
                best_score_by_photo_id[pid] = score

        # Fetch ONLY matched Photograph records (not the whole event gallery!)
        matched_photos = (
            db.query(Photograph)
            .filter(
                Photograph.event_id == event_id,
                Photograph.id.in_(list(best_score_by_photo_id.keys())),
            )
            .all()
        )

        results = [
            PhotoMatchResult(photograph=p, similarity=best_score_by_photo_id[p.id])
            for p in matched_photos
        ]
        results.sort(key=lambda r: r.similarity, reverse=True)
        return results[:limit]


vector_service = VectorSearchService()
