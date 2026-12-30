import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldOff,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import { eventsApi, extractErrorMessage, photosApi } from '../api/client.js';
import Navbar from '../components/Navbar.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import LightboxDialog from '../components/LightboxDialog.jsx';
import QrModal from '../components/QrModal.jsx';
import ApiImage from '../components/ApiImage.jsx';

export default function EventManagePage() {
  const { eventId } = useParams();
  const fileInputRef = useRef(null);

  const [event, setEvent] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadNotice, setUploadNotice] = useState('');
  const [uploadErrors, setUploadErrors] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [processingAll, setProcessingAll] = useState(false);

  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);

  const fetchAll = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [evData, photoData, tokenData] = await Promise.all([
        eventsApi.get(eventId),
        photosApi.list(eventId, statusFilter),
        eventsApi.listTokens(eventId),
      ]);
      setEvent(evData);
      setPhotos(photoData);
      setTokens(tokenData);
      setError('');
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load event details.'));
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [eventId, statusFilter]);

  const refreshStatus = useCallback(async () => {
    try {
      const [evData, photoData] = await Promise.all([
        eventsApi.get(eventId),
        photosApi.list(eventId, statusFilter),
      ]);
      setEvent(evData);
      setPhotos(photoData);
    } catch {
      // Silent retry on next poll tick
    }
  }, [eventId, statusFilter]);

  useEffect(() => {
    fetchAll(true);
  }, [fetchAll]);

  // Auto-poll photos & counts only (skip redundant token fetches) while processing is active
  useEffect(() => {
    const hasActiveWork = photos.some(
      (p) => p.processing_status === 'pending' || p.processing_status === 'processing'
    );
    if (!hasActiveWork) return;
    const timer = setInterval(() => {
      refreshStatus();
    }, 1500);
    return () => clearInterval(timer);
  }, [photos, refreshStatus]);

  const MAX_FILE_BYTES = 1024 * 1024 * 1024; // 1 GB
  const UPLOAD_CONCURRENCY = 4;

  const handleUploadFiles = async (fileList) => {
    const candidates = Array.from(fileList || []).filter((f) =>
      [
        'image/jpeg',
        'image/jpg',
        'image/pjpeg',
        'image/png',
        'image/webp',
        'image/heic',
        'image/heif',
        'image/heic-sequence',
        'image/heif-sequence',
      ].includes((f.type || '').toLowerCase()) ||
      /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || '')
    );
    if (!candidates.length) {
      setUploadErrors([
        'Please select valid .JPG, .JPEG, .PNG, .WEBP, or .HEIC/.HEIF wedding photographs.',
      ]);
      return;
    }

    const oversized = candidates.filter((f) => f.size > MAX_FILE_BYTES);
    const files = candidates.filter((f) => f.size <= MAX_FILE_BYTES);
    if (!files.length) {
      setUploadErrors(
        oversized.map((f) => `${f.name}: Exceeds the maximum allowed size of 1 GB.`)
      );
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadNotice(`Uploading 0 / ${files.length} photographs...`);
    const collectedErrors = oversized.map(
      (f) => `${f.name}: Skipped because it exceeds 1 GB.`
    );
    setUploadErrors(collectedErrors);

    const totalBytes = Math.max(1, files.reduce((sum, f) => sum + (f.size || 1), 0));
    const fileProgress = new Array(files.length).fill(0);
    let uploadedTotal = 0;
    let nextIndex = 0;

    const updateProgress = () => {
      const loaded = fileProgress.reduce((sum, v) => sum + v, 0);
      setUploadProgress(Math.min(100, Math.round((loaded * 100) / totalBytes)));
    };

    try {
      const workerCount = Math.min(UPLOAD_CONCURRENCY, files.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (nextIndex < files.length) {
          const idx = nextIndex++;
          const file = files[idx];
          const weight = file.size || 1;
          try {
            const res = await photosApi.uploadBatch(eventId, [file], true, (pct) => {
              fileProgress[idx] = (weight * pct) / 100;
              updateProgress();
            });
            fileProgress[idx] = weight;
            updateProgress();
            uploadedTotal += res.uploaded_count || 0;
            if (res.errors?.length) {
              collectedErrors.push(...res.errors);
              setUploadErrors([...collectedErrors]);
            }
            setUploadNotice(
              `Uploaded ${uploadedTotal} / ${files.length} photograph${files.length === 1 ? '' : 's'} — AI face indexing running...`
            );
          } catch (err) {
            fileProgress[idx] = weight;
            updateProgress();
            collectedErrors.push(`${file.name}: ${extractErrorMessage(err, 'Upload failed.')}`);
            setUploadErrors([...collectedErrors]);
          }
        }
      });

      await Promise.all(workers);
      setUploadNotice(
        `Uploaded ${uploadedTotal} photograph${uploadedTotal === 1 ? '' : 's'} — AI face indexing started automatically.`
      );
      await refreshStatus();
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleProcessPending = async (reprocessAll = false) => {
    setProcessingAll(true);
    try {
      const res = await photosApi.processEvent(eventId, reprocessAll);
      setUploadNotice(res.message);
      await fetchAll(false);
    } catch (err) {
      setUploadErrors([extractErrorMessage(err, 'Failed to queue processing.')]);
    } finally {
      setProcessingAll(false);
    }
  };

  const handleDeletePhoto = async (photo) => {
    if (!window.confirm(`Delete "${photo.original_filename}" and its detected face embeddings?`)) {
      return;
    }
    try {
      await photosApi.remove(photo.id);
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      const updatedEvent = await eventsApi.get(eventId);
      setEvent(updatedEvent);
    } catch (err) {
      alert(extractErrorMessage(err, 'Failed to delete photograph.'));
    }
  };

  const handleCreateToken = async () => {
    const label = window.prompt('Label for new guest QR token:', 'Reception Table QR');
    if (!label) return;
    try {
      await eventsApi.createToken(eventId, { label });
      await fetchAll(false);
    } catch (err) {
      alert(extractErrorMessage(err, 'Failed to create access token.'));
    }
  };

  const handleRevokeToken = async (tok) => {
    if (!window.confirm(`Revoke QR token "${tok.label}"? Existing scans will stop working.`)) {
      return;
    }
    try {
      await eventsApi.revokeToken(eventId, tok.id);
      await fetchAll(false);
    } catch (err) {
      alert(extractErrorMessage(err, 'Failed to revoke access token.'));
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#FBF9F4] flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <LoadingSpinner label="Loading event workspace..." />
        </div>
      </div>
    );
  }

  if (error && !event) {
    return (
      <div className="min-h-dvh bg-[#FBF9F4] flex flex-col">
        <Navbar />
        <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h1 className="font-serif text-3xl text-[#1F1B16]">{error}</h1>
          <Link to="/dashboard" className="btn-ivory px-6 py-2.5 text-sm inline-flex">
            Back to Studio Dashboard
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#FBF9F4] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* Top Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <Link
              to="/dashboard"
              className="text-xs font-medium text-[#7D7265] hover:text-[#A6803B] inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Wedding Events
            </Link>
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#1F1B16]">
              {event.bride_name} &amp; {event.groom_name}
            </h1>
            <p className="text-sm text-[#6F6559]">{event.title}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {event.guest_url && (
              <a
                href={event.guest_url}
                target="_blank"
                rel="noreferrer"
                className="btn-ivory px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#A6803B]" />
                Guest Selfie Page
              </a>
            )}
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="btn-gold px-5 py-2.5 text-xs inline-flex items-center gap-1.5"
            >
              <QrCode className="w-4 h-4" />
              Wedding QR Code
            </button>
          </div>
        </div>

        {/* Event Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3.5">
          {[
            { label: 'Total Photos', value: event.stats.total_photos },
            { label: 'Indexed', value: event.stats.processed_photos },
            {
              label: 'Pending / Active',
              value: event.stats.pending_photos + event.stats.processing_photos,
            },
            { label: 'Detected Faces', value: event.stats.total_faces },
            { label: 'Guest Searches', value: event.stats.total_searches },
          ].map((s) => (
            <div key={s.label} className="card-luxury px-4 py-3.5">
              <p className="font-serif text-2xl font-semibold text-[#1F1B16]">{s.value}</p>
              <p className="text-[11px] text-[#6F6559]">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Upload Dropzone */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleUploadFiles(e.dataTransfer.files);
          }}
          className={`rounded-3xl border-2 border-dashed p-8 sm:p-10 text-center transition-colors ${
            dragActive
              ? 'border-[#B89352] bg-[#F5ECDA]'
              : 'border-[#DDD2BE] bg-white hover:border-[#C5A059]'
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-[#F4EFE6] text-[#A6803B] flex items-center justify-center mx-auto mb-3">
            <UploadCloud className="w-7 h-7" />
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F1B16]">
            Upload Wedding Photographs
          </h2>
          <p className="text-xs sm:text-sm text-[#6F6559] mt-1 max-w-md mx-auto">
            Drag &amp; drop multiple .JPG, .JPEG, .PNG, .WEBP, or .HEIC/.HEIF photographs (up to 1 GB each). Faces are
            automatically detected and indexed asynchronously with InsightFace.
          </p>

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="btn-gold px-6 py-2.5 text-xs inline-flex items-center gap-2"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UploadCloud className="w-4 h-4" />
              )}
              {uploading ? `Uploading (${uploadProgress}%)` : 'Select Multiple Photos'}
            </button>

            <button
              type="button"
              disabled={processingAll}
              onClick={() => handleProcessPending(false)}
              className="btn-ivory px-5 py-2.5 text-xs inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#A6803B]" />
              Process Pending
            </button>

            <button
              type="button"
              onClick={() => fetchAll(false)}
              className="btn-ivory px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif"
            onChange={(e) => {
              handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {uploading && (
            <div className="mt-6 max-w-md mx-auto space-y-1.5">
              <div className="h-2.5 rounded-full bg-[#EFE5D1] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#C9A55E] to-[#A6803B] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-[#6F6559] font-medium">
                Uploading photographs... {uploadProgress}%
              </p>
            </div>
          )}

          {uploadNotice && (
            <div className="mt-5 max-w-lg mx-auto rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-700 inline-flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{uploadNotice}</span>
            </div>
          )}

          {uploadErrors.length > 0 && (
            <div className="mt-4 max-w-lg mx-auto rounded-xl bg-rose-50 border border-rose-200 p-3 text-left text-xs text-rose-700 space-y-1">
              {uploadErrors.map((msg, i) => (
                <p key={i}>• {msg}</p>
              ))}
            </div>
          )}
        </section>

        {/* Photograph Grid Section */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-serif text-3xl font-semibold text-[#1F1B16]">
              Event Photographs ({photos.length})
            </h2>

            <div className="flex flex-wrap gap-1.5">
              {['all', 'completed', 'processing', 'pending', 'no_faces', 'failed'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize border transition-colors ${
                    statusFilter === st
                      ? 'bg-[#1F1B16] text-white border-[#1F1B16]'
                      : 'bg-white text-[#5F564B] border-[#E7DFD1] hover:border-[#C5A059]'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          {photos.length === 0 ? (
            <div className="card-luxury p-12 text-center text-sm text-[#6F6559] space-y-2">
              <ImageIcon className="w-8 h-8 text-[#C5A059] mx-auto" />
              <p>No photographs match this filter yet.</p>
            </div>
          ) : (
            <div className="photo-grid">
              {photos.map((photo, index) => (
                <article
                  key={photo.id}
                  className="group rounded-2xl overflow-hidden bg-white border border-[#E7DFD1] hover:border-[#C5A059] transition-all shadow-sm flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    className="relative aspect-[4/3] bg-[#F4EFE6] overflow-hidden text-left"
                  >
                    <ApiImage
                      src={photo.thumbnail_url}
                      alt={photo.original_filename}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute top-2 left-2">
                      <StatusBadge status={photo.processing_status} />
                    </div>
                  </button>

                  <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#1F1B16] truncate">
                        {photo.original_filename}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-[#6F6559] mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3 text-[#B89352]" />
                          {photo.face_count} {photo.face_count === 1 ? 'face' : 'faces'}
                        </span>
                        <span>{(photo.file_size_bytes / 1024 / 1024).toFixed(2)} MB</span>
                      </div>
                      {photo.error_message && (
                        <p className="text-[10px] text-rose-600 mt-1 line-clamp-2">
                          {photo.error_message}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[#F4EFE6]">
                      <button
                        type="button"
                        onClick={async () => {
                          await photosApi.processOne(photo.id);
                          await fetchAll(false);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[#F4EFE6] text-[#6F6559] hover:text-[#A6803B]"
                        title="Reprocess AI face detection"
                        aria-label="Reprocess photo"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePhoto(photo)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-[#6F6559] hover:text-rose-600"
                        title="Delete photo & face vectors"
                        aria-label="Delete photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Access Tokens & Security Controls */}
        <section className="card-luxury p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#1F1B16] inline-flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#A6803B]" />
                QR Access Tokens &amp; Retention
              </h2>
              <p className="text-xs text-[#6F6559]">
                Data retention window: <strong>{event.retention_days} days</strong>
                {event.retention_expires_at && (
                  <> (expires {new Date(event.retention_expires_at).toLocaleDateString()})</>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateToken}
              className="btn-ivory px-4 py-2 text-xs shrink-0"
            >
              + New QR Token
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7DFD1] text-[#7D7265]">
                  <th className="py-2 pr-4 font-semibold">Label</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 font-semibold">Scans</th>
                  <th className="py-2 pr-4 font-semibold">Guest URL</th>
                  <th className="py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EFE6]">
                {tokens.map((tok) => (
                  <tr key={tok.id}>
                    <td className="py-3 pr-4 font-medium text-[#1F1B16]">{tok.label}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          tok.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-600'
                        }`}
                      >
                        {tok.is_active ? 'Active' : 'Revoked'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-[#5F564B]">{tok.scan_count}</td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-[#6F6559] max-w-[260px] truncate">
                      {tok.guest_url}
                    </td>
                    <td className="py-3 text-right">
                      {tok.is_active && (
                        <button
                          type="button"
                          onClick={() => handleRevokeToken(tok)}
                          className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium"
                        >
                          <ShieldOff className="w-3.5 h-3.5" />
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <LightboxDialog
        photos={photos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={(i) => setLightboxIndex(i)}
      />
      <QrModal event={event} open={qrOpen} onClose={() => setQrOpen(false)} />
    </div>
  );
}
