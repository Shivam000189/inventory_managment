import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { PaylanceLogoMark } from './Icons';

interface NavbarProps {
  onOpenGetStarted: (plan?: string) => void;
  onSignIn?: () => void;
}

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#features' },
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'Pricing', href: '#pricing' },
];

export function Navbar({ onOpenGetStarted, onSignIn }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    const isLanding = location.pathname === '/' || location.pathname === '/pricing';
    if (!isLanding) {
      e.preventDefault();
      navigate(`/${href}`);
    }
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 w-full px-4 sm:px-6 pt-4 sm:pt-5 pointer-events-none">
      <div className="max-w-[1040px] mx-auto pointer-events-auto">
        <div className="bg-white/95 backdrop-blur-md rounded-full pl-3.5 pr-2.5 py-2 shadow-[0_8px_32px_rgba(15,23,42,0.06)] border border-white flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#home"
            onClick={(e) => handleSectionClick(e, '#home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff] rounded-full pr-1"
          >
            <PaylanceLogoMark className="w-8 h-8" />
            <span className="text-[19px] font-semibold tracking-[-0.025em] text-[#0B0F1A]">
              StockRoom
            </span>
          </a>

          {/* Zone 2: Primary Nav Links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-8">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleSectionClick(e, link.href)}
                className="text-[14px] font-medium text-[#1F2430] hover:text-[#0057ff] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff] rounded-sm"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Hamburger */}
          <div className="flex items-center gap-3 shrink-0">
            {onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="hidden md:inline-flex text-[13.5px] font-medium text-[#1F2430] hover:text-[#0057ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer px-2 py-1.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff]"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenGetStarted()}
              className="hidden md:inline-flex paylance-btn-dark items-center justify-center rounded-full px-4 py-2 text-[13px] font-medium text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff] focus-visible:ring-offset-2"
            >
              <span>Get Started</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="md:hidden w-10 h-10 rounded-full flex items-center justify-center text-[#0B0F1A] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden mt-2.5 bg-white/98 backdrop-blur-md rounded-2xl p-4 shadow-[0_18px_45px_rgba(15,23,42,0.12)] border border-slate-100">
            <nav aria-label="Mobile" className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => {
                    setMobileOpen(false);
                    handleSectionClick(e, link.href);
                  }}
                  className="px-3.5 py-2.5 rounded-xl text-[15px] font-medium text-[#1F2430] hover:bg-slate-50 hover:text-[#0057ff] transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col gap-2">
              {onSignIn && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onSignIn();
                  }}
                  className="w-full rounded-full py-2.5 px-4 text-[14px] font-medium text-[#1F2430] hover:bg-slate-50 hover:text-[#0057ff] transition-colors cursor-pointer"
                >
                  Sign In
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenGetStarted();
                }}
                className="w-full paylance-btn-dark inline-flex items-center justify-center rounded-full py-2.5 px-4 text-[14px] font-medium text-white cursor-pointer"
              >
                <span>Get Started</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
