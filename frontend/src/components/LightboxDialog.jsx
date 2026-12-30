import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Download, Users, X } from 'lucide-react';
import ApiImage, { downloadApiFile } from './ApiImage.jsx';

/**
 * Full-screen image preview lightbox built with the native HTML <dialog> element,
 * closedby="any" light dismiss + fallback for older browsers per modern-web-guidance.
 */
export default function LightboxDialog({
  photos = [],
  activeIndex = null,
  onClose,
  onChangeIndex,
}) {
  const dialogRef = useRef(null);
  const isOpen = activeIndex !== null && photos[activeIndex];
  const current = isOpen ? photos[activeIndex] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => onClose?.();
    dialog.addEventListener('close', handleClose);

    // Fallback light dismiss for browsers lacking HTMLDialogElement.prototype.closedBy
    let cleanupFallback = () => {};
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const rect = dialog.getBoundingClientRect();
        return (
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom
        );
      };
      let pressedOutside = false;
      const onDown = (e) => {
        pressedOutside = outside(e);
      };
      const onUp = (e) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback();
    };
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'ArrowRight' && activeIndex < photos.length - 1) {
        onChangeIndex?.(activeIndex + 1);
      } else if (e.key === 'ArrowLeft' && activeIndex > 0) {
        onChangeIndex?.(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, activeIndex, photos.length, onChangeIndex]);

  return (
    <dialog ref={dialogRef} closedby="any" aria-label="Full-screen wedding photograph preview">
      {current && (
        <div className="relative bg-[#161310] rounded-2xl overflow-hidden shadow-2xl border border-white/10 max-w-[92dvw] max-h-[90dvh] flex flex-col">
          {/* Top toolbar */}
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#1D1915]/95 border-b border-white/10 text-white">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{current.original_filename}</p>
              <div className="flex items-center gap-3 text-xs text-[#C7BEB2] mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#D4B47A]" />
                  {current.face_count} {current.face_count === 1 ? 'face' : 'faces'}
                </span>
                {current.confidence_percent !== undefined && (
                  <span className="text-[#E5C98B] font-medium">
                    {current.confidence_percent}% match
                  </span>
                )}
                <span>
                  {activeIndex + 1} / {photos.length}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadApiFile(current.download_url, current.original_filename)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#C5A059] hover:bg-[#B28C43] text-white text-xs font-semibold transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Close preview"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Image container */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center bg-[#0F0D0B] p-2 sm:p-4">
            <ApiImage
              src={current.image_url}
              alt={current.original_filename}
              className="max-h-[75dvh] max-w-[88dvw] w-auto h-auto object-contain rounded-lg"
            />

            {activeIndex > 0 && (
              <button
                type="button"
                onClick={() => onChangeIndex?.(activeIndex - 1)}
                aria-label="Previous photograph"
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            {activeIndex < photos.length - 1 && (
              <button
                type="button"
                onClick={() => onChangeIndex?.(activeIndex + 1)}
                aria-label="Next photograph"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
