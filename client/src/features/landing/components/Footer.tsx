import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { PaylanceLogoMark } from './Icons';

interface FooterProps {
  onOpenGetStarted: (plan?: string) => void;
}

export function Footer({ onOpenGetStarted }: FooterProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionClick = (e: React.MouseEvent<HTMLAnchorElement>, hash: string) => {
    const isLanding = location.pathname === '/' || location.pathname === '/pricing';
    if (!isLanding) {
      e.preventDefault();
      navigate(`/${hash}`);
    }
  };

  return (
    <footer className="bg-gradient-to-b from-[#060624] via-[#04041A] to-[#02020F] text-white pt-12 sm:pt-20 pb-8 sm:pb-10 px-4 sm:px-6">
      <div className="max-w-[1060px] mx-auto">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-12 gap-x-6 gap-y-8 md:gap-10 pb-10 sm:pb-14 border-b border-white/10">
          {/* Column 1: Brand & Contact Controls */}
          <div className="col-span-2 sm:col-span-3 md:col-span-5">
            <a
              href="#home"
              onClick={(e) => handleSectionClick(e, '#home')}
              className="inline-flex items-center gap-2.5"
            >
              <PaylanceLogoMark className="w-8 h-8" />
              <span className="text-[22px] font-semibold tracking-[-0.02em] text-white">
                StockRoom
              </span>
            </a>

            <p className="mt-3.5 sm:mt-4 text-[13.5px] leading-[1.68] text-[#9CA3AF] max-w-[300px] sm:max-w-[265px]">
              We make inventory management simple, accurate, and growth-focused for modern businesses everywhere.
            </p>

            {/* Contact Email Pill */}
            <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-2.5">
              <a
                href="mailto:info@aflix.co.in"
                className="inline-flex items-center group"
              >
                <span className="w-9 h-9 rounded-full border border-white/25 flex items-center justify-center text-white group-hover:border-white/55 transition-colors">
                  <Mail className="w-3.5 h-3.5" />
                </span>
                <span className="h-9 px-4 rounded-full border border-white/25 text-[12.5px] text-white/90 flex items-center group-hover:border-white/55 transition-colors -ml-px">
                  info@aflix.co.in
                </span>
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="col-span-1 md:col-span-2">
            <h3 className="text-[15px] font-semibold text-white">Quick Links</h3>
            <ul className="mt-3.5 sm:mt-5 space-y-2.5 sm:space-y-3 text-[13.5px] text-[#9CA3AF]">
              <li>
                <a href="#home" onClick={(e) => handleSectionClick(e, '#home')} className="hover:text-white transition-colors">
                  Home
                </a>
              </li>
              <li>
                <a href="#features" onClick={(e) => handleSectionClick(e, '#features')} className="hover:text-white transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="#pricing" onClick={(e) => handleSectionClick(e, '#pricing')} className="hover:text-white transition-colors">
                  Pricing
                </a>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  onClick={(e) => handleSectionClick(e, '#how-it-works')}
                  className="hover:text-white transition-colors"
                >
                  Blog
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenGetStarted()}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Contact
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Resources */}
          <div className="col-span-1 md:col-span-2">
            <h3 className="text-[15px] font-semibold text-white">Resources</h3>
            <ul className="mt-3.5 sm:mt-5 space-y-2.5 sm:space-y-3 text-[13.5px] text-[#9CA3AF]">
              <li>
                <a href="#how-it-works" onClick={(e) => handleSectionClick(e, '#how-it-works')} className="hover:text-white transition-colors">
                  Help Center
                </a>
              </li>
              <li>
                <a href="#how-it-works" onClick={(e) => handleSectionClick(e, '#how-it-works')} className="hover:text-white transition-colors">
                  Tutorials
                </a>
              </li>
              <li>
                <a href="#features" onClick={(e) => handleSectionClick(e, '#features')} className="hover:text-white transition-colors">
                  API Docs
                </a>
              </li>
              <li>
                <a href="#pricing" onClick={(e) => handleSectionClick(e, '#pricing')} className="hover:text-white transition-colors">
                  Community
                </a>
              </li>
            </ul>
          </div>

          {/* Column 4: Contact */}
          <div className="col-span-2 sm:col-span-1 md:col-span-3">
            <h3 className="text-[15px] font-semibold text-white">Contact</h3>
            <ul className="mt-3.5 sm:mt-5 space-y-2.5 sm:space-y-3 text-[13.5px] text-[#9CA3AF]">
              <li>
                <a
                  href="mailto:info@aflix.co.in"
                  className="hover:text-white transition-colors"
                >
                  info@aflix.co.in
                </a>
              </li>
              <li>
                <a
                  href="https://aflix.co.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  aflix.co.in
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Legal Row */}
        <div className="pt-6 sm:pt-7 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 text-[12.5px] text-[#9CA3AF] text-center sm:text-left">
          <p className="text-white">©2026 StockRoom. All Rights Reserved.</p>

          <div className="flex flex-wrap items-center justify-center gap-3 text-white/85">
            <Link
              to="/privacy-policy"
              className="hover:text-white transition-colors"
            >
              Privacy Policy
            </Link>
            <span className="hidden sm:inline text-white/25" aria-hidden="true">|</span>
            <Link
              to="/terms-and-conditions"
              className="hover:text-white transition-colors"
            >
              Terms &amp; Conditions
            </Link>
            <span className="hidden sm:inline text-white/25" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => onOpenGetStarted()}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Help &amp; Support
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
