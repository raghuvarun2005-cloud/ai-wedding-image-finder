import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Cpu,
  Database,
  HardDrive,
  Image as ImageIcon,
  QrCode,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { adminApi, eventsApi, extractErrorMessage } from '../api/client.js';
import Navbar from '../components/Navbar.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import QrModal from '../components/QrModal.jsx';
import ApiImage from '../components/ApiImage.jsx';

export default function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qrEvent, setQrEvent] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.overview();
      setOverview(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load admin overview.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDeleteEvent = async (ev) => {
    if (!window.confirm(`Permanently delete event "${ev.title}" and all its photos?`)) return;
    try {
      await eventsApi.remove(ev.id);
      await load();
    } catch (err) {
      alert(extractErrorMessage(err, 'Failed to delete event.'));
    }
  };

  return (
    <div className="min-h-dvh bg-[#FBF9F4] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-[#B89352] font-semibold">
            Platform Administration
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#1F1B16] mt-1">
            Admin Dashboard
          </h1>
          <p className="text-sm text-[#6F6559] mt-1">
            Live overview across all wedding events, AI indexing pipelines, and guest searches.
          </p>
        </div>

        {loading ? (
          <div className="card-luxury p-12">
            <LoadingSpinner label="Aggregating platform metrics..." />
          </div>
        ) : error ? (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {error}
          </div>
        ) : (
          overview && (
            <>
              {/* Metric Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Wedding Events',
                    value: overview.total_events,
                    sub: `${overview.active_events} active`,
                    Icon: Calendar,
                  },
                  {
                    label: 'Total Photographs',
                    value: overview.total_photographs,
                    sub: `${overview.processed_photographs} indexed`,
                    Icon: ImageIcon,
                  },
                  {
                    label: 'Total Detected Faces',
                    value: overview.total_detected_faces,
                    sub: '512-D embeddings',
                    Icon: Users,
                  },
                  {
                    label: 'Total Guest Searches',
                    value: overview.total_guest_searches,
                    sub: `${overview.total_users} studio users`,
                    Icon: Search,
                  },
                ].map(({ label, value, sub, Icon }) => (
                  <div key={label} className="card-luxury p-6 space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-[#F4EFE6] text-[#A6803B] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <p className="font-serif text-4xl font-semibold text-[#1F1B16]">{value}</p>
                    <p className="text-xs font-medium text-[#4F473E]">{label}</p>
                    <p className="text-[11px] text-[#8A7E70]">{sub}</p>
                  </div>
                ))}
              </div>

              {/* Infrastructure Badges */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-white border border-[#E7DFD1] px-5 py-4 flex items-center gap-3">
                  <Database className="w-5 h-5 text-[#A6803B]" />
                  <div>
                    <p className="text-[11px] text-[#7D7265]">Database &amp; Vector Engine</p>
                    <p className="text-sm font-semibold text-[#1F1B16]">
                      {overview.database_backend}
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl bg-white border border-[#E7DFD1] px-5 py-4 flex items-center gap-3">
                  <Cpu className="w-5 h-5 text-[#A6803B]" />
                  <div>
                    <p className="text-[11px] text-[#7D7265]">AI Recognition Engine</p>
                    <p className="text-sm font-semibold text-[#1F1B16]">{overview.ai_engine}</p>
                  </div>
                </div>
                <div className="rounded-2xl bg-white border border-[#E7DFD1] px-5 py-4 flex items-center gap-3">
                  <HardDrive className="w-5 h-5 text-[#A6803B]" />
                  <div>
                    <p className="text-[11px] text-[#7D7265]">Photo Storage Provider</p>
                    <p className="text-sm font-semibold text-[#1F1B16] capitalize">
                      {overview.storage_provider}
                    </p>
                  </div>
                </div>
              </div>

              {/* Event Management Table */}
              <section className="card-luxury p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-3xl font-semibold text-[#1F1B16]">
                    Event Management
                  </h2>
                  <Link to="/dashboard" className="btn-gold px-4 py-2 text-xs">
                    + Create Event
                  </Link>
                </div>

                {overview.events.length === 0 ? (
                  <p className="text-sm text-[#6F6559] py-6 text-center">
                    No wedding events have been created yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E7DFD1] text-[#7D7265]">
                          <th className="py-2.5 pr-4 font-semibold">Couple / Event</th>
                          <th className="py-2.5 pr-4 font-semibold">Photos</th>
                          <th className="py-2.5 pr-4 font-semibold">Faces</th>
                          <th className="py-2.5 pr-4 font-semibold">Searches</th>
                          <th className="py-2.5 pr-4 font-semibold">Status</th>
                          <th className="py-2.5 text-right font-semibold">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F4EFE6]">
                        {overview.events.map((ev) => (
                          <tr key={ev.id} className="hover:bg-[#FBF9F4]">
                            <td className="py-3 pr-4">
                              <p className="font-semibold text-[#1F1B16]">
                                {ev.bride_name} &amp; {ev.groom_name}
                              </p>
                              <p className="text-[11px] text-[#7D7265]">{ev.title}</p>
                            </td>
                            <td className="py-3 pr-4">{ev.stats.total_photos}</td>
                            <td className="py-3 pr-4">{ev.stats.total_faces}</td>
                            <td className="py-3 pr-4">{ev.stats.total_searches}</td>
                            <td className="py-3 pr-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  ev.is_active
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-stone-100 text-stone-600'
                                }`}
                              >
                                {ev.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="py-3 text-right whitespace-nowrap space-x-2">
                              <Link
                                to={`/dashboard/events/${ev.id}`}
                                className="text-[#A6803B] font-semibold hover:underline"
                              >
                                Manage
                              </Link>
                              <button
                                type="button"
                                onClick={() => setQrEvent(ev)}
                                className="p-1.5 rounded-lg hover:bg-[#F4EFE6] inline-flex align-middle"
                                title="QR Code"
                              >
                                <QrCode className="w-3.5 h-3.5 text-[#1F1B16]" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEvent(ev)}
                                className="p-1.5 rounded-lg hover:bg-rose-50 inline-flex align-middle"
                                title="Delete Event"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Recent Uploads */}
              <section className="card-luxury p-6 space-y-4">
                <h2 className="font-serif text-3xl font-semibold text-[#1F1B16]">
                  Recent Uploads
                </h2>
                {overview.recent_uploads.length === 0 ? (
                  <p className="text-sm text-[#6F6559] py-6 text-center">
                    No photographs uploaded yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {overview.recent_uploads.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-[#E7DFD1] p-3 flex items-center gap-3.5 bg-[#FBF9F4]"
                      >
                        <ApiImage
                          src={item.thumbnail_url}
                          alt={item.original_filename}
                          loading="lazy"
                          className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#EFE5D1]"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-semibold text-[#1F1B16] truncate">
                            {item.original_filename}
                          </p>
                          <p className="text-[11px] text-[#7D7265] truncate">{item.event_title}</p>
                          <div className="flex items-center justify-between gap-2">
                            <StatusBadge status={item.processing_status} />
                            <span className="text-[11px] text-[#6F6559]">
                              {item.face_count} {item.face_count === 1 ? 'face' : 'faces'}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )
        )}
      </main>

      <QrModal event={qrEvent} open={Boolean(qrEvent)} onClose={() => setQrEvent(null)} />
    </div>
  );
}
