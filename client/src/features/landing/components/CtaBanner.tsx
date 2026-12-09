import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { apiClient } from '../../../api/client';

interface CtaBannerProps {
  onOpenGetStarted?: (plan?: string, email?: string) => void;
}

export function CtaBanner(_props: CtaBannerProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await apiClient.post('/public/leads', { email: trimmed, source: 'cta_banner' });
      setSubmitted(true);
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit demo request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white py-16 sm:py-24 px-4 sm:px-6">
      <div className="max-w-[1060px] mx-auto">
        <div className="paylance-cta-banner relative rounded-[26px] overflow-hidden px-6 py-16 sm:py-24 text-center shadow-[0_20px_50px_rgba(0,87,255,0.08)]">
          {/* Subtle Diagonal Luminous Sheen matching design */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-75"
            style={{
              background:
                'radial-gradient(ellipse 64% 55% at 50% 0%, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.35) 54%, rgba(255,255,255,0) 100%)',
            }}
          />

          <div className="relative z-10 max-w-[660px] mx-auto">
            <h2
              className="text-[28px] sm:text-[40px] lg:text-[44px] font-semibold tracking-[-0.025em] leading-[1.18] text-[#0B0F1A]"
              style={{ textWrap: 'balance' }}
            >
              Experience Effortless Stock Control And
              <br />
              Smarter Inventory Decisions.
            </h2>

            <form onSubmit={handleSubmit} noValidate className="mt-8 max-w-[465px] mx-auto">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-2 sm:bg-white/80 sm:backdrop-blur-md sm:rounded-full sm:p-1.5 sm:pl-6 sm:border sm:border-white/90 sm:shadow-[0_14px_34px_rgba(0,68,221,0.14)] sm:focus-within:ring-2 sm:focus-within:ring-[#0057ff]/35">
                <label htmlFor="cta-email" className="sr-only">
                  Your email address
                </label>
                <div className="bg-white/85 backdrop-blur-md rounded-full px-5 py-3 border border-white/90 shadow-[0_14px_34px_rgba(0,68,221,0.14)] focus-within:ring-2 focus-within:ring-[#0057ff]/35 sm:contents">
                  <input
                    id="cta-email"
                    type="email"
                    aria-label="Your email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                      if (submitted) setSubmitted(false);
                    }}
                    placeholder="Your email address"
                    className="w-full min-w-0 text-[14px]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="paylance-btn-dark inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 sm:py-2.5 text-[13px] font-medium text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70 shadow-[0_14px_34px_rgba(0,68,221,0.18)] sm:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0057ff]"
                >
                  {submitted ? (
                    <>
                      <span className="w-[22px] h-[22px] rounded-full bg-[#0057ff] flex items-center justify-center">
                        <Check className="w-3 h-3 text-white" />
                      </span>
                      <span>Demo Requested</span>
                    </>
                  ) : (
                    <span>{submitting ? 'Sending...' : 'Demo Request'}</span>
                  )}
                </button>
              </div>
              {error && (
                <p className="mt-2.5 text-[12.5px] font-medium text-white drop-shadow-xs">
                  {error}
                </p>
              )}
              {submitted && !error && (
                <p className="mt-2.5 text-[12.5px] font-medium text-white drop-shadow-xs">
                  Thanks! Your demo request has been received. Our team will reach out shortly.
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
