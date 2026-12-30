"""FastAPI application entry point for AI Wedding Moments."""

import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.routers import admin, auth, events, guest, photos
from app.seed import bootstrap_admin
from app.services.ai_service import ai_service
from app.services.processing_service import shutdown_processing_pool
from app.services.storage_service import storage_service
from app.services.vector_service import vector_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Starting %s v%s...", settings.APP_NAME, settings.APP_VERSION)
    init_db()
    bootstrap_admin()
    # Pre-load InsightFace in background so startup stays instant while avoiding first-upload lag
    threading.Thread(target=ai_service.warmup, daemon=True, name="insightface-warmup").start()
    logger.info(
        "Backend ready | DB=%s | Storage=%s | AI=%s",
        vector_service.backend_name,
        storage_service.provider,
        ai_service.engine_name,
    )
    yield
    shutdown_processing_pool()
    logger.info("Shutdown complete.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "QR-based wedding photography platform powered by InsightFace ArcFace embeddings, "
        "OpenCV, NumPy cosine similarity, and PostgreSQL pgvector."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(events.router)
app.include_router(photos.router)
app.include_router(guest.router)
app.include_router(admin.router)


@app.get("/", tags=["Health"])
def root():
    return {
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "online",
        "docs": "/docs",
    }


@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "database_backend": "postgresql+pgvector" if settings.is_postgres else "sqlite",
        "vector_search": vector_service.backend_name,
        "storage_provider": storage_service.provider,
        "ai_engine": ai_service.engine_name,
        "ai_model_loaded": ai_service.is_loaded,
    }
