import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  QrCode,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { eventsApi, extractErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Navbar from '../components/Navbar.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import QrModal from '../components/QrModal.jsx';

export default function PhotographerDashboard() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qrEvent, setQrEvent] = useState(null);

  const createDialogRef = useRef(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({
    title: '',
    bride_name: '',
    groom_name: '',
    event_date: '',
    venue: '',
    description: '',
    retention_days: 90,
    similarity_threshold: 0.4,
  });

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await eventsApi.list();
      setEvents(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load wedding events.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      const created = await eventsApi.create({
        ...form,
        event_date: form.event_date || null,
        venue: form.venue || null,
        description: form.description || null,
        retention_days: Number(form.retention_days),
        similarity_threshold: Number(form.similarity_threshold),
      });
      setEvents((prev) => [created, ...prev]);
      createDialogRef.current?.close();
      setForm({
        title: '',
        bride_name: '',
        groom_name: '',
        event_date: '',
        venue: '',
        description: '',
        retention_days: 90,
        similarity_threshold: 0.4,
      });
      setQrEvent(created);
    } catch (err) {
      setCreateError(extractErrorMessage(err, 'Could not create event.'));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (ev) => {
    if (
      !window.confirm(
        `Permanently delete "${ev.title}" along with all ${ev.stats.total_photos} photo(s) and facial embeddings? This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await eventsApi.remove(ev.id);
      setEvents((prev) => prev.filter((item) => item.id !== ev.id));
    } catch (err) {
      alert(extractErrorMessage(err, 'Failed to delete event.'));
    }
  };

  const totals = events.reduce(
    (acc, ev) => ({
      photos: acc.photos + (ev.stats?.total_photos || 0),
      faces: acc.faces + (ev.stats?.total_faces || 0),
      searches: acc.searches + (ev.stats?.total_searches || 0),
    }),
    { photos: 0, faces: 0, searches: 0 }
  );

  return (
    <div className="min-h-dvh bg-[#FBF9F4] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-[#B89352] font-semibold">
              {user?.studio_name || 'Photographer Studio'}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#1F1B16] mt-1">
              Wedding Events
            </h1>
            <p className="text-sm text-[#6F6559] mt-1">
              Create events, upload galleries, run AI face indexing, and share QR codes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateError('');
              createDialogRef.current?.showModal();
            }}
            className="btn-gold px-6 py-3 text-sm inline-flex items-center justify-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" />
            New Wedding Event
          </button>
        </div>

        {/* Studio Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Wedding Events', value: events.length, Icon: Calendar },
            { label: 'Total Photographs', value: totals.photos, Icon: ImageIcon },
            { label: 'Indexed Faces', value: totals.faces, Icon: Users },
            { label: 'Guest Searches', value: totals.searches, Icon: Search },
          ].map(({ label, value, Icon }) => (
            <div key={label} className="card-luxury p-5 flex items-center gap-4">
              <div className="w-11 h-11 rounded-2xl bg-[#F4EFE6] text-[#A6803B] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-2xl font-serif font-semibold text-[#1F1B16]">{value}</p>
                <p className="text-xs text-[#6F6559]">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="card-luxury p-12">
            <LoadingSpinner label="Loading your wedding events..." />
          </div>
        ) : events.length === 0 ? (
          <div className="card-luxury p-14 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#F4EFE6] border border-[#E7DFD1] flex items-center justify-center mx-auto text-[#B89352]">
              <FolderOpen className="w-7 h-7" />
            </div>
            <h2 className="font-serif text-3xl font-semibold text-[#1F1B16]">
              No Wedding Events Yet
            </h2>
            <p className="text-sm text-[#6F6559] max-w-md mx-auto">
              Create your first wedding event to generate a unique QR code and upload photographs
              for automatic InsightFace indexing.
            </p>
            <button
              type="button"
              onClick={() => createDialogRef.current?.showModal()}
              className="btn-gold px-6 py-3 text-sm inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Create First Event
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((ev) => (
              <article
                key={ev.id}
                className="card-luxury p-6 flex flex-col justify-between gap-5 hover:border-[#C5A059]/70 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.18em] text-[#B89352] font-semibold">
                        {ev.title}
                      </p>
                      <h2 className="font-serif text-2xl font-semibold text-[#1F1B16] mt-0.5">
                        {ev.bride_name} &amp; {ev.groom_name}
                      </h2>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                        ev.is_active
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-stone-100 text-stone-500 border-stone-200'
                      }`}
                    >
                      {ev.is_active ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  {(ev.event_date || ev.venue) && (
                    <div className="space-y-1 text-xs text-[#6F6559]">
                      {ev.event_date && (
                        <p className="inline-flex items-center gap-1.5 mr-3">
                          <Calendar className="w-3.5 h-3.5 text-[#B89352]" />
                          {new Date(ev.event_date + 'T00:00:00').toLocaleDateString()}
                        </p>
                      )}
                      {ev.venue && (
                        <p className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#B89352]" />
                          {ev.venue}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                    <div className="rounded-xl bg-[#FBF9F4] border border-[#EFE8DC] py-2">
                      <p className="font-serif text-xl font-semibold text-[#1F1B16]">
                        {ev.stats.total_photos}
                      </p>
                      <p className="text-[10px] text-[#6F6559]">Photos</p>
                    </div>
                    <div className="rounded-xl bg-[#FBF9F4] border border-[#EFE8DC] py-2">
                      <p className="font-serif text-xl font-semibold text-[#1F1B16]">
                        {ev.stats.total_faces}
                      </p>
                      <p className="text-[10px] text-[#6F6559]">Faces</p>
                    </div>
                    <div className="rounded-xl bg-[#FBF9F4] border border-[#EFE8DC] py-2">
                      <p className="font-serif text-xl font-semibold text-[#1F1B16]">
                        {ev.stats.total_searches}
                      </p>
                      <p className="text-[10px] text-[#6F6559]">Searches</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#EFE8DC]">
                  <Link
                    to={`/dashboard/events/${ev.id}`}
                    className="btn-gold flex-1 py-2.5 px-4 text-xs text-center"
                  >
                    Manage Photos
                  </Link>
                  <button
                    type="button"
                    onClick={() => setQrEvent(ev)}
                    aria-label="View event QR code"
                    className="btn-ivory p-2.5"
                    title="Show Wedding QR Code"
                  >
                    <QrCode className="w-4 h-4 text-[#A6803B]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ev)}
                    aria-label="Delete wedding event"
                    className="p-2.5 rounded-full border border-[#E7DFD1] bg-white hover:bg-rose-50 hover:border-rose-200 text-[#7D7265] hover:text-rose-600 transition-colors"
                    title="Delete Event & Purge Data"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Create Event Native Modal */}
      <dialog ref={createDialogRef} closedby="any" aria-labelledby="create-event-title">
        <div className="card-luxury w-[min(94dvw,540px)] p-6 sm:p-8 relative">
          <button
            type="button"
            onClick={() => createDialogRef.current?.close()}
            aria-label="Close modal"
            className="absolute right-4 top-4 p-2 rounded-full hover:bg-[#F4EFE6] text-[#6F6559]"
          >
            <X className="w-4 h-4" />
          </button>

          <p className="text-[11px] uppercase tracking-[0.22em] text-[#B89352] font-semibold">
            New Celebration
          </p>
          <h1 id="create-event-title" className="font-serif text-3xl font-semibold text-[#1F1B16] mt-0.5">
            Create Wedding Event
          </h1>

          <form onSubmit={handleCreate} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                Event Title
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Summer Garden Wedding Reception"
                className="input-luxury"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                  Bride Name
                </label>
                <input
                  type="text"
                  required
                  value={form.bride_name}
                  onChange={(e) => setForm({ ...form, bride_name: e.target.value })}
                  placeholder="Aria"
                  className="input-luxury"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                  Groom Name
                </label>
                <input
                  type="text"
                  required
                  value={form.groom_name}
                  onChange={(e) => setForm({ ...form, groom_name: e.target.value })}
                  placeholder="Julian"
                  className="input-luxury"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                  Wedding Date
                </label>
                <input
                  type="date"
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                  className="input-luxury"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                  Venue
                </label>
                <input
                  type="text"
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  placeholder="Villa Bella, Tuscany"
                  className="input-luxury"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                Guest Welcome Message (Optional)
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Thank you for celebrating with us! Take a quick selfie to find your favorite photos."
                className="input-luxury resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                  Retention (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={730}
                  value={form.retention_days}
                  onChange={(e) => setForm({ ...form, retention_days: e.target.value })}
                  className="input-luxury"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4F473E] mb-1">
                  Match Threshold ({form.similarity_threshold})
                </label>
                <input
                  type="range"
                  min={0.25}
                  max={0.75}
                  step={0.05}
                  value={form.similarity_threshold}
                  onChange={(e) => setForm({ ...form, similarity_threshold: e.target.value })}
                  className="w-full mt-3 accent-[#A6803B]"
                />
              </div>
            </div>

            {createError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {createError}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => createDialogRef.current?.close()}
                className="btn-ivory px-5 py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="btn-gold px-6 py-2.5 text-xs inline-flex items-center gap-2"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Create Event &amp; QR
              </button>
            </div>
          </form>
        </div>
      </dialog>

      <QrModal event={qrEvent} open={Boolean(qrEvent)} onClose={() => setQrEvent(null)} />
    </div>
  );
}
