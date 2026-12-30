import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, Lock, ShieldCheck } from 'lucide-react';
import { BrandMark } from './Navbar.jsx';

export default function Footer() {
  return (
    <footer className="bg-[#1F1B16] text-[#D8CFC2] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-2 space-y-4">
          <BrandMark light />
          <p className="text-sm leading-relaxed text-[#B9AF9F] max-w-md">
            Private, consent-first AI facial recognition crafted for modern wedding photographers
            and their guests. Scan the event QR code, take one selfie, and cherish every photo
            you appear in.
          </p>
          <div className="flex flex-wrap gap-4 pt-2 text-xs text-[#CBBF9F]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D4B47A]" />
              Consent-Gated AI
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#D4B47A]" />
              Event-Isolated Vectors
            </span>
          </div>
        </div>

        <div>
          <h3 className="font-sans text-xs uppercase tracking-[0.18em] text-[#D4B47A] font-semibold mb-4">
            Platform
          </h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <a href="/#how-it-works" className="hover:text-white transition-colors">
                How It Works
              </a>
            </li>
            <li>
              <a href="/#qr-experience" className="hover:text-white transition-colors">
                QR Photo Finder
              </a>
            </li>
            <li>
              <a href="/#features" className="hover:text-white transition-colors">
                Features
              </a>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-sans text-xs uppercase tracking-[0.18em] text-[#D4B47A] font-semibold mb-4">
            Studios
          </h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <Link to="/login" className="hover:text-white transition-colors">
                Photographer Login
              </Link>
            </li>
            <li>
              <Link to="/dashboard" className="hover:text-white transition-colors">
                Studio Dashboard
              </Link>
            </li>
            <li>
              <Link to="/admin" className="hover:text-white transition-colors">
                Admin Analytics
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#9E9487]">
          <p>© {new Date().getFullYear()} AI Wedding Moments. All rights reserved.</p>
          <p className="inline-flex items-center gap-1">
            Crafted with <Heart className="w-3.5 h-3.5 text-[#D4B47A] fill-[#D4B47A]" /> for timeless memories
          </p>
        </div>
      </div>
    </footer>
  );
}
