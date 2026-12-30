import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import Navbar from '../components/Navbar.jsx';
import Footer from '../components/Footer.jsx';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Scan the Wedding QR',
    description:
      'Guests point their phone camera at the reception welcome card or table QR code. No app downloads, no account sign-ups.',
    Icon: QrCode,
  },
  {
    step: '02',
    title: 'Take a Quick Selfie',
    description:
      'Capture a selfie or upload a portrait. After explicit consent, our InsightFace AI computes a temporary 512-D facial embedding.',
    Icon: Camera,
  },
  {
    step: '03',
    title: 'Relive Every Moment',
    description:
      'Instant pgvector cosine similarity finds every ceremony, candid, and group photo containing your face—ready to view or download.',
    Icon: Sparkles,
  },
];

const FEATURES = [
  {
    Icon: Sparkles,
    title: 'InsightFace ArcFace Recognition',
    text: 'High-precision 512-dimensional embeddings accurately identify guests across lighting, angles, and candid smiles.',
  },
  {
    Icon: Users,
    title: 'Multi-Person Group Photos',
    text: 'Detects and indexes every face in crowded dance-floor and family group shots so no guest ever misses a memory.',
  },
  {
    Icon: Lock,
    title: 'Event-Isolated Security',
    text: 'Every QR token and vector search is cryptographically restricted to its single wedding event—zero cross-event leakage.',
  },
  {
    Icon: ShieldCheck,
    title: 'Consent-First Privacy',
    text: 'Guests explicitly consent before processing. Selfies stay strictly in memory and are discarded immediately after matching.',
  },
  {
    Icon: Zap,
    title: 'Asynchronous Batch Indexing',
    text: 'Photographers drag-and-drop hundreds of photos with live upload progress, automatic face counts, and background processing.',
  },
  {
    Icon: Download,
    title: 'Instant Single & Bulk ZIP',
    text: 'Full-screen lightbox previews with one-tap single downloads or multi-select ZIP archives right from any mobile browser.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-[#FBF9F4]">
      <Navbar />

      <main className="flex-1">
        {/* HERO */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(212,180,122,0.18),_transparent_52%)] pointer-events-none" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-20 lg:pt-20 lg:pb-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6 animate-fade-up">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#EFE5D1] border border-[#DFD2B8] text-[#8E6B2D] text-xs font-semibold tracking-wide">
                  <Sparkles className="w-3.5 h-3.5" />
                  QR-Powered Wedding Facial Recognition
                </div>

                <h1 className="font-serif text-5xl sm:text-6xl lg:text-[4.25rem] font-semibold leading-[1.04] text-[#1F1B16]">
                  Every guest finds{' '}
                  <span className="italic text-[#A6803B] font-normal">their own</span> wedding
                  story in seconds.
                </h1>

                <p className="text-base sm:text-lg text-[#5F564B] leading-relaxed max-w-xl">
                  <strong>AI Wedding Moments</strong> turns your reception QR code into a private,
                  consent-first photo finder. Guests capture one selfie—and instantly discover
                  every photograph they appear in.
                </p>

                <div className="flex flex-col sm:flex-row gap-3.5 pt-2">
                  <Link
                    to="/login?mode=register"
                    className="btn-gold px-7 py-3.5 text-sm inline-flex items-center justify-center gap-2"
                  >
                    Create Your First Event
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <a
                    href="#qr-experience"
                    className="btn-ivory px-7 py-3.5 text-sm inline-flex items-center justify-center gap-2"
                  >
                    <QrCode className="w-4 h-4 text-[#A6803B]" />
                    See How Guests Use It
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-3 text-xs text-[#6F6559]">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#B89352]" />
                    No guest app required
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#B89352]" />
                    Real InsightFace ArcFace AI
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#B89352]" />
                    PostgreSQL + pgvector ready
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6 relative">
                <div className="relative rounded-[2rem] overflow-hidden shadow-[0_32px_64px_-24px_rgba(31,27,22,0.28)] border border-[#E7DFD1] aspect-[16/11] bg-[#EFE5D1]">
                  <img
                    src="/images/hero-wedding.jpg"
                    alt="Bride and groom celebrating at a sunlit villa garden wedding"
                    fetchPriority="high"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1F1B16]/40 via-transparent to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-auto bg-white/95 backdrop-blur-md border border-[#E7DFD1] rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-[#F4EFE6] border border-[#E5D8BF] flex items-center justify-center text-[#A6803B] shrink-0">
                      <QrCode className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#1F1B16]">
                        Scan QR • Capture Selfie
                      </p>
                      <p className="text-[11px] text-[#6F6559]">
                        Editorial preview — real matches run live per event
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="py-20 bg-white border-y border-[#E7DFD1]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <p className="text-xs uppercase tracking-[0.22em] text-[#B89352] font-semibold">
                Effortless Experience
              </p>
              <h2 className="font-serif text-4xl sm:text-5xl font-semibold text-[#1F1B16] mt-2">
                How It Works
              </h2>
              <p className="text-sm sm:text-base text-[#6F6559] mt-3">
                Three graceful steps from dance floor to personal wedding gallery.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {HOW_IT_WORKS.map(({ step, title, description, Icon }) => (
                <div
                  key={step}
                  className="rounded-3xl bg-[#FBF9F4] border border-[#E7DFD1] p-8 flex flex-col gap-4 hover:border-[#C5A059]/70 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-[#EFE5D1] text-[#A6803B] flex items-center justify-center">
                      <Icon className="w-6 h-6 stroke-[1.7]" />
                    </div>
                    <span className="font-serif text-3xl text-[#D4B47A] font-medium">{step}</span>
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-[#1F1B16] mt-1">{title}</h3>
                  <p className="text-sm leading-relaxed text-[#62584D]">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SCAN QR EXPLANATION */}
        <section id="qr-experience" className="py-20 lg:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 order-2 lg:order-1">
              <div className="relative rounded-[2rem] overflow-hidden border border-[#E7DFD1] shadow-[0_24px_56px_-22px_rgba(31,27,22,0.22)] aspect-[4/3]">
                <img
                  src="/images/reception-preview.jpg"
                  alt="Wedding guests dancing warmly under champagne marquee lights"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute bottom-4 left-4 right-4 bg-[#1F1B16]/85 backdrop-blur-md text-white rounded-2xl p-4 flex items-center justify-between gap-4 border border-white/10">
                  <div>
                    <p className="font-serif text-xl leading-tight">
                      Multi-Face Detection
                    </p>
                    <p className="text-xs text-[#D8CFC2]">
                      Every smile in group photos gets its own 512-D embedding vector
                    </p>
                  </div>
                  <span className="px-3 py-1.5 rounded-full bg-[#C5A059] text-white text-xs font-semibold shrink-0">
                    Event Scoped
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2 space-y-6">
              <p className="text-xs uppercase tracking-[0.22em] text-[#B89352] font-semibold">
                Scan QR &amp; Find Your Photos
              </p>
              <h2 className="font-serif text-4xl sm:text-5xl font-semibold text-[#1F1B16] leading-tight">
                Stop scrolling through thousands of wedding albums.
              </h2>
              <p className="text-sm sm:text-base text-[#5F564B] leading-relaxed">
                Each wedding receives its own unique, revocable QR code. Display it on welcome
                signage, ceremony programs, or dining tables. When guests scan it on iPhone or
                Android, they see the couple’s personalized page, consent to private face matching,
                and receive only the photographs where they appear.
              </p>

              <ul className="space-y-3.5 text-sm text-[#494138]">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#EFE5D1] text-[#A6803B] flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <span>
                    <strong>Camera or Upload:</strong> Works directly with mobile selfie cameras or
                    existing gallery portraits.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#EFE5D1] text-[#A6803B] flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <span>
                    <strong>Zero Selfies Stored:</strong> Guest selfies are processed transiently in
                    memory and immediately discarded.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#EFE5D1] text-[#A6803B] flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <span>
                    <strong>Retention &amp; Deletion Controls:</strong> Photographers can revoke QR
                    tokens or permanently purge event photos and embeddings anytime.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* FEATURES */}
        <section id="features" className="py-20 bg-[#F4EFE6]/70 border-t border-[#E7DFD1]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <p className="text-xs uppercase tracking-[0.22em] text-[#B89352] font-semibold">
                Built for Modern Studios
              </p>
              <h2 className="font-serif text-4xl sm:text-5xl font-semibold text-[#1F1B16] mt-2">
                Luxury Design Meets Real AI
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {FEATURES.map(({ Icon, title, text }) => (
                <div key={title} className="card-luxury p-7 space-y-3 hover:-translate-y-0.5 transition-transform">
                  <div className="w-11 h-11 rounded-2xl bg-[#FBF9F4] border border-[#E7DFD1] flex items-center justify-center text-[#A6803B]">
                    <Icon className="w-5 h-5 stroke-[1.7]" />
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-[#1F1B16]">{title}</h3>
                  <p className="text-sm text-[#62584D] leading-relaxed">{text}</p>
                </div>
              ))}
            </div>

            {/* Bottom CTA */}
            <div className="mt-16 rounded-[2rem] bg-[#1F1B16] text-white px-8 py-14 text-center relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(212,180,122,0.22),_transparent_65%)] pointer-events-none" />
              <div className="relative max-w-2xl mx-auto space-y-5">
                <p className="text-xs uppercase tracking-[0.24em] text-[#D4B47A] font-semibold">
                  Ready for Your Next Celebration
                </p>
                <h2 className="font-serif text-4xl sm:text-5xl font-semibold">
                  Delight every wedding guest instantly.
                </h2>
                <p className="text-sm text-[#CBBF9F]">
                  Create a wedding event, upload your photographs, print your bespoke QR code, and
                  let AI deliver personal memories automatically.
                </p>
                <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3">
                  <Link
                    to="/login?mode=register"
                    className="btn-gold px-8 py-3.5 text-sm inline-flex items-center justify-center gap-2"
                  >
                    Launch Photographer Studio
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className="px-8 py-3.5 rounded-full border border-white/25 hover:bg-white/10 text-white text-sm font-semibold transition-colors"
                  >
                    Sign In
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
