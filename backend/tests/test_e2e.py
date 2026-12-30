"""End-to-end verification suite for AI Wedding Moments.

Tests real FastAPI endpoints, JWT auth, event creation, QR generation, multi-photo upload,
real InsightFace face detection & 512-D embedding generation, event-scoped cosine matching,
consent gating, unauthorized access blocking, single/ZIP downloads, admin analytics,
and permanent deletion cleanup.

Usage:
    python tests/test_e2e.py
"""

import io
import os
import sys
import time
import zipfile
from pathlib import Path

import cv2
import httpx
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

API_URL = os.getenv("TEST_API_URL", "http://127.0.0.1:8001").rstrip("/")
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@aiweddingmoments.com")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "ChangeMe123!")

FRONTEND_IMAGES = BASE_DIR.parent / "frontend" / "public" / "images"


def crop_first_face_as_selfie(image_path: Path) -> bytes:
    """Use InsightFace to detect a real person in a photo and crop a slightly padded selfie."""
    import numpy as np
    from insightface.app import FaceAnalysis

    model_dir = str(BASE_DIR / "models_cache")
    model_name = os.getenv("INSIGHTFACE_MODEL_NAME", "buffalo_s")
    app = FaceAnalysis(name=model_name, root=model_dir, providers=["CPUExecutionProvider"])
    app.prepare(ctx_id=0, det_size=(640, 640))

    img = cv2.imread(str(image_path))
    assert img is not None, f"Failed to read {image_path}"
    faces = app.get(img)
    assert len(faces) >= 1, f"Expected at least 1 face in {image_path}"

    # Pick largest face
    faces.sort(
        key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]),
        reverse=True,
    )
    x1, y1, x2, y2 = faces[0].bbox.astype(int)
    h, w = img.shape[:2]
    pad_w = int((x2 - x1) * 0.45)
    pad_h = int((y2 - y1) * 0.55)
    cx1, cy1 = max(0, x1 - pad_w), max(0, y1 - pad_h)
    cx2, cy2 = min(w, x2 + pad_w), min(h, y2 + pad_h)
    crop = img[cy1:cy2, cx1:cx2]
    ok, buf = cv2.imencode(".jpg", crop, [cv2.IMWRITE_JPEG_QUALITY, 95])
    assert ok, "Failed to encode selfie crop"
    return buf.tobytes()


def assert_step(label: str):
    print(f"[PASS] {label}")


def main():
    hero_path = FRONTEND_IMAGES / "hero-wedding.jpg"
    reception_path = FRONTEND_IMAGES / "reception-preview.jpg"
    if not hero_path.exists() or not reception_path.exists():
        print("ERROR: Sample images not found in frontend/public/images/", file=sys.stderr)
        sys.exit(1)

    client = httpx.Client(base_url=API_URL, timeout=120.0)
    created_event_id = None
    other_event_id = None

    try:
        # 1. Health check
        r = client.get("/api/health")
        assert r.status_code == 200, r.text
        health = r.json()
        print("Health:", health)
        assert_step("Health endpoint online")

        # 2. Unauthorized access blocked on admin overview & events
        assert client.get("/api/admin/overview").status_code == 401
        assert client.get("/api/events").status_code == 401
        assert_step("Unauthenticated access blocked (401)")

        # 3. Admin login
        r = client.post(
            "/api/auth/login",
            json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
        )
        assert r.status_code == 200, r.text
        token = r.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        assert_step("Admin login successful (JWT issued)")

        # 4. Create two wedding events to verify strict event isolation
        r1 = client.post(
            "/api/events",
            headers=headers,
            json={
                "title": "E2E Test Villa Wedding",
                "bride_name": "Elena",
                "groom_name": "Marcus",
                "event_date": "2026-10-18",
                "venue": "Villa Serena",
                "description": "Automated end-to-end AI verification event.",
                "similarity_threshold": 0.40,
            },
        )
        assert r1.status_code == 201, r1.text
        ev1 = r1.json()
        created_event_id = ev1["id"]
        ev1_token = ev1["primary_token"]

        r2 = client.post(
            "/api/events",
            headers=headers,
            json={
                "title": "E2E Isolation Event",
                "bride_name": "Clara",
                "groom_name": "Devon",
                "similarity_threshold": 0.40,
            },
        )
        assert r2.status_code == 201, r2.text
        ev2 = r2.json()
        other_event_id = ev2["id"]
        ev2_token = ev2["primary_token"]
        assert_step("Created two isolated wedding events with QR tokens")

        # 5. Verify QR code PNG generation
        r_qr = client.get(f"/api/guest/{ev1_token}/qr.png")
        assert r_qr.status_code == 200 and r_qr.headers["content-type"] == "image/png"
        assert r_qr.content[:8] == b"\x89PNG\r\n\x1a\n"
        assert_step(f"QR code PNG generated ({len(r_qr.content)} bytes)")

        # 6. Upload multiple photographs to Event 1
        with open(hero_path, "rb") as f1, open(reception_path, "rb") as f2:
            r_up = client.post(
                f"/api/events/{created_event_id}/photos/upload",
                headers=headers,
                files=[
                    ("files", ("hero-couple.jpg", f1.read(), "image/jpeg")),
                    ("files", ("reception-group.jpg", f2.read(), "image/jpeg")),
                ],
                data={"auto_process": "true"},
            )
        assert r_up.status_code == 201, r_up.text
        up_data = r_up.json()
        assert up_data["uploaded_count"] == 2, up_data
        photo_ids = [p["id"] for p in up_data["photographs"]]
        assert_step("Multi-photo upload succeeded (2 photos queued)")

        # 7. Wait for async AI face detection & embedding generation
        deadline = time.time() + 90
        photos_state = []
        while time.time() < deadline:
            rp = client.get(f"/api/events/{created_event_id}/photos", headers=headers)
            assert rp.status_code == 200
            photos_state = rp.json()
            statuses = [p["processing_status"] for p in photos_state]
            if all(s in ("completed", "no_faces", "failed") for s in statuses):
                break
            time.sleep(1.5)

        total_faces = sum(p["face_count"] for p in photos_state)
        for p in photos_state:
            print(f"   - {p['original_filename']}: status={p['processing_status']} faces={p['face_count']}")
        assert all(p["processing_status"] == "completed" for p in photos_state), photos_state
        assert total_faces >= 3, f"Expected multiple faces across couple + reception group photo, got {total_faces}"
        assert_step(f"Real InsightFace detection & 512-D embedding indexing complete ({total_faces} faces)")

        # 8. Verify unauthorized photo access is blocked
        assert client.get(f"/api/photos/{photo_ids[0]}/file").status_code == 403
        assert client.get(f"/api/photos/{photo_ids[0]}/file?token={ev2_token}").status_code == 403
        assert client.get(f"/api/photos/{photo_ids[0]}/file?token=invalid-token").status_code == 403
        assert_step("Cross-event & unauthenticated photo access blocked (403)")

        # 9. Verify guest event info endpoint
        rg = client.get(f"/api/guest/{ev1_token}")
        assert rg.status_code == 200
        assert rg.json()["bride_name"] == "Elena"
        assert rg.json()["indexed_photos"] == 2
        assert_step("Guest QR event metadata returned correctly")

        # 10. Prepare real cropped selfie from hero photo and test consent gate
        selfie_bytes = crop_first_face_as_selfie(hero_path)

        r_no_consent = client.post(
            f"/api/guest/{ev1_token}/search",
            files={"selfie": ("selfie.jpg", selfie_bytes, "image/jpeg")},
            data={"consent": "false"},
        )
        assert r_no_consent.status_code == 400, r_no_consent.text
        assert_step("Consent enforcement blocked search without consent (400)")

        # 11. Real AI selfie search on Event 1 (MUST match hero-couple.jpg!)
        r_match = client.post(
            f"/api/guest/{ev1_token}/search",
            files={"selfie": ("selfie.jpg", selfie_bytes, "image/jpeg")},
            data={"consent": "true"},
        )
        assert r_match.status_code == 200, r_match.text
        match_data = r_match.json()
        print(
            f"   Match result: {match_data['total_matches']} photo(s) in "
            f"{match_data['search_duration_ms']}ms | engine={match_data['ai_engine']}"
        )
        assert match_data["total_matches"] >= 1, match_data
        matched_filenames = [m["original_filename"] for m in match_data["matches"]]
        assert "hero-couple.jpg" in matched_filenames, matched_filenames
        assert match_data["selfie_deleted"] is True
        assert_step(f"Real AI selfie search matched: {matched_filenames} (selfie_deleted=True)")

        # 12. Verify strict event isolation on Event 2 (same selfie MUST return 0 matches!)
        r_ev2_search = client.post(
            f"/api/guest/{ev2_token}/search",
            files={"selfie": ("selfie.jpg", selfie_bytes, "image/jpeg")},
            data={"consent": "true"},
        )
        assert r_ev2_search.status_code == 200, r_ev2_search.text
        assert r_ev2_search.json()["total_matches"] == 0
        assert_step("Event isolation verified (0 matches in unrelated event)")

        # 13. Test single photo download & bulk ZIP download
        first_match = match_data["matches"][0]
        r_dl = client.get(first_match["download_url"])
        assert r_dl.status_code == 200 and len(r_dl.content) > 1000
        assert_step(f"Single photo download verified ({len(r_dl.content)} bytes)")

        r_zip = client.post(
            f"/api/guest/{ev1_token}/download-zip",
            json={"photo_ids": [m["photo_id"] for m in match_data["matches"]]},
        )
        assert r_zip.status_code == 200 and r_zip.headers["content-type"] == "application/zip"
        with zipfile.ZipFile(io.BytesIO(r_zip.content)) as zf:
            names = zf.namelist()
            assert len(names) == len(match_data["matches"])
        assert_step(f"Bulk ZIP download verified ({names})")

        # 14. Test Admin Overview analytics
        r_admin = client.get("/api/admin/overview", headers=headers)
        assert r_admin.status_code == 200, r_admin.text
        ov = r_admin.json()
        assert ov["total_events"] >= 2
        assert ov["total_photographs"] >= 2
        assert ov["total_detected_faces"] >= total_faces
        assert ov["total_guest_searches"] >= 2
        assert_step("Admin dashboard overview analytics verified")

        # 15. Verify invalid upload format rejected
        r_bad = client.post(
            f"/api/events/{created_event_id}/photos/upload",
            headers=headers,
            files=[("files", ("not_an_image.txt", b"hello world", "text/plain"))],
        )
        assert r_bad.status_code == 201 and r_bad.json()["skipped_count"] == 1
        assert_step("Invalid file format cleanly rejected & reported")

        # 16. Verify invalid/revoked event token blocked
        tokens = client.get(f"/api/events/{created_event_id}/tokens", headers=headers).json()
        r_rev = client.delete(f"/api/events/{created_event_id}/tokens/{tokens[0]['id']}", headers=headers)
        assert r_rev.status_code == 200
        assert client.get(f"/api/guest/{ev1_token}").status_code == 403
        assert_step("Revoked QR access token immediately blocked (403)")

        print("\nALL 16 END-TO-END TESTS PASSED!")

    finally:
        # Clean up test events so database stays spotless
        if "headers" in locals():
            for eid in (created_event_id, other_event_id):
                if eid:
                    client.delete(f"/api/events/{eid}", headers=headers)
        client.close()


if __name__ == "__main__":
    main()
