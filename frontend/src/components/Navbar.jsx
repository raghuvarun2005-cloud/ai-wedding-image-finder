import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Camera, LayoutDashboard, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function BrandMark({ light = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 group">
      <div
        className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
          light
            ? 'bg-white/10 border-white/25 text-[#E5C98B]'
            : 'bg-[#F4EFE6] border-[#DFD2B8] text-[#A6803B] group-hover:bg-[#EFE5D1]'
        }`}
      >
        <Camera className="w-4 h-4 stroke-[1.8]" />
      </div>
      <div className="leading-tight">
        <span
          className={`block font-serif text-xl font-semibold tracking-tight ${
            light ? 'text-white' : 'text-[#1F1B16]'
          }`}
        >
          AI Wedding Moments
        </span>
      </div>
    </Link>
  );
}

export default function Navbar() {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  const isLanding = location.pathname === '/';

  return (
    <header className="sticky top-0 z-40 border-b border-[#E7DFD1]/80 bg-[#FBF9F4]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <BrandMark />

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A5147]">
          {isLanding ? (
            <>
              <a href="#how-it-works" className="hover:text-[#A6803B] transition-colors">
                How It Works
              </a>
              <a href="#qr-experience" className="hover:text-[#A6803B] transition-colors">
                QR Experience
              </a>
              <a href="#features" className="hover:text-[#A6803B] transition-colors">
                Features
              </a>
            </>
          ) : (
            <Link to="/" className="hover:text-[#A6803B] transition-colors">
              Home
            </Link>
          )}
          {isAuthenticated && (
            <>
              <Link
                to="/dashboard"
                className="flex items-center gap-1.5 hover:text-[#A6803B] transition-colors"
              >
                <LayoutDashboard className="w-4 h-4" />
                Studio Dashboard
              </Link>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="flex items-center gap-1.5 hover:text-[#A6803B] transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin
                </Link>
              )}
            </>
          )}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          {isAuthenticated ? (
            <>
              <span className="text-xs text-[#6F6559] hidden lg:inline">
                {user?.full_name}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="btn-ivory px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm font-medium text-[#4F473E] hover:text-[#A6803B] px-3 py-2">
                Photographer Login
              </Link>
              <Link to="/login?mode=register" className="btn-gold px-5 py-2.5 text-sm">
                Start Free
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden p-2 rounded-full border border-[#E7DFD1] bg-white text-[#1F1B16]"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E7DFD1] bg-[#FBF9F4] px-4 py-4 space-y-3">
          {isLanding ? (
            <>
              <a
                href="#how-it-works"
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-[#4F473E]"
              >
                How It Works
              </a>
              <a
                href="#qr-experience"
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-[#4F473E]"
              >
                QR Experience
              </a>
              <a
                href="#features"
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-[#4F473E]"
              >
                Features
              </a>
            </>
          ) : (
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="block py-2 text-sm font-medium text-[#4F473E]"
            >
              Home
            </Link>
          )}
          {isAuthenticated ? (
            <>
              <Link
                to="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="block py-2 text-sm font-medium text-[#4F473E]"
              >
                Studio Dashboard
              </Link>
              {isAdmin && (
                <Link
                  to="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="block py-2 text-sm font-medium text-[#4F473E]"
                >
                  Admin Overview
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="btn-ivory w-full py-2.5 text-sm mt-2"
              >
                Sign Out
              </button>
            </>
          ) : (
            <div className="flex flex-col gap-2 pt-2">
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="btn-ivory w-full py-2.5 text-sm text-center"
              >
                Photographer Login
              </Link>
              <Link
                to="/login?mode=register"
                onClick={() => setMobileOpen(false)}
                className="btn-gold w-full py-2.5 text-sm text-center"
              >
                Start Free
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
