import React, { useEffect, useState } from 'react';
import { apiClient, API_BASE_URL } from '../api/client.js';

// In-memory blob URL cache + in-flight request deduplication for instant re-renders
const blobUrlCache = new Map();
const inFlightCache = new Map();

function needsApiFetch(src) {
  if (!src) return false;
  if (src.startsWith('blob:') || src.startsWith('data:')) return false;
  return (
    src.includes('ngrok-free') ||
    src.includes('ngrok.io') ||
    src.startsWith(API_BASE_URL) ||
    src.startsWith('/api/')
  );
}

async function fetchBlobUrl(src) {
  if (blobUrlCache.has(src)) return blobUrlCache.get(src);
  if (inFlightCache.has(src)) return inFlightCache.get(src);

  const promise = apiClient
    .get(src, {
      responseType: 'blob',
      // Use absolute URL directly without prepending baseURL twice
      baseURL: src.startsWith('http') ? '' : API_BASE_URL,
      headers: {
        'ngrok-skip-browser-warning': 'true',
      },
      timeout: 120000,
    })
    .then((resp) => {
      const url = URL.createObjectURL(resp.data);
      blobUrlCache.set(src, url);
      return url;
    })
    .finally(() => {
      inFlightCache.delete(src);
    });

  inFlightCache.set(src, promise);
  return promise;
}

/**
 * Triggers a clean browser file download through apiClient so ngrok-free
 * never serves an HTML warning page instead of the real image/QR PNG.
 */
export async function downloadApiFile(url, filename = 'download.jpg') {
  if (!url) return;
  try {
    const resp = await apiClient.get(url, {
      responseType: 'blob',
      baseURL: url.startsWith('http') ? '' : API_BASE_URL,
      headers: {
        'ngrok-skip-browser-warning': 'true',
      },
      timeout: 300000,
    });
    const blobUrl = URL.createObjectURL(resp.data);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  } catch {
    // Fallback open if direct fetch fails
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

/**
 * Renders backend images reliably through Axios (adding ngrok-skip-browser-warning
 * automatically) with an in-memory blob cache for instant repeat loads.
 */
export default function ApiImage({ src, alt = '', className = '', ...imgProps }) {
  const shouldProxy = needsApiFetch(src);
  const [resolvedSrc, setResolvedSrc] = useState(() =>
    shouldProxy ? blobUrlCache.get(src) || '' : src
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!shouldProxy) {
      setResolvedSrc(src || '');
      setFailed(false);
      return;
    }

    const cached = blobUrlCache.get(src);
    if (cached) {
      setResolvedSrc(cached);
      setFailed(false);
      return;
    }

    let cancelled = false;
    setFailed(false);
    fetchBlobUrl(src)
      .then((blobUrl) => {
        if (!cancelled) setResolvedSrc(blobUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [src, shouldProxy]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#F4EFE6] text-[#8A7E70] text-[11px] text-center p-2 ${className}`}
        role="img"
        aria-label={alt}
      >
        Image unavailable
      </div>
    );
  }

  if (!resolvedSrc) {
    return <div className={`bg-[#EFE8DC] animate-pulse ${className}`} aria-hidden="true" />;
  }

  return <img src={resolvedSrc} alt={alt} className={className} {...imgProps} />;
}
