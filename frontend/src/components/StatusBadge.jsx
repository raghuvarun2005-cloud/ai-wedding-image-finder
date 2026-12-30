import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, UserX } from 'lucide-react';

const STATUS_MAP = {
  completed: {
    label: 'Indexed',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  processing: {
    label: 'Processing',
    classes: 'bg-[#F8F1E2] text-[#9A7431] border-[#E8D7B4]',
    Icon: Loader2,
    spin: true,
  },
  pending: {
    label: 'Pending',
    classes: 'bg-stone-100 text-stone-600 border-stone-200',
    Icon: Clock,
  },
  no_faces: {
    label: 'No Faces',
    classes: 'bg-amber-50 text-amber-700 border-amber-200',
    Icon: UserX,
  },
  failed: {
    label: 'Failed',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: AlertCircle,
  },
};

export default function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] || STATUS_MAP.pending;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${cfg.classes}`}
    >
      <Icon className={`w-3 h-3 ${cfg.spin ? 'animate-spin' : ''}`} />
      {cfg.label}
    </span>
  );
}
