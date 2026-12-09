import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check } from 'lucide-react';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseDirectEnabled } from '../../../api/supabaseClient';

interface PricingSectionProps {
  onSelectPlan: (planName: string) => void;
}

type BillingCycle = 'monthly' | '3months' | '6months' | 'yearly';

const DESKTOP_BILLING_OPTIONS: {
  id: BillingCycle;
  label: string;
  discountBadge?: string;
}[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: '3months', label: '3 Months', discountBadge: '10% OFF' },
  { id: '6months', label: '6 Months', discountBadge: '20% OFF' },
];

const MOBILE_BILLING_OPTIONS: {
  id: BillingCycle;
  label: string;
  discountBadge?: string;
}[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly', discountBadge: '20% OFF' },
];

interface Plan {
  name: string;
  subtitle: string;
  featured: boolean;
  ctaLabel: string;
  pricing: Record<
    BillingCycle,
    {
      monthly: string;
      totalLabel: string;
      strikePrice?: string;
    }
  >;
  features: string[];
}

const PLANS: Plan[] = [
  {
    name: 'Starter',
    subtitle: 'Ideal for small businesses and single-warehouse teams.',
    featured: false,
    ctaLabel: 'Get Starter',
    pricing: {
      monthly: {
        monthly: '₹299',
        totalLabel: 'Monthly total: ₹299 / month',
      },
      '3months': {
        monthly: '₹269.10',
        strikePrice: '₹299',
        totalLabel: '3-month total: ₹807.30 (10% OFF)',
      },
      '6months': {
        monthly: '₹239.20',
        strikePrice: '₹299',
        totalLabel: '6-month total: ₹1,435.20 (20% OFF)',
      },
      yearly: {
        monthly: '₹239.20',
        strikePrice: '₹299',
        totalLabel: 'Yearly total: ₹2,870.40 (20% OFF)',
      },
    },
    features: [
      'Up to 2,500 active SKUs',
      '1 warehouse location',
      'Barcode & QR scanning',
      'Shopify & WooCommerce sync',
      'Low-stock email alerts',
    ],
  },
  {
    name: 'Growth',
    subtitle: 'Complete automation for growing multi-channel businesses.',
    featured: true,
    ctaLabel: 'Get Growth',
    pricing: {
      monthly: {
        monthly: '₹349',
        totalLabel: 'Monthly total: ₹349 / month',
      },
      '3months': {
        monthly: '₹314.10',
        strikePrice: '₹349',
        totalLabel: '3-month total: ₹942.30 (10% OFF)',
      },
      '6months': {
        monthly: '₹279.20',
        strikePrice: '₹349',
        totalLabel: '6-month total: ₹1,675.20 (20% OFF)',
      },
      yearly: {
        monthly: '₹279.20',
        strikePrice: '₹349',
        totalLabel: 'Yearly total: ₹3,350.40 (20% OFF)',
      },
    },
    features: [
      'Up to 25,000 active SKUs',
      'Up to 5 warehouse locations',
      'Automated purchase orders',
      'AI demand forecasting',
      'Batch / Lot tracking',
      'Priority support',
    ],
  },
  {
    name: 'Enterprise',
    subtitle: 'Advanced inventory control for large-scale businesses.',
    featured: false,
    ctaLabel: 'Get Enterprise',
    pricing: {
      monthly: {
        monthly: '₹399',
        totalLabel: 'Monthly total: ₹399 / month',
      },
      '3months': {
        monthly: '₹359.10',
        strikePrice: '₹399',
        totalLabel: '3-month total: ₹1,077.30 (10% OFF)',
      },
      '6months': {
        monthly: '₹319.20',
        strikePrice: '₹399',
        totalLabel: '6-month total: ₹1,915.20 (20% OFF)',
      },
      yearly: {
        monthly: '₹319.20',
        strikePrice: '₹399',
        totalLabel: 'Yearly total: ₹3,830.40 (20% OFF)',
      },
    },
    features: [
      'Unlimited SKUs',
      'Unlimited warehouses',
      'Custom ERP integrations',
      'RFID hardware integration',
      'Custom SLA',
      'Dedicated account manager',
    ],
  },
];

interface PublicPlanRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  currency: string;
  highlights: string[];
  isPopular: boolean;
}

function formatCurrency(amount: number, currency: string): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency || 'INR'} ${isWhole ? Math.round(amount) : amount.toFixed(2)}`;
  }
}

function mapPublicPlanToCard(plan: PublicPlanRecord): Plan {
  const baseMonthly = Number(plan.monthlyPrice || 0);
  const currency = plan.currency || 'INR';
  const threeMoMonthly = baseMonthly * 0.9;
  const threeMoTotal = threeMoMonthly * 3;
  const sixMoMonthly = baseMonthly * 0.8;
  const sixMoTotal = sixMoMonthly * 6;
  const yearlyTotal = Number(plan.yearlyPrice || 0) > 0 ? Number(plan.yearlyPrice) : baseMonthly * 12 * 0.8;
  const yearlyMonthly = yearlyTotal / 12;
  const yearlyDiscountPct =
    baseMonthly > 0 && yearlyMonthly < baseMonthly
      ? Math.round((1 - yearlyMonthly / baseMonthly) * 100)
      : 0;
  const baseFormatted = formatCurrency(baseMonthly, currency);

  return {
    name: plan.name,
    subtitle: plan.description || 'Flexible inventory management plan.',
    featured: Boolean(plan.isPopular),
    ctaLabel: `Get ${plan.name}`,
    pricing: {
      monthly: {
        monthly: baseFormatted,
        totalLabel: `Monthly total: ${baseFormatted} / month`,
      },
      '3months': {
        monthly: formatCurrency(threeMoMonthly, currency),
        strikePrice: baseFormatted,
        totalLabel: `3-month total: ${formatCurrency(threeMoTotal, currency)} (10% OFF)`,
      },
      '6months': {
        monthly: formatCurrency(sixMoMonthly, currency),
        strikePrice: baseFormatted,
        totalLabel: `6-month total: ${formatCurrency(sixMoTotal, currency)} (20% OFF)`,
      },
      yearly: {
        monthly: formatCurrency(yearlyMonthly, currency),
        strikePrice: yearlyMonthly < baseMonthly ? baseFormatted : undefined,
        totalLabel: `Yearly total: ${formatCurrency(yearlyTotal, currency)}${yearlyDiscountPct > 0 ? ` (${yearlyDiscountPct}% OFF)` : ''}`,
      },
    },
    features: Array.isArray(plan.highlights) ? plan.highlights : [],
  };
}

export function PricingSection({ onSelectPlan }: PricingSectionProps) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [plans, setPlans] = useState<Plan[]>(PLANS);

  useEffect(() => {
    let active = true;
    const apiBase = import.meta.env.VITE_API_URL || '/api';
    const url = isSupabaseDirectEnabled
      ? `${SUPABASE_URL}/functions/v1/admin/public/plans`
      : `${apiBase}/public/plans`;
    const headers: Record<string, string> = isSupabaseDirectEnabled && SUPABASE_ANON_KEY
      ? { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }
      : {};

    fetch(url, { cache: 'no-store', headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        const rawPlans: unknown = json?.data?.plans ?? json?.plans;
        if (Array.isArray(rawPlans) && rawPlans.length > 0) {
          setPlans(rawPlans.slice(0, 3).map((p) => mapPublicPlanToCard(p as PublicPlanRecord)));
        }
      })
      .catch(() => {
        // Keep default fallback plans if API is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section id="pricing" className="bg-white py-16 sm:py-24 px-4 sm:px-6">
      <div className="max-w-[1080px] mx-auto">
        {/* Section Header */}
        <div className="text-center">
          <span className="paylance-section-badge inline-block rounded-full px-4 py-1 text-[11.5px] font-medium text-[#1F2430]">
            Pricing
          </span>
          <h2
            className="mt-4 text-[32px] sm:text-[42px] font-semibold tracking-[-0.025em] leading-[1.15] text-[#0B0F1A]"
            style={{ textWrap: 'balance' }}
          >
            Plans &amp; Pricing
          </h2>
          <p className="mt-3 text-[15px] sm:text-[16px] text-[#5C6470]">
            Choose the right plan to manage your inventory.
          </p>

          {/* Billing Cycle Toggle (Mobile: Monthly / Yearly only) */}
          <div className="mt-7 inline-flex sm:hidden items-center justify-center gap-1 rounded-full bg-[#F3F6FB] border border-[#E5EAF2] p-1">
            {MOBILE_BILLING_OPTIONS.map((opt) => {
              const isActive = billingCycle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBillingCycle(opt.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                    isActive ? 'text-white' : 'text-[#4B5563] hover:text-[#0B0F1A]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="billingCyclePillMobile"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-[#0B0F1A] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                  {opt.discountBadge && (
                    <span
                      className={`relative z-10 px-2 py-0.5 rounded-full text-[10px] font-semibold leading-none transition-colors duration-200 ${
                        isActive
                          ? 'bg-[#0057ff] text-white'
                          : 'bg-[#E0ECFF] text-[#0057ff]'
                      }`}
                    >
                      {opt.discountBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Billing Cycle Toggle (Desktop: Monthly / 3 Months / 6 Months) */}
          <div className="mt-7 hidden sm:inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F3F6FB] border border-[#E5EAF2] p-1.5">
            {DESKTOP_BILLING_OPTIONS.map((opt) => {
              const isActive = billingCycle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBillingCycle(opt.id)}
                  className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap ${
                    isActive ? 'text-white' : 'text-[#4B5563] hover:text-[#0B0F1A]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="billingCyclePill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-[#0B0F1A] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                  {opt.discountBadge && (
                    <span
                      className={`relative z-10 px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors duration-200 ${
                        isActive
                          ? 'bg-[#0057ff] text-white'
                          : 'bg-[#E0ECFF] text-[#0057ff]'
                      }`}
                    >
                      {opt.discountBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 Pricing Cards */}
        <div className="mt-10 sm:mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const activePrice = plan.pricing[billingCycle];
            return (
              <div
                key={plan.name}
                className={`rounded-[22px] p-7 sm:p-8 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 ${
                  plan.featured
                    ? 'paylance-pro-card text-white'
                    : 'bg-white border border-[#E5E8EE] text-[#0B0F1A] shadow-[0_6px_26px_rgba(15,23,42,0.03)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-[19px] font-semibold tracking-[-0.015em] ${
                        plan.featured ? 'text-white' : 'text-[#0B0F1A]'
                      }`}
                    >
                      {plan.name}
                    </h3>
                    {plan.featured && (
                      <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/25 text-[11px] font-semibold text-white">
                        Popular
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-1.5 text-[13px] leading-[1.5] ${
                      plan.featured ? 'text-white/85' : 'text-[#6B7280]'
                    }`}
                  >
                    {plan.subtitle}
                  </p>

                  {/* Price */}
                  <div className="mt-6 min-h-[66px]">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={billingCycle}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div className="flex items-baseline gap-2">
                          <span
                            className={`text-[40px] sm:text-[42px] font-semibold tracking-[-0.03em] leading-none tabular-nums ${
                              plan.featured ? 'text-white' : 'text-[#0B0F1A]'
                            }`}
                          >
                            {activePrice.monthly}
                          </span>
                          <span
                            className={`text-[13px] ${
                              plan.featured ? 'text-white/85' : 'text-[#6B7280]'
                            }`}
                          >
                            / month
                          </span>
                          {activePrice.strikePrice && (
                            <span
                              className={`text-[13px] line-through tabular-nums ${
                                plan.featured ? 'text-white/60' : 'text-[#9CA3AF]'
                              }`}
                            >
                              {activePrice.strikePrice}
                            </span>
                          )}
                        </div>
                        <p
                          className={`mt-2 text-[12px] font-medium tabular-nums ${
                            plan.featured ? 'text-white/85' : 'text-[#5C6470]'
                          }`}
                        >
                          {activePrice.totalLabel}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Subtle Gradient Hairline Divider */}
                  <div
                    className={`my-6 h-px w-full ${
                      plan.featured
                        ? 'bg-gradient-to-r from-transparent via-white/40 to-transparent'
                        : 'bg-gradient-to-r from-transparent via-[#94A3B8]/45 to-transparent'
                    }`}
                  />

                  {/* Features List */}
                  <ul className="space-y-3.5">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-3 text-[13.5px]">
                        <span
                          className={`w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 ${
                            plan.featured
                              ? 'bg-white text-[#1456F0]'
                              : 'bg-[#E8F0FE] text-[#0057ff]'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[2.7]" />
                        </span>
                        <span className={plan.featured ? 'text-white/95' : 'text-[#374151]'}>
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* CTA Button */}
                <div className="mt-10 pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectPlan(`${plan.name} Plan`)}
                    className={`w-full rounded-full py-3.5 px-5 text-[13.5px] font-medium whitespace-nowrap cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff] focus-visible:ring-offset-2 ${
                      plan.featured
                        ? 'bg-white text-[#0B0F1A] shadow-[0_10px_24px_rgba(0,40,140,0.18)] hover:bg-slate-50'
                        : 'paylance-btn-dark text-white'
                    }`}
                  >
                    {plan.ctaLabel}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
