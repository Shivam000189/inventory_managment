import React from 'react';
import { StepSignUpIcon, StepWalletIcon, StepTrackingIcon } from './Icons';

const STEPS = [
  {
    number: '01',
    icon: <StepSignUpIcon />,
    title: 'Add Your Products',
    description:
      'Import your SKU catalog in 2 minutes with CSV upload or instant barcode scanning.',
  },
  {
    number: '02',
    icon: <StepWalletIcon />,
    title: 'Connect Warehouses',
    description:
      'Sync your warehouses, sales channels, and suppliers in one click for live stock updates.',
  },
  {
    number: '03',
    icon: <StepTrackingIcon />,
    title: 'Track & Automate Reorders',
    description:
      'Get a clear view of all your inventory in one smart dashboard with automatic reorder alerts.',
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="relative bg-white py-16 sm:py-24 px-4 sm:px-6 overflow-hidden"
    >
      {/* Flowing Translucent Silk Ribbon Background */}
      <svg
        viewBox="0 0 1440 440"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none select-none absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-[380px] opacity-75"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="howWaveGrad" x1="0" y1="80" x2="1440" y2="360" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D7E6FD" stopOpacity="0.55" />
            <stop offset="35%" stopColor="#EDF3FE" stopOpacity="0.35" />
            <stop offset="70%" stopColor="#F1F5FD" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#DCEAFF" stopOpacity="0.5" />
          </linearGradient>
        </defs>
        <path
          d="M-60 220 C 140 80, 320 60, 560 210 C 780 345, 1100 380, 1500 220 L 1500 350 C 1140 430, 820 400, 540 290 C 290 190, 120 260, -60 360 Z"
          fill="url(#howWaveGrad)"
        />
        <path
          d="M-60 230 C 160 95, 340 75, 560 215 C 790 360, 1120 380, 1500 230"
          stroke="#CBDDFC"
          strokeWidth="1.5"
          strokeOpacity="0.55"
        />
      </svg>

      <div className="relative z-10 max-w-[1060px] mx-auto">
        {/* Section Header */}
        <div className="text-center">
          <span className="paylance-section-badge inline-block rounded-full px-4 py-1 text-[11px] font-semibold tracking-[0.04em] uppercase text-[#1F2430]">
            HOW IT WORKS
          </span>
          <h2
            className="mt-4 text-[32px] sm:text-[42px] font-semibold tracking-[-0.025em] leading-[1.15] text-[#0B0F1A]"
            style={{ textWrap: 'balance' }}
          >
            Manage Inventory In
            <br />
            Just A Few Steps
          </h2>
        </div>

        {/* Unified 3-Step Card */}
        <div className="mt-12 sm:mt-14 rounded-[26px] bg-white/95 backdrop-blur-sm border border-[#E8EBF0] shadow-[0_12px_40px_rgba(15,23,42,0.04)] px-6 sm:px-10 py-9 sm:py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#ECEEF2]">
            {STEPS.map((step, index) => (
              <div
                key={step.number}
                className={`${
                  index === 0
                    ? 'pb-8 md:pb-0 md:pr-8'
                    : index === 1
                      ? 'py-8 md:py-0 md:px-9'
                      : 'pt-8 md:pt-0 md:pl-9'
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-[#EFF4FF] border border-[#DCE7FF] inline-flex items-center justify-center shrink-0">
                    {step.icon}
                  </div>
                  <span className="block text-[44px] font-medium leading-none tracking-[-0.04em] text-[#EAECEF] select-none tabular-nums">
                    {step.number}
                  </span>
                </div>

                <h3 className="mt-6 text-[18.5px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-[13.5px] leading-[1.6] text-[#6B7280]">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
