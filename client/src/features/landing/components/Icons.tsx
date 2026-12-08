import React from 'react';

export function StockRoomLogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="stockRoomMarkGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B55FF" />
          <stop offset="55%" stopColor="#0057FF" />
          <stop offset="100%" stopColor="#4696FF" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#stockRoomMarkGrad)" />
      {/* Bold stylized white R emblem */}
      <path
        d="M12.5 26V10H19.4C22.4 10 24.3 11.7 24.3 14.4C24.3 16.5 23.1 18 21.1 18.6L24.8 26H21.2L17.9 19.1H15.6V26H12.5ZM15.6 16.4H19.1C20.4 16.4 21.2 15.6 21.2 14.5C21.2 13.3 20.4 12.6 19.1 12.6H15.6V16.4Z"
        fill="white"
      />
    </svg>
  );
}

export function PaylanceLogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="paylanceMarkGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B55FF" />
          <stop offset="55%" stopColor="#0057FF" />
          <stop offset="100%" stopColor="#4696FF" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#paylanceMarkGrad)" />
      {/* Stylized white S emblem with inner luminous circle */}
      <circle cx="18" cy="18" r="4.5" fill="white" fillOpacity="0.22" />
      <path
        d="M23.2 12.2C22.4 10.6 20.5 9.8 18 9.8C14.7 9.8 12.4 11.4 12.4 13.8C12.4 16.2 14.8 17.2 18 18C21.2 18.8 23.6 19.8 23.6 22.2C23.6 24.6 21.3 26.2 18 26.2C15.5 26.2 13.6 25.4 12.8 23.8"
        stroke="white"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function GetStartedArrowIcon() {
  return (
    <span className="w-[22px] h-[22px] rounded-full bg-white/[0.11] border border-white/[0.12] flex items-center justify-center shrink-0">
      <svg width="9" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
        <path
          d="M2.2 1.6L8.4 5L2.2 8.4L3.6 5L2.2 1.6Z"
          fill="white"
          stroke="white"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function ContactlessIcon({ className = 'w-5 h-5 text-white/90' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M8.5 15.5a5 5 0 0 0 0-7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M11.8 18a8.5 8.5 0 0 0 0-12" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M15.2 20.5a12 12 0 0 0 0-17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function MastercardBadge({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`bg-white rounded-[5px] flex items-center justify-center shadow-xs ${
        compact ? 'px-1.5 py-0.5' : 'px-2 py-1'
      }`}
    >
      <svg
        width={compact ? 18 : 24}
        height={compact ? 12 : 15}
        viewBox="0 0 24 15"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="8.5" cy="7.5" r="6" fill="#EB001B" />
        <circle cx="15.5" cy="7.5" r="6" fill="#F79E1B" fillOpacity="0.92" />
      </svg>
    </div>
  );
}

export function StepSignUpIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M15 5.5L24.5 10.5V20.5L15 25.5L5.5 20.5V10.5L15 5.5Z"
        stroke="#1E293B"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M5.5 10.5L15 15.5L24.5 10.5" stroke="#1E293B" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M15 15.5V25.5" stroke="#1E293B" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="24" cy="23" r="5.5" fill="white" />
      <path d="M24 20V26" stroke="#0057FF" strokeWidth="2" strokeLinecap="round" />
      <path d="M21 23H27" stroke="#0057FF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function StepWalletIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M5 13L16 6.5L27 13V25.5H5V13Z"
        stroke="#1E293B"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M10.5 25.5V16.5H21.5V25.5" stroke="#1E293B" strokeWidth="1.7" strokeLinejoin="round" />
      <rect x="13" y="19.5" width="6" height="6" rx="1" fill="#DBEAFE" stroke="#0057FF" strokeWidth="1.6" />
      <path d="M13 13H19" stroke="#0057FF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function StepTrackingIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="6" y="5" width="16" height="21" rx="3" stroke="#1E293B" strokeWidth="1.8" />
      <circle cx="10" cy="10.5" r="1.1" fill="#1E293B" />
      <path d="M13 10.5H18.5" stroke="#1E293B" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="10" cy="15.5" r="1.1" fill="#1E293B" />
      <path d="M13 15.5H18.5" stroke="#1E293B" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="10" cy="20.5" r="1.1" fill="#1E293B" />
      <path d="M13 20.5H16.5" stroke="#1E293B" strokeWidth="1.7" strokeLinecap="round" />
      {/* Blue Stock Check / Scan Badge */}
      <circle cx="23.5" cy="22.5" r="6" fill="white" />
      <circle cx="23.5" cy="22.5" r="5" fill="#DBEAFE" stroke="#0057FF" strokeWidth="1.6" />
      <path
        d="M21.2 22.5L22.8 24.1L25.9 21"
        stroke="#0057FF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* 12 Company Logos matching exact Trusted By section */
export function CompanyLogo({ name }: { name: string }) {
  switch (name) {
    case 'Gladia':
      return (
        <div className="flex items-center gap-2 text-[#737B87] hover:text-[#4B5563] transition-colors">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 2v5M12 17v5M2 12h5M17 12h5M4.9 4.9l3.6 3.6M15.5 15.5l3.6 3.6M19.1 4.9l-3.6 3.6M8.5 15.5l-3.6 3.6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
          </svg>
          <span className="text-[16px] font-semibold tracking-tight">Gladia</span>
        </div>
      );
    case 'lemlist':
      return (
        <div className="flex items-center gap-2 text-[#737B87] hover:text-[#4B5563] transition-colors">
          <span className="w-5 h-5 rounded-[5px] bg-current flex items-center justify-center">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M3 2.5v7h6.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.5 5h3.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-[15.5px] font-semibold tracking-tight">lemlist</span>
        </div>
      );
    case 'Default':
      return (
        <div className="flex items-center gap-1.5 text-[#737B87] hover:text-[#4B5563] transition-colors">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M4 15V5h9a2 2 0 0 1 2 2v8h-3.2V8.2H7.2V15H4Z" fill="currentColor" />
            <rect x="7.5" y="11" width="3" height="4" fill="currentColor" />
          </svg>
          <span className="text-[16px] font-semibold tracking-tight">Default</span>
        </div>
      );
    case 'veesion':
      return (
        <div className="flex items-center text-[#737B87] hover:text-[#4B5563] transition-colors">
          <span className="text-[17px] font-semibold tracking-[0.02em] lowercase">veesion</span>
        </div>
      );
    case 'Formance':
      return (
        <div className="flex items-center gap-1.5 text-[#737B87] hover:text-[#4B5563] transition-colors">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="4" r="1.7" fill="currentColor" />
            <circle cx="10" cy="16" r="1.7" fill="currentColor" />
            <circle cx="4" cy="10" r="1.7" fill="currentColor" />
            <circle cx="16" cy="10" r="1.7" fill="currentColor" />
            <circle cx="5.8" cy="5.8" r="1.5" fill="currentColor" />
            <circle cx="14.2" cy="14.2" r="1.5" fill="currentColor" />
            <circle cx="14.2" cy="5.8" r="1.5" fill="currentColor" />
            <circle cx="5.8" cy="14.2" r="1.5" fill="currentColor" />
          </svg>
          <span className="text-[15px] font-medium tracking-tight">Formance</span>
        </div>
      );
    case 'Truvi':
      return (
        <div className="flex items-center text-[#737B87] hover:text-[#4B5563] transition-colors">
          <span className="text-[19px] font-bold tracking-[-0.04em]">Truvi</span>
        </div>
      );
    case 'Connectd':
      return (
        <div className="flex items-center gap-1.5 text-[#737B87] hover:text-[#4B5563] transition-colors">
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="5.5" height="5.5" rx="2.5" fill="currentColor" />
            <rect x="10.5" y="2" width="5.5" height="5.5" rx="2.5" fill="currentColor" />
            <rect x="2" y="10.5" width="5.5" height="5.5" rx="2.5" fill="currentColor" />
            <rect x="10.5" y="10.5" width="5.5" height="5.5" rx="2.5" fill="currentColor" />
          </svg>
          <span className="text-[13.5px] font-semibold tracking-tight">Connectd</span>
        </div>
      );
    case 'POSITIVE':
      return (
        <div className="flex items-center text-[#737B87] hover:text-[#4B5563] transition-colors">
          <span className="text-[13px] font-medium tracking-[0.22em]">POSI+IVE</span>
        </div>
      );
    case 'INFINIT':
      return (
        <div className="flex items-center gap-1.5 text-[#737B87] hover:text-[#4B5563] transition-colors">
          <svg width="20" height="14" viewBox="0 0 22 14" fill="none" aria-hidden="true">
            <path d="M6 1L11 7L6 13L1 7L6 1Z" fill="currentColor" />
            <path d="M16 1L21 7L16 13L11 7L16 1Z" fill="currentColor" fillOpacity="0.72" />
          </svg>
          <span className="text-[13.5px] font-semibold tracking-[0.08em]">INFINIT</span>
        </div>
      );
    case 'ECUS':
      return (
        <div className="flex items-center text-[#737B87] hover:text-[#4B5563] transition-colors">
          <span className="text-[18px] font-extrabold tracking-[-0.06em]">ECUS</span>
        </div>
      );
    case 'Pinpoint':
      return (
        <div className="flex items-center text-[#737B87] hover:text-[#4B5563] transition-colors">
          <span className="text-[17px] font-semibold tracking-tight font-serif">Pinpoint</span>
        </div>
      );
    case 'ScorePlay':
      return (
        <div className="flex items-center text-[#737B87] hover:text-[#4B5563] transition-colors">
          <span className="text-[15.5px] font-bold tracking-[-0.02em]">ScorePlay</span>
        </div>
      );
    default:
      return null;
  }
}
