import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Camera,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { extractErrorMessage, guestApi } from '../api/client.js';
import { BrandMark } from '../components/Navbar.jsx';
import CameraCapture from '../components/CameraCapture.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import PersonalGalleryPage from './PersonalGalleryPage.jsx';

export default function GuestEventPage() {
  const { eventToken } = useParams();
  const fileInputRef = useRef(null);

  const [eventInfo, setEventInfo] = useState(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [infoError, setInfoError] = useState('');

  const [mode, setMode] = useState('choose'); // choose | camera | preview
  const [selfieBlob, setSelfieBlob] = useState(null);
  const [selfieName, setSelfieName] = useState('selfie.jpg');
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const [consent, setConsent] = useState(false);

  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResult, setSearchResult] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingInfo(true);
      setInfoError('');
      try {
        const data = await guestApi.getEventInfo(eventToken);
        if (active) setEventInfo(data);
      } catch (err) {
        if (active) setInfoError(extractErrorMessage(err, 'Invalid or expired wedding QR link.'));
      } finally {
        if (active) setLoadingInfo(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [eventToken]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const setSelectedSelfie = (blob, filename = 'selfie.jpg') => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(blob);
    setSelfieBlob(blob);
    setSelfieName(filename);
    setPreviewUrl(url);
    setPreviewFailed(false);
    setSearchError('');
    setMode('preview');
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const typeOk = [
      'image/jpeg',
      'image/jpg',
      'image/pjpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'image/heic-sequence',
      'image/heif-sequence',
    ].includes((file.type || '').toLowerCase());
    const extOk = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || '');
    if (!typeOk && !extOk) {
      setSearchError('Please choose a .JPG, .JPEG, .PNG, .WEBP, or .HEIC/.HEIF selfie image.');
      return;
    }
    setSelectedSelfie(file, file.name);
    e.target.value = '';
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelfieBlob(null);
    setSearchError('');
    setConsent(false);
    setMode('choose');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selfieBlob) {
      setSearchError('Please capture or upload a selfie first.');
      return;
    }
    if (!consent) {
      setSearchError('Please check the consent box to allow temporary facial matching.');
      return;
    }

    setSearching(true);
    setSearchError('');
    try {
      const result = await guestApi.searchBySelfie(eventToken, selfieBlob, consent, selfieName);
      setSearchResult(result);
    } catch (err) {
      setSearchError(
        extractErrorMessage(err, 'Unable to match your selfie right now. Please try again.')
      );
    } finally {
      setSearching(false);
    }
  };

  if (searchResult) {
    return (
      <PersonalGalleryPage
        eventToken={eventToken}
        searchResult={searchResult}
        onSearchAgain={() => {
          setSearchResult(null);
          handleReset();
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#FBF9F4] flex flex-col">
      {/* Subtle branded mobile header */}
      <header className="px-4 py-4 flex justify-center border-b border-[#E7DFD1]/70 bg-[#FBF9F4]/90 backdrop-blur-sm sticky top-0 z-20">
        <BrandMark />
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-8 sm:py-12">
        {loadingInfo ? (
          <div className="card-luxury p-10">
            <LoadingSpinner
              label="Opening your wedding gallery..."
              sublabel="Validating secure QR event access"
            />
          </div>
        ) : infoError ? (
          <div className="card-luxury p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-600">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="font-serif text-3xl font-semibold text-[#1F1B16]">
              Wedding Link Unavailable
            </h1>
            <p className="text-sm text-[#6F6559] leading-relaxed">{infoError}</p>
            <p className="text-xs text-[#8D8275]">
              Please ask the wedding photographer or host for the latest QR code.
            </p>
          </div>
        ) : (
          <div className="space-y-6 animate-fade-up">
            {/* Couple Header Card */}
            <section className="card-luxury p-6 sm:p-8 text-center relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#DFCFAF] via-[#B89352] to-[#DFCFAF]" />
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#B89352] font-semibold">
                {eventInfo.title}
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#1F1B16] mt-2 leading-tight">
                {eventInfo.bride_name}
                <span className="inline-flex items-center mx-2.5 text-[#C5A059] align-middle">
                  <Heart className="w-5 h-5 fill-[#C5A059]" />
                </span>
                {eventInfo.groom_name}
              </h1>

              {(eventInfo.event_date || eventInfo.venue) && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[#6F6559]">
                  {eventInfo.event_date && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#B89352]" />
                      {new Date(eventInfo.event_date + 'T00:00:00').toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </span>
                  )}
                  {eventInfo.venue && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#B89352]" />
                      {eventInfo.venue}
                    </span>
                  )}
                </div>
              )}

              {eventInfo.description && (
                <p className="text-sm text-[#5F564B] mt-3 leading-relaxed">
                  {eventInfo.description}
                </p>
              )}

              <div className="mt-5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F4EFE6] text-[#5F564B] text-xs">
                <ImageIcon className="w-3.5 h-3.5 text-[#A6803B]" />
                <span>
                  {eventInfo.indexed_photos} indexed{' '}
                  {eventInfo.indexed_photos === 1 ? 'photograph' : 'photographs'} ready to search
                </span>
              </div>
            </section>

            {/* Selfie Finder Card */}
            <section className="card-luxury p-6 sm:p-8 space-y-5">
              <div className="text-center">
                <h2 className="font-serif text-3xl font-semibold text-[#1F1B16]">
                  Find Your Wedding Photos
                </h2>
                <p className="text-xs sm:text-sm text-[#6F6559] mt-1">
                  Take a quick selfie in good lighting and our AI will find every photo you’re in.
                </p>
              </div>

              {searching ? (
                <div className="py-10">
                  <LoadingSpinner
                    label="Matching your smile across the wedding gallery..."
                    sublabel="Running InsightFace embeddings & cosine similarity search"
                  />
                </div>
              ) : mode === 'camera' ? (
                <CameraCapture
                  onCapture={(blob) => setSelectedSelfie(blob, 'camera-selfie.jpg')}
                  onCancel={() => setMode('choose')}
                />
              ) : mode === 'preview' && previewUrl ? (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="relative rounded-2xl overflow-hidden border border-[#E7DFD1] aspect-square max-w-[300px] mx-auto bg-[#F4EFE6] flex items-center justify-center">
                    {previewFailed ? (
                      <div className="p-6 text-center space-y-2">
                        <ImageIcon className="w-10 h-10 text-[#B89352] mx-auto" />
                        <p className="text-sm font-semibold text-[#1F1B16] truncate max-w-[220px]">
                          {selfieName}
                        </p>
                        <p className="text-xs text-[#6F6559]">
                          HEIC selfie ready — it will be converted automatically on the server for matching.
                        </p>
                      </div>
                    ) : (
                      <img
                        src={previewUrl}
                        alt="Your selfie preview"
                        onError={() => setPreviewFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      onClick={handleReset}
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1F1B16]/80 hover:bg-[#1F1B16] text-white text-xs font-medium backdrop-blur-sm"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retake
                    </button>
                  </div>

                  {/* Consent Checkbox */}
                  <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#FBF9F4] border border-[#E7DFD1] cursor-pointer hover:border-[#C5A059] transition-colors">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => {
                        setConsent(e.target.checked);
                        if (e.target.checked) setSearchError('');
                      }}
                      className="mt-1 w-4 h-4 accent-[#A6803B] shrink-0 rounded"
                    />
                    <span className="text-xs leading-relaxed text-[#4F473E]">
                      <strong className="text-[#1F1B16]">I consent to face matching:</strong>{' '}
                      {eventInfo.privacy_notice}
                    </span>
                  </label>

                  {searchError && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{searchError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!consent || searching}
                    className="btn-gold w-full py-3.5 text-sm inline-flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    Find My Wedding Photos
                  </button>
                </form>
              ) : (
                <div className="space-y-3.5">
                  <button
                    type="button"
                    onClick={() => setMode('camera')}
                    className="btn-gold w-full py-4 px-6 text-sm inline-flex items-center justify-center gap-2.5"
                  >
                    <Camera className="w-5 h-5" />
                    Capture Selfie with Camera
                  </button>

                  <div className="flex items-center gap-3 text-xs text-[#9C9184]">
                    <span className="h-px bg-[#E7DFD1] flex-1" />
                    or
                    <span className="h-px bg-[#E7DFD1] flex-1" />
                  </div>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-ivory w-full py-3.5 px-6 text-sm inline-flex items-center justify-center gap-2.5"
                  >
                    <Upload className="w-4 h-4 text-[#A6803B]" />
                    Upload a Selfie Photo
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/jpg,image/png,image/webp,image/heic,image/heif"
                    onChange={handleFilePick}
                    className="hidden"
                  />

                  {searchError && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                      {searchError}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-[#EFE8DC] flex items-center justify-center gap-4 text-[11px] text-[#7D7265]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#B89352]" />
                  Selfie deleted immediately
                </span>
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-[#B89352]" />
                  Event-only search
                </span>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
