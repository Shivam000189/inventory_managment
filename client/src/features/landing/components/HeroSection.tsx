import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  MoreHorizontal,
  Package,
  AlertTriangle,
  Truck,
  ScanBarcode,
  Play,
} from 'lucide-react';
import { ContactlessIcon, MastercardBadge } from './Icons';
import { PortraitAvatar } from './Avatars';

interface HeroSectionProps {
  onOpenGetStarted: (plan?: string, email?: string) => void;
}

type ActivityPeriod = 'Daily' | 'Weekly' | 'Monthly';
type ChartRange = 'Day' | 'Week' | 'Month' | 'Year' | 'All';

const ACTIVITY_DATA: Record<
  ActivityPeriod,
  { days: string[]; heights: number[]; amounts: string[]; defaultIndex: number }
> = {
  Daily: {
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    heights: [84, 58, 72, 52, 78],
    amounts: ['2,890 units', '1,940 units', '3,240 units', '1,680 units', '2,610 units'],
    defaultIndex: 2,
  },
  Weekly: {
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    heights: [62, 76, 86, 68, 54],
    amounts: ['8,420 units', '11,150 units', '14,680 units', '9,840 units', '7,310 units'],
    defaultIndex: 2,
  },
  Monthly: {
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    heights: [70, 82, 65, 88, 74],
    amounts: ['34,200 units', '41,850 units', '29,400 units', '46,120 units', '38,900 units'],
    defaultIndex: 3,
  },
};

const AREA_CHART_DATA: Record<
  ChartRange,
  { label: string; linePath: string; areaPath: string; dotX: number; dotY: number }
> = {
  Day: {
    label: '+1.8k',
    linePath: 'M 4 58 C 18 52, 26 62, 42 48 C 58 34, 68 42, 84 30 C 100 18, 118 46, 136 42 C 154 38, 168 24, 188 26',
    areaPath: 'M 4 58 C 18 52, 26 62, 42 48 C 58 34, 68 42, 84 30 C 100 18, 118 46, 136 42 C 154 38, 168 24, 188 26 L 188 86 L 4 86 Z',
    dotX: 84,
    dotY: 30,
  },
  Week: {
    label: '+4.9k',
    linePath: 'M 4 62 C 20 66, 30 42, 48 44 C 66 46, 74 28, 92 24 C 110 20, 126 50, 144 38 C 162 26, 174 32, 188 20',
    areaPath: 'M 4 62 C 20 66, 30 42, 48 44 C 66 46, 74 28, 92 24 C 110 20, 126 50, 144 38 C 162 26, 174 32, 188 20 L 188 86 L 4 86 Z',
    dotX: 92,
    dotY: 24,
  },
  Month: {
    label: '+10.6k',
    linePath: 'M 4 46 C 18 44, 24 62, 34 60 C 44 58, 42 36, 56 36 C 70 36, 68 38, 82 36 C 96 34, 100 10, 112 10 C 124 10, 134 58, 146 54 C 158 50, 162 24, 174 26 C 180 27, 184 22, 188 18',
    areaPath: 'M 4 46 C 18 44, 24 62, 34 60 C 44 58, 42 36, 56 36 C 70 36, 68 38, 82 36 C 96 34, 100 10, 112 10 C 124 10, 134 58, 146 54 C 158 50, 162 24, 174 26 C 180 27, 184 22, 188 18 L 188 86 L 4 86 Z',
    dotX: 78,
    dotY: 36,
  },
  Year: {
    label: '+68.4k',
    linePath: 'M 4 68 C 24 64, 34 50, 54 46 C 74 42, 86 24, 106 20 C 126 16, 140 34, 158 24 C 172 16, 180 14, 188 10',
    areaPath: 'M 4 68 C 24 64, 34 50, 54 46 C 74 42, 86 24, 106 20 C 126 16, 140 34, 158 24 C 172 16, 180 14, 188 10 L 188 86 L 4 86 Z',
    dotX: 106,
    dotY: 20,
  },
  All: {
    label: '+142k',
    linePath: 'M 4 74 C 24 70, 40 58, 62 50 C 84 42, 102 36, 122 24 C 142 12, 164 16, 188 8',
    areaPath: 'M 4 74 C 24 70, 40 58, 62 50 C 84 42, 102 36, 122 24 C 142 12, 164 16, 188 8 L 188 86 L 4 86 Z',
    dotX: 122,
    dotY: 24,
  },
};

export function HeroSection({ onOpenGetStarted }: HeroSectionProps) {
  const [activityPeriod, setActivityPeriod] = useState<ActivityPeriod>('Daily');
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(2);
  const [chartRange, setChartRange] = useState<ChartRange>('Month');

  const currentActivity = ACTIVITY_DATA[activityPeriod];
  const activeBarIdx =
    selectedDayIndex < currentActivity.days.length
      ? selectedDayIndex
      : currentActivity.defaultIndex;

  const activeChart = AREA_CHART_DATA[chartRange];

  return (
    <section id="home" className="paylance-hero-bg relative overflow-hidden">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-28 sm:pt-32 lg:pt-32 pb-14 sm:pb-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-4 items-center">
          {/* Left Column: Hero Copy & Action Buttons */}
          <div className="lg:col-span-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#EFF6FF]/90 via-white/85 to-[#E0ECFF]/90 backdrop-blur-md border border-[#BFDBFE]/80 px-3.5 py-1.5 text-[12px] font-semibold text-[#0A47C4] shadow-[0_6px_20px_rgba(0,87,255,0.10)] mb-5">
              <span className="w-2 h-2 rounded-full bg-[#0057ff] shadow-[0_0_8px_rgba(0,87,255,0.6)]" aria-hidden="true" />
              <span>Modern Solution for Your Businesses</span>
            </div>

            <h1 className="text-[32px] sm:text-[42px] lg:text-[40px] xl:text-[47px] font-semibold tracking-[-0.03em] leading-[1.13] text-[#090C14]">
              <span className="block lg:whitespace-nowrap">Track Inventory Instantly.</span>
              <span className="block lg:whitespace-nowrap">Smart, Simple, Real-Time.</span>
            </h1>
            <p className="mt-5 text-[16px] sm:text-[17.5px] xl:text-[18.5px] text-[#4C5564] leading-[1.6] max-w-[520px] mx-auto lg:mx-0">
              Monitor stock levels, automate reorders, and manage your warehouses from one simple dashboard.
            </p>

            {/* Primary Action Buttons */}
            <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-3.5">
              <button
                type="button"
                onClick={() => onOpenGetStarted('Starter Plan')}
                className="paylance-btn-dark inline-flex items-center justify-center rounded-full px-5 py-2.5 text-[13.5px] font-medium text-white whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff] focus-visible:ring-offset-2"
              >
                <span>Login</span>
              </button>

              <a
                href="#features"
                className="inline-flex items-center gap-2.5 rounded-full bg-white/95 backdrop-blur-md border border-white px-5 py-2.5 text-[13.5px] font-medium text-[#0B0F1A] shadow-[0_10px_28px_rgba(15,23,42,0.08)] hover:bg-white hover:shadow-[0_14px_32px_rgba(15,23,42,0.12)] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff] focus-visible:ring-offset-2"
              >
                <span className="w-[22px] h-[22px] rounded-full bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center">
                  <Play className="w-3 h-3 fill-current ml-0.5" />
                </span>
                <span>Website Walkthrough</span>
              </a>
            </div>

            {/* Trusted By Social Proof */}
            <div className="mt-7 flex items-center justify-center lg:justify-start gap-3.5">
              <div className="flex items-center -space-x-2.5">
                <PortraitAvatar variant="anika" className="w-9 h-9 ring-2 ring-white" />
                <PortraitAvatar variant="cody" className="w-9 h-9 ring-2 ring-white" />
                <PortraitAvatar variant="elena" className="w-9 h-9 ring-2 ring-white" />
                <PortraitAvatar variant="marcus" className="w-9 h-9 ring-2 ring-white" />
                <span className="w-9 h-9 rounded-full bg-[#EEF2F7] ring-2 ring-white flex items-center justify-center text-[11.5px] font-semibold text-[#1F2430] shrink-0">
                  +5k
                </span>
              </div>
              <div className="text-left">
                <p className="text-[13px] font-semibold text-[#0B0F1A] leading-tight">
                  Trusted by 5,000+ businesses
                </p>
                <p className="text-[12px] text-[#5C6470] leading-tight mt-0.5">
                  from retail stores to global warehouses
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Hero Interactive Device Mockup + Floating Cards */}
          <div className="lg:col-span-6 relative w-full max-w-[640px] mx-auto flex justify-center items-center pt-10 pb-2 lg:pt-14 lg:pb-0">
            {/* Left Floating Card: Spline Area Chart (+10.6k units) */}
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="hidden sm:block absolute left-2 xl:left-4 bottom-12 z-20 w-[210px] md:w-[230px] xl:w-[244px] bg-white/95 backdrop-blur-md rounded-[20px] p-4 shadow-[0_22px_54px_rgba(15,23,42,0.12)] border border-white/90"
            >
            {/* Range Tabs */}
            <div className="flex items-center justify-between gap-0.5 text-[10px] font-medium text-[#6B7280] mb-3">
              {(['Day', 'Week', 'Month', 'Year', 'All'] as ChartRange[]).map((range) => {
                const isActive = chartRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    onClick={() => setChartRange(range)}
                    className={`px-2 py-1 rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#111318] text-white shadow-xs'
                        : 'hover:text-[#0B0F1A] hover:bg-slate-100'
                    }`}
                  >
                    {range}
                  </button>
                );
              })}
            </div>

            {/* Area Chart SVG */}
            <div className="relative pt-3">
              <div className="absolute left-[22px] top-[14px] text-[13px] font-semibold text-[#0B0F1A] tracking-tight tabular-nums">
                {activeChart.label} <span className="text-[10px] font-normal text-[#6B7280]">SKU</span>
              </div>
              <svg viewBox="0 0 192 90" className="w-full h-[94px] overflow-visible" aria-label="Stock movement trend chart">
                <defs>
                  <linearGradient id="heroAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.34" />
                    <stop offset="75%" stopColor="#60A5FA" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {/* Horizontal faint gridlines */}
                <line x1="0" y1="22" x2="192" y2="22" stroke="#F1F5F9" strokeWidth="1" />
                <line x1="0" y1="54" x2="192" y2="54" stroke="#F1F5F9" strokeWidth="1" />

                <path d={activeChart.areaPath} fill="url(#heroAreaGrad)" />
                <path
                  d={activeChart.linePath}
                  fill="none"
                  stroke="#3B7DF8"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />

                {/* Vertical indicator line at active point */}
                <line
                  x1={activeChart.dotX}
                  y1={activeChart.dotY}
                  x2={activeChart.dotX}
                  y2="86"
                  stroke="#60A5FA"
                  strokeWidth="1.2"
                  strokeOpacity="0.7"
                />
                <circle
                  cx={activeChart.dotX}
                  cy={activeChart.dotY}
                  r="4.5"
                  fill="#ffffff"
                  stroke="#0057ff"
                  strokeWidth="2.2"
                />
              </svg>
              <div className="flex items-center justify-between text-[9.5px] text-[#7D8592] mt-1 px-0.5">
                {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'].map((m) => (
                  <span key={m} className={m === 'Mar' ? 'text-[#0B0F1A] font-medium' : ''}>
                    {m}
                  </span>
                ))}
              </div>
            </div>
            </motion.div>

          {/* Center iPhone Mockup */}
          <motion.div
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
            className="relative z-10 w-[276px] sm:w-[298px] xl:w-[310px] rounded-[44px] bg-[#191B21] p-[9px] shadow-[0_28px_75px_rgba(15,23,42,0.20)] border border-black/15"
          >
            <div className="rounded-[35px] bg-white pt-3 px-4 pb-3 overflow-hidden">
              {/* iOS Status Bar + Dynamic Island */}
              <div className="flex items-center justify-between px-2 mb-3">
                <div className="w-10" />
                <div className="w-[84px] h-[22px] rounded-full bg-[#111318]" />
                <div className="flex items-center gap-1 text-[#111318]">
                  <svg width="14" height="10" viewBox="0 0 14 10" fill="currentColor" aria-hidden="true">
                    <rect x="0" y="6" width="2.2" height="4" rx="0.6" />
                    <rect x="3.4" y="4" width="2.2" height="6" rx="0.6" />
                    <rect x="6.8" y="2" width="2.2" height="8" rx="0.6" />
                    <rect x="10.2" y="0" width="2.2" height="10" rx="0.6" />
                  </svg>
                  <svg width="16" height="10" viewBox="0 0 18 10" fill="none" aria-hidden="true">
                    <rect x="0.8" y="1.2" width="13.5" height="7.6" rx="2" stroke="currentColor" strokeWidth="1.2" />
                    <rect x="2.4" y="2.8" width="9.8" height="4.4" rx="1" fill="currentColor" />
                    <rect x="15.2" y="3.5" width="1.6" height="3" rx="0.6" fill="currentColor" />
                  </svg>
                </div>
              </div>

              {/* Screen App Header */}
              <div className="flex items-center justify-between mb-4">
                <span className="w-7 h-7 rounded-full border border-[#ECEEF2] flex items-center justify-center text-[#1F2430]">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </span>
                <span className="text-[13px] font-semibold text-[#0B0F1A]">Stock Flow</span>
                <span className="w-7 h-7 rounded-full border border-[#ECEEF2] flex items-center justify-center text-[#1F2430]">
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </span>
              </div>

              {/* Segmented Tabs: Daily / Weekly / Monthly */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mb-5">
                {(['Daily', 'Weekly', 'Monthly'] as ActivityPeriod[]).map((tab) => {
                  const isActive = activityPeriod === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setActivityPeriod(tab);
                        setSelectedDayIndex(ACTIVITY_DATA[tab].defaultIndex);
                      }}
                      className={`py-1.5 px-1.5 sm:px-2 rounded-full text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#111318] text-white shadow-xs'
                          : 'bg-white text-[#5C6470] border border-[#E6E9EF] hover:border-[#CBD5E1]'
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>

              {/* Interactive 5-Bar Chart */}
              <div className="relative pt-8 pb-2">
                <div className="grid grid-cols-5 gap-2.5 items-end h-[126px]">
                  {currentActivity.days.map((day, idx) => {
                    const isSelected = idx === activeBarIdx;
                    const barHeight = currentActivity.heights[idx];
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setSelectedDayIndex(idx)}
                        aria-label={`View ${day} stock movement: ${currentActivity.amounts[idx]}`}
                        className="group relative flex flex-col items-center justify-end h-full cursor-pointer focus-visible:outline-none"
                      >
                        {isSelected && (
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap">
                            <div className="bg-gradient-to-b from-[#559BFF] to-[#266CFF] text-white text-[10px] font-semibold px-2.5 py-1 rounded-[8px] shadow-[0_6px_14px_rgba(0,87,255,0.28)] tabular-nums">
                              {currentActivity.amounts[idx]}
                            </div>
                            <div className="w-2 h-2 bg-[#266CFF] rotate-45 mx-auto -mt-1 rounded-[1px]" />
                          </div>
                        )}
                        <div
                          className={`w-full rounded-[9px] transition-all duration-200 ${
                            isSelected
                              ? 'shadow-[0_8px_18px_rgba(0,87,255,0.2)]'
                              : 'bg-[#E5E7EB] group-hover:bg-[#D5D9E2]'
                          }`}
                          style={{
                            height: `${barHeight}%`,
                            background: isSelected
                              ? 'linear-gradient(180deg, #1E64FF 0%, #5897FF 62%, #D4E4FF 100%)'
                              : undefined,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-5 gap-2.5 mt-2 text-center">
                  {currentActivity.days.map((day, idx) => (
                    <span
                      key={day}
                      className={`text-[10px] ${
                        idx === activeBarIdx ? 'font-semibold text-[#0B0F1A]' : 'text-[#8C94A3]'
                      }`}
                    >
                      {day}
                    </span>
                  ))}
                </div>
              </div>

              {/* All Warehouses Section inside iPhone */}
              <div className="mt-3 pt-1">
                <p className="text-[9.5px] text-[#8C94A3]">Your warehouse overview</p>
                <p className="text-[13.5px] font-semibold text-[#0B0F1A] mt-0.5">
                  All Warehouses <span className="text-[11px] font-normal text-[#7B8494]">(2)</span>
                </p>

                <div className="mt-2.5 flex items-stretch gap-2.5">
                  {/* Small left scan icon strip */}
                  <div className="w-7 shrink-0 rounded-[10px] border border-[#ECEEF2] bg-[#FAFBFD] flex items-center justify-center text-[#8C94A3]">
                    <ScanBarcode className="w-3.5 h-3.5" />
                  </div>

                  {/* Primary Blue Warehouse Card */}
                  <div className="w-[178px] shrink-0 paylance-card-blue rounded-[13px] p-3 pb-2.5 text-white relative overflow-hidden">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-[7.5px] text-white/80">Total In Stock</p>
                        <p className="text-[13px] font-semibold tracking-tight tabular-nums text-white mt-0.5">
                          12,345 SKU
                        </p>
                      </div>
                      <ContactlessIcon className="w-3.5 h-3.5 text-white/85" />
                    </div>
                    <div className="mt-5 flex items-end justify-between">
                      <div>
                        <p className="text-[6.5px] tracking-wider uppercase text-white/80">
                          NORTH HUB &nbsp; ZONE A
                        </p>
                        <p className="text-[7.5px] tracking-[0.08em] text-white/95 font-medium mt-0.5 tabular-nums">
                          WH-1234 5678 9012
                        </p>
                      </div>
                      <MastercardBadge compact />
                    </div>
                  </div>

                  {/* Peeking Dark Warehouse Card */}
                  <div className="w-[62px] shrink-0 bg-gradient-to-b from-[#1D1F26] to-[#0B0C10] rounded-[13px] p-3 pb-2.5 text-white overflow-hidden">
                    <p className="text-[7.5px] text-white/60 whitespace-nowrap">Reserve</p>
                    <p className="text-[12.5px] font-semibold tracking-tight tabular-nums mt-0.5 whitespace-nowrap">
                      60,8
                    </p>
                    <p className="text-[6.5px] text-white/60 mt-5 whitespace-nowrap">SOUTH</p>
                    <p className="text-[7.5px] text-white/80 mt-0.5 whitespace-nowrap">WH-20</p>
                  </div>
                </div>
              </div>

              {/* iOS Home Indicator */}
              <div className="mt-4 flex justify-center">
                <div className="w-[100px] h-[4px] rounded-full bg-[#111318]/85" />
              </div>
            </div>
          </motion.div>

          {/* Right Floating Card: Inventory Summary */}
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
            className="hidden sm:block absolute right-2 xl:right-4 bottom-[120px] z-20 w-[228px] md:w-[244px] xl:w-[258px] bg-white/95 backdrop-blur-md rounded-[20px] p-4 shadow-[0_22px_54px_rgba(15,23,42,0.12)] border border-white/90"
          >
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#BAE6FD]/80 text-[#0284C7] flex items-center justify-center shrink-0">
                    <Package className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <p className="text-[11.5px] font-semibold text-[#0B0F1A] leading-tight">
                      Main Warehouse
                    </p>
                    <p className="text-[9.5px] text-[#8C94A3] mt-0.5">Active inventory</p>
                  </div>
                </div>
                <span className="text-[11.5px] font-semibold text-[#0B0F1A] tabular-nums">
                  3,450 SKU
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#DDD6FE]/80 text-[#6366F1] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <p className="text-[11.5px] font-semibold text-[#0B0F1A] leading-tight">
                      Low Stock Alerts
                    </p>
                    <p className="text-[9.5px] text-[#8C94A3] mt-0.5">18 Reorder items</p>
                  </div>
                </div>
                <span className="text-[11.5px] font-semibold text-[#0B0F1A] tabular-nums">
                  230 SKU
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full bg-[#D9F99D]/85 text-[#4D7C0F] flex items-center justify-center shrink-0">
                    <Truck className="w-3.5 h-3.5" />
                  </span>
                  <div>
                    <p className="text-[11.5px] font-semibold text-[#0B0F1A] leading-tight">
                      Incoming Orders
                    </p>
                    <p className="text-[9.5px] text-[#8C94A3] mt-0.5">18 Shipments</p>
                  </div>
                </div>
                <span className="text-[11.5px] font-semibold text-[#0B0F1A] tabular-nums">
                  230 SKU
                </span>
              </div>
            </div>
          </motion.div>
        </div>
        </div>
      </div>
    </section>
  );
}
