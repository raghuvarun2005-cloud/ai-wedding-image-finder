import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Printer, X } from 'lucide-react';
import ApiImage, { downloadApiFile } from './ApiImage.jsx';

export default function QrModal({ event, open, onClose }) {
  const dialogRef = useRef(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onClose?.();
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const handleCopy = async () => {
    if (!event?.guest_url) return;
    await navigator.clipboard.writeText(event.guest_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <dialog ref={dialogRef} closedby="any" aria-labelledby="qr-modal-title">
      {event && (
        <div className="card-luxury w-[min(92dvw,440px)] p-6 sm:p-8 text-center relative">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close QR dialog"
            className="absolute right-4 top-4 p-2 rounded-full hover:bg-[#F4EFE6] text-[#6F6559]"
          >
            <X className="w-4 h-4" />
          </button>

          <p className="text-[11px] uppercase tracking-[0.22em] text-[#B89352] font-semibold">
            Guest Event QR Code
          </p>
          <h1 id="qr-modal-title" className="font-serif text-3xl font-semibold text-[#1F1B16] mt-1">
            {event.bride_name} &amp; {event.groom_name}
          </h1>
          <p className="text-xs text-[#6F6559] mt-1">{event.title}</p>

          <div className="mt-6 p-4 rounded-2xl bg-[#FCFBF7] border border-[#E7DFD1] inline-block shadow-inner">
            {event.qr_image_url ? (
              <ApiImage
                src={event.qr_image_url}
                alt={`QR code for ${event.bride_name} and ${event.groom_name}`}
                className="w-52 h-52 object-contain mx-auto rounded-lg"
              />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center text-xs text-[#6F6559]">
                No active QR token
              </div>
            )}
          </div>

          <p className="text-xs text-[#6F6559] mt-4">
            Guests scan this code to open the mobile selfie finder restricted exclusively to this
            wedding event.
          </p>

          <div className="mt-4 flex items-center gap-2 bg-[#F4EFE6] rounded-xl px-3 py-2 text-left">
            <span className="text-[11px] text-[#4F473E] truncate flex-1 font-mono">
              {event.guest_url}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="p-1.5 rounded-lg bg-white border border-[#E2D8C7] text-[#1F1B16] hover:border-[#C5A059]"
              aria-label="Copy guest link"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => downloadApiFile(event.qr_image_url, `qr-${event.slug}.png`)}
              className="btn-gold py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download PNG
            </button>
            <a
              href={event.guest_url}
              target="_blank"
              rel="noreferrer"
              className="btn-ivory py-2.5 px-4 text-xs inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Guest View
            </a>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="mt-2.5 w-full py-2 text-xs text-[#6F6559] hover:text-[#1F1B16] inline-flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Welcome Card
          </button>
        </div>
      )}
    </dialog>
  );
}
