import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Download,
  Heart,
  ImageOff,
  Loader2,
  ShieldCheck,
  Square,
  Users,
} from 'lucide-react';
import { extractErrorMessage, guestApi } from '../api/client.js';
import { BrandMark } from '../components/Navbar.jsx';
import LightboxDialog from '../components/LightboxDialog.jsx';
import ApiImage, { downloadApiFile } from '../components/ApiImage.jsx';

export default function PersonalGalleryPage({ eventToken, searchResult, onSearchAgain }) {
  const matches = searchResult?.matches || [];
  const [selectedIds, setSelectedIds] = useState([]);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState('');

  const allSelected = matches.length > 0 && selectedIds.length === matches.length;

  const toggleSelect = (photoId) => {
    setSelectedIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(matches.map((m) => m.photo_id));
    }
  };

  const handleBulkDownload = async () => {
    const ids = selectedIds.length > 0 ? selectedIds : matches.map((m) => m.photo_id);
    if (!ids.length) return;
    setDownloadingZip(true);
    setZipError('');
    try {
      const slug = `${searchResult.bride_name}-${searchResult.groom_name}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      await guestApi.downloadSelectedZip(eventToken, ids, `${slug}-my-photos.zip`);
    } catch (err) {
      setZipError(extractErrorMessage(err, 'Could not build ZIP download. Please try again.'));
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#FBF9F4] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E7DFD1] bg-[#FBF9F4]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <BrandMark />
          <button
            type="button"
            onClick={onSearchAgain}
            className="btn-ivory px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            New Selfie
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8 animate-fade-up">
        {/* Header Summary */}
        <section className="card-luxury p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#B89352] font-semibold inline-flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 fill-[#C5A059] text-[#C5A059]" />
              {searchResult.bride_name} &amp; {searchResult.groom_name}
            </p>
            <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-[#1F1B16]">
              Your Personal Gallery
            </h1>
            <p className="text-sm text-[#5F564B]">{searchResult.message}</p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#7D7265]">
              <span className="px-2.5 py-1 rounded-full bg-[#EFE5D1] text-[#8A682B] font-semibold">
                {matches.length} {matches.length === 1 ? 'Match' : 'Matches'}
              </span>
              <span>Matched in {searchResult.search_duration_ms} ms</span>
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                Selfie deleted
              </span>
            </div>
          </div>

          {matches.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="btn-ivory px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
              >
                {allSelected ? (
                  <CheckSquare className="w-4 h-4 text-[#A6803B]" />
                ) : (
                  <Square className="w-4 h-4 text-[#8E8274]" />
                )}
                {allSelected ? 'Clear Selection' : 'Select All'}
              </button>
              <button
                type="button"
                disabled={downloadingZip}
                onClick={handleBulkDownload}
                className="btn-gold px-5 py-2.5 text-xs inline-flex items-center gap-2"
              >
                {downloadingZip ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {selectedIds.length > 0
                  ? `Download Selected (${selectedIds.length})`
                  : `Download All (${matches.length})`}
              </button>
            </div>
          )}
        </section>

        {zipError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700">
            {zipError}
          </div>
        )}

        {/* Matches Grid or Empty State */}
        {matches.length === 0 ? (
          <div className="card-luxury p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#F4EFE6] border border-[#E7DFD1] flex items-center justify-center mx-auto text-[#B89352]">
              <ImageOff className="w-7 h-7" />
            </div>
            <h2 className="font-serif text-3xl font-semibold text-[#1F1B16]">
              No Matching Photos Found Yet
            </h2>
            <p className="text-sm text-[#6F6559] max-w-md mx-auto leading-relaxed">
              We didn’t find a face match above the confidence threshold in this wedding’s indexed
              photos. Try a clearer, well-lit front-facing selfie—or check back later as the
              photographer uploads more moments!
            </p>
            <button type="button" onClick={onSearchAgain} className="btn-gold px-6 py-3 text-sm mt-2">
              Try Another Selfie
            </button>
          </div>
        ) : (
          <div className="photo-grid">
            {matches.map((photo, index) => {
              const isSelected = selectedIds.includes(photo.photo_id);
              return (
                <article
                  key={photo.photo_id}
                  className={`group relative rounded-2xl overflow-hidden bg-white border transition-all duration-200 shadow-sm hover:shadow-md ${
                    isSelected
                      ? 'border-[#B89352] ring-2 ring-[#C5A059]/35'
                      : 'border-[#E7DFD1] hover:border-[#D4B47A]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    className="block w-full aspect-[4/5] bg-[#F4EFE6] overflow-hidden text-left"
                    aria-label={`Open ${photo.original_filename} in full screen`}
                  >
                    <ApiImage
                      src={photo.thumbnail_url}
                      alt={photo.original_filename}
                      decoding="async"
                      loading={index < 4 ? 'eager' : 'lazy'}
                      fetchPriority={index < 2 ? 'high' : undefined}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </button>

                  {/* Select checkbox overlay */}
                  <button
                    type="button"
                    onClick={() => toggleSelect(photo.photo_id)}
                    aria-label={isSelected ? 'Deselect photograph' : 'Select photograph'}
                    className={`absolute top-2.5 left-2.5 w-7 h-7 rounded-full flex items-center justify-center border transition-all ${
                      isSelected
                        ? 'bg-[#B89352] border-[#B89352] text-white shadow'
                        : 'bg-white/90 border-[#D8CEBC] text-transparent hover:border-[#B89352]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </button>

                  {/* Match badge */}
                  <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-[#1F1B16]/75 backdrop-blur-sm text-[#F2D9A6] text-[10px] font-semibold">
                    {photo.confidence_percent}% match
                  </span>

                  {/* Card footer */}
                  <div className="px-3 py-2.5 flex items-center justify-between gap-2 bg-white">
                    <span className="text-[11px] text-[#6F6559] inline-flex items-center gap-1 truncate">
                      <Users className="w-3 h-3 text-[#B89352] shrink-0" />
                      {photo.face_count} {photo.face_count === 1 ? 'face' : 'faces'}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadApiFile(photo.download_url, photo.original_filename)}
                      className="p-1.5 rounded-full hover:bg-[#F4EFE6] text-[#1F1B16] hover:text-[#A6803B] transition-colors"
                      aria-label={`Download ${photo.original_filename}`}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <LightboxDialog
        photos={matches}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={(i) => setLightboxIndex(i)}
      />
    </div>
  );
}
