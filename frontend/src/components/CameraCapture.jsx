import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, ShieldAlert, X } from 'lucide-react';

/**
 * Mobile-friendly WebRTC selfie camera component with explicit permission handling
 * and mirrored live preview for natural selfies.
 */
export default function CameraCapture({ onCapture, onCancel }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [facingMode, setFacingMode] = useState('user');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setError('');
    setReady(false);
    stopStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Camera access is not supported in this browser. Please upload a selfie photo instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1080 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setReady(true);
      }
    } catch (err) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError(
          'Camera permission was denied. Allow camera access in your browser settings or upload a selfie from your device.'
        );
      } else {
        setError('Could not access camera. Make sure no other app is using it, or upload a photo instead.');
      }
    }
  }, [facingMode, stopStream]);

  useEffect(() => {
    startCamera();
    return () => stopStream();
  }, [startCamera, stopStream]);

  const handleSnap = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !ready) return;

    const width = video.videoWidth;
    const height = video.videoHeight;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          stopStream();
          onCapture(blob);
        }
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <div className="space-y-4">
      <div className="relative rounded-2xl overflow-hidden bg-[#191612] aspect-[4/5] sm:aspect-square flex items-center justify-center border border-[#E7DFD1]">
        {error ? (
          <div className="p-6 text-center text-[#F4EFE6] space-y-3 max-w-xs">
            <ShieldAlert className="w-10 h-10 text-[#D4B47A] mx-auto" />
            <p className="text-sm leading-relaxed">{error}</p>
            <button type="button" onClick={startCamera} className="btn-gold px-4 py-2 text-xs">
              Try Again
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
            {/* Gentle oval guide for clear centered face */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-52 h-64 sm:w-60 sm:h-72 rounded-full border-2 border-dashed border-[#E5C98B]/80 shadow-[0_0_0_9999px_rgba(20,16,12,0.28)]" />
            </div>
            {!ready && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#191612]/80 text-white text-xs">
                Requesting camera permission...
              </div>
            )}
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>

      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onCancel?.();
          }}
          className="btn-ivory px-4 py-3 text-sm inline-flex items-center gap-1.5"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>

        <button
          type="button"
          disabled={!ready}
          onClick={handleSnap}
          className="btn-gold px-7 py-3 text-sm inline-flex items-center gap-2"
        >
          <Camera className="w-4 h-4" />
          Capture Selfie
        </button>

        <button
          type="button"
          onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
          aria-label="Switch camera"
          className="p-3 rounded-full border border-[#DDD3C2] bg-white hover:bg-[#F4EFE6] text-[#1F1B16]"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
