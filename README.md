# AI Wedding Moments

A full-stack, QR-based wedding photography platform powered by **real InsightFace ArcFace facial recognition**, **OpenCV**, **NumPy**, **FastAPI**, **SQLAlchemy**, **PostgreSQL + pgvector**, and **React + Vite + Tailwind CSS**.

Guests scan a wedding-specific QR code, capture or upload a selfie, give explicit biometric consent, and instantly discover every wedding photograph containing their face—including multi-person group shots.

---

## Key Features

- **Editorial Landing Page** — Ivory & champagne gold SaaS aesthetic with hero, How It Works, QR Experience guide, and features overview.
- **Mobile-First Guest Interface** (`/event/:eventToken`) — Displays couple names & wedding info, WebRTC camera capture with permission handling, selfie upload & preview, mandatory consent checkbox, and immediate in-memory selfie deletion after matching.
- **Real AI Facial Recognition** — Uses **InsightFace** (`buffalo_s` by default, or `buffalo_l` for maximum accuracy) to detect multiple faces per photo and generate L2-normalized **512-D ArcFace embeddings**. Zero fake matches or hardcoded image data.
- **Event-Scoped Vector Search** — Native **PostgreSQL + pgvector** cosine distance (`<=>`) with an HNSW index in production, plus an automatic **NumPy cosine similarity** fallback for local SQLite development. Every search is strictly restricted to the scanned wedding event.
- **Photographer Studio Dashboard** (`/dashboard`) — Create wedding events, upload multiple photographs with live progress bar, trigger asynchronous AI indexing, monitor live face counts & statuses, manage/delete photos, generate & revoke QR access tokens, and configure retention windows.
- **Personal Photo Gallery** — Responsive grid, search match count, confidence badges, native `<dialog>` full-screen lightbox with keyboard navigation, single photo downloads, and multi-select bulk ZIP download.
- **Admin Dashboard** (`/admin`) — Platform-wide totals (events, photos, detected faces, guest searches), infrastructure telemetry (DB, storage, AI engine), recent uploads, and event management.
- **Pluggable Storage** — Switch seamlessly between `local`, `cloudinary`, and `s3` via `STORAGE_PROVIDER`.

---

## Project Structure

```
ai-wedding-moments/
├── docker-compose.yml            # PostgreSQL (pgvector:pg16) + backend + frontend
├── .env.example                  # Full-stack environment template
├── README.md
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, lifespan startup
│   │   ├── config.py             # Environment settings
│   │   ├── database.py           # SQLAlchemy + pgvector extension & HNSW index
│   │   ├── models.py             # Users, WeddingEvents, EventAccessTokens, Photographs,
│   │   │                         # DetectedFaces, FaceEmbeddings, GuestSearchSessions
│   │   ├── schemas.py            # Pydantic v2 schemas
│   │   ├── seed.py               # Initial admin account bootstrap
│   │   ├── core/
│   │   │   ├── security.py       # bcrypt, JWT, secure QR/session tokens
│   │   │   └── validators.py     # Format/size validation, EXIF transpose, thumbnails
│   │   ├── services/
│   │   │   ├── ai_service.py         # Real InsightFace + OpenCV + NumPy service
│   │   │   ├── vector_service.py     # Event-scoped pgvector / NumPy cosine search
│   │   │   ├── storage_service.py    # Local / Cloudinary / AWS S3 + ZIP builder
│   │   │   ├── qr_service.py         # Branded high-DPI PNG QR code generator
│   │   │   └── processing_service.py # Async ThreadPoolExecutor indexing pipeline
│   │   └── routers/
│   │       ├── auth.py
│   │       ├── events.py
│   │       ├── photos.py
│   │       ├── guest.py
│   │       └── admin.py
│   └── tests/
│       └── test_e2e.py           # Real end-to-end API & AI recognition test suite
└── frontend/
    ├── Dockerfile
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── api/client.js
        ├── context/AuthContext.jsx
        ├── components/           # Navbar, Footer, LightboxDialog, QrModal, CameraCapture, ...
        └── pages/                # Landing, GuestEvent, PersonalGallery, Login,
                                  # PhotographerDashboard, EventManage, AdminDashboard
```

---

## Quick Start (Local Development)

### 1. Backend (FastAPI + InsightFace)

```bash
cd backend
cp .env.example .env
# Edit .env to set a strong SECRET_KEY and ADMIN_PASSWORD (and DATABASE_URL for PostgreSQL)
python -m pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

On first AI request, InsightFace automatically downloads the `buffalo_s` ONNX model bundle into `backend/models_cache/`.

API Docs: `http://localhost:8000/docs`

### 2. Frontend (React + Vite + Tailwind CSS)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

App UI: `http://localhost:5173`

### 3. Production Database (PostgreSQL + pgvector) via Docker Compose

```bash
docker compose up --build
```

Or point `backend/.env` at an existing PostgreSQL instance with pgvector enabled:

```env
DATABASE_URL=postgresql+psycopg2://wedding_user:password@localhost:5432/ai_wedding_moments
```

The backend automatically executes `CREATE EXTENSION IF NOT EXISTS vector`, creates the `face_embeddings` table using `Vector(512)`, and adds an HNSW cosine index (`vector_cosine_ops`).

---

## Cloud Storage Configuration

Set `STORAGE_PROVIDER` in `backend/.env`:

- **Local Disk (default):** `STORAGE_PROVIDER=local`
- **Cloudinary:** `STORAGE_PROVIDER=cloudinary` with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **AWS S3:** `STORAGE_PROVIDER=s3` with `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET`

---

## Running End-to-End Tests

With the backend running on `http://localhost:8000`:

```bash
cd backend
python tests/test_e2e.py
```

The test suite verifies admin login, wedding event creation, QR PNG generation, multi-photo uploads, real InsightFace face detection & 512-D embedding extraction, event-isolated vector search, selfie matching, consent enforcement, unauthorized access blocking, single & bulk ZIP downloads, and clean teardown.

---

## Privacy & Security Controls

- **Consent Required:** `/api/guest/{token}/search` rejects requests without `consent=true`.
- **Zero Selfie Retention:** Guest selfies stay strictly in memory and are immediately discarded after embedding extraction.
- **Event Isolation:** QR tokens and vector queries are strictly scoped to one `event_id`. Revoking a token immediately invalidates that QR link.
- **Data Retention:** Each wedding event stores a retention window (`retention_days`), and deleting an event permanently removes all stored images, thumbnails, detected faces, and embedding vectors.
