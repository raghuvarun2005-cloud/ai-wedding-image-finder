import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../api/client.js';
import Navbar from '../components/Navbar.jsx';

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState(initialMode);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [studioName, setStudioName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectPath = location.state?.from || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register({
              email,
              password,
              full_name: fullName,
              studio_name: studioName || undefined,
            });
      if (user.role === 'admin' && !location.state?.from) {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectPath, { replace: true });
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Authentication failed. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#FBF9F4]">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md card-luxury p-8 sm:p-10 space-y-6 animate-fade-up">
          <div className="text-center space-y-1.5">
            <div className="w-11 h-11 rounded-full bg-[#EFE5D1] text-[#A6803B] flex items-center justify-center mx-auto mb-3">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="font-serif text-4xl font-semibold text-[#1F1B16]">
              {mode === 'login' ? 'Studio Sign In' : 'Create Studio Account'}
            </h1>
            <p className="text-xs sm:text-sm text-[#6F6559]">
              {mode === 'login'
                ? 'Manage wedding events, QR codes, and AI photo indexing.'
                : 'Register your photography studio to start hosting weddings.'}
            </p>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-full bg-[#F4EFE6] border border-[#E7DFD1] text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-full transition-all ${
                mode === 'login' ? 'bg-white text-[#1F1B16] shadow-sm' : 'text-[#6F6559]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 rounded-full transition-all ${
                mode === 'register' ? 'bg-white text-[#1F1B16] shadow-sm' : 'text-[#6F6559]'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#4F473E] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Elena Vance"
                    className="input-luxury"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4F473E] mb-1.5">
                    Studio Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    placeholder="Lumière Wedding Films"
                    className="input-luxury"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#4F473E] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@studio.com"
                className="input-luxury"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4F473E] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 8 characters' : '••••••••'}
                className="input-luxury"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-gold w-full py-3.5 text-sm inline-flex items-center justify-center gap-2 mt-1"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              {mode === 'login' ? 'Sign In to Dashboard' : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-xs text-[#7D7265]">
            <Link to="/" className="hover:text-[#A6803B] transition-colors">
              ← Back to AI Wedding Moments
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
