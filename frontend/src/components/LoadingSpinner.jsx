import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading...', sublabel = '' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-center py-8">
      <div className="relative">
        <div className="w-12 h-12 rounded-full border-2 border-[#EFE5D1] flex items-center justify-center bg-white shadow-sm">
          <Loader2 className="w-5 h-5 text-[#B89352] animate-spin" />
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-[#1F1B16]">{label}</p>
        {sublabel && <p className="text-xs text-[#6F6559] mt-0.5">{sublabel}</p>}
      </div>
    </div>
  );
}
