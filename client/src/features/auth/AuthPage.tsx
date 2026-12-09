import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Box,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  ShoppingCart,
  User,
} from 'lucide-react';
import { authApi } from '../../api/authApi';
import './AuthPage.css';

export interface AuthPageProps {
  onAuthenticated: (session: any) => void;
  onBackToHome?: () => void;
}

const DEMO_ACCOUNTS = [
  {
    id: 'pharmacy',
    label: 'Pharmacy Demo',
    email: String(import.meta.env.VITE_DEMO_PHARMACY_EMAIL || '').trim(),
    password: String(import.meta.env.VITE_DEMO_PHARMACY_PASSWORD || ''),
  },
  {
    id: 'business',
    label: 'Business Demo',
    email: String(import.meta.env.VITE_DEMO_BUSINESS_EMAIL || '').trim(),
    password: String(import.meta.env.VITE_DEMO_BUSINESS_PASSWORD || ''),
  },
  {
    id: 'super-admin',
    label: 'Super Admin Demo',
    email: String(import.meta.env.VITE_DEMO_SUPER_ADMIN_EMAIL || '').trim(),
    password: String(import.meta.env.VITE_DEMO_SUPER_ADMIN_PASSWORD || ''),
  },
].filter((demo) => Boolean(demo.email && demo.password));

export default function AuthPage({ onAuthenticated, onBackToHome }: AuthPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotNotice, setForgotNotice] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const performLogin = async (rawEmail: string, rawPassword: string) => {
    if (submitting) return;
    const normalizedEmail = rawEmail.trim().toLowerCase();
    if (!normalizedEmail || !rawPassword) {
      setError('Please enter your email and password.');
      return;
    }
    setSubmitting(true);
    setError('');
    setForgotNotice(false);
    try {
      const session = await authApi.login({ email: normalizedEmail, password: rawPassword });
      setPassword('');
      onAuthenticated({ user: session.user, business: session.business });
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Unable to sign in. Please verify your credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await performLogin(email, password);
  };

  const handleDemoLogin = async (demo: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(demo.email);
    setPassword(demo.password);
    await performLogin(demo.email, demo.password);
  };

  return (
    <main className="stockroom-auth-page relative min-h-screen w-full flex items-center justify-center px-5 py-14 sm:px-8 lg:px-14 overflow-hidden">
      {/* Subtle Top-Left Back to Home */}
      {onBackToHome && (
        <button
          type="button"
          onClick={onBackToHome}
          className="absolute top-5 left-5 sm:top-7 sm:left-8 z-20 inline-flex items-center gap-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 backdrop-blur-xs px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </button>
      )}

      {/* Sweeping Translucent Blue Waves */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden" aria-hidden="true">
        <svg
          viewBox="0 0 1440 460"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-[260px] sm:h-[360px] lg:h-[420px]"
        >
          <path
            d="M0 390C240 280 460 410 760 220C1020 55 1260 25 1440 70V460H0V390Z"
            fill="rgba(255, 255, 255, 0.08)"
          />
          <path
            d="M0 430C300 320 540 440 890 280C1140 165 1310 175 1440 220V460H0V430Z"
            fill="rgba(255, 255, 255, 0.09)"
          />
        </svg>
      </div>

      <div className="relative z-10 w-full max-w-[1060px] grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-12">
        {/* Left Side: StockRoom Brand, Headline & 3 Feature Highlights */}
        <div className="hidden lg:block lg:col-span-6 text-white space-y-6 text-center lg:text-left">
          <div className="inline-flex items-center gap-3">
            <Box className="w-8 h-8 text-white stroke-[2]" aria-hidden="true" />
            <span className="text-[26px] font-bold tracking-[-0.02em] text-white">
              StockRoom
            </span>
          </div>

          <div className="space-y-4">
            <h1 className="text-[38px] sm:text-[46px] font-bold tracking-[-0.03em] leading-[1.1] text-white">
              Manage Your Inventory
              <br />
              Smarter
            </h1>
            <p className="text-[15px] sm:text-[16px] leading-[1.68] text-white/85 max-w-[460px] mx-auto lg:mx-0">
              A complete inventory management system to track stock, purchases, sales, and returns in real time — all in one place.
            </p>
          </div>

          {/* 3-Item Feature Row */}
          <div className="pt-2 flex items-center justify-center lg:justify-start gap-6 sm:gap-8">
            <div className="flex flex-col items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 backdrop-blur-xs flex items-center justify-center">
                <Layers className="w-5 h-5 text-white" />
              </span>
              <span className="text-[12.5px] font-medium text-white/95 whitespace-nowrap">
                Track Stock
              </span>
            </div>

            <span className="h-11 w-px bg-white/25" aria-hidden="true" />

            <div className="flex flex-col items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 backdrop-blur-xs flex items-center justify-center">
                <ShoppingCart className="w-5 h-5 text-white" />
              </span>
              <span className="text-[12.5px] font-medium text-white/95 whitespace-nowrap">
                Manage Sales
              </span>
            </div>

            <span className="h-11 w-px bg-white/25" aria-hidden="true" />

            <div className="flex flex-col items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 backdrop-blur-xs flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-white" />
              </span>
              <span className="text-[12.5px] font-medium text-white/95 whitespace-nowrap">
                Reports &amp; Insights
              </span>
            </div>
          </div>
        </div>

        {/* Right Side: Tall Floating White Login Card */}
        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <div
            role="region"
            aria-label="Sign in card"
            className="w-full max-w-[430px] bg-white rounded-[28px] px-7 py-11 sm:px-10 sm:py-14 shadow-[0_30px_75px_rgba(0,26,94,0.26)]"
          >
            <div className="text-center mb-8">
              <h2 className="text-[28px] sm:text-[30px] font-bold tracking-[-0.025em] text-[#0B0F1A]">
                Welcome Back
              </h2>
              <p className="mt-2 text-[14px] text-[#6B7280]">
                Sign in to your StockRoom account
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-[13.5px] text-red-700"
              >
                {error}
              </div>
            )}

            {forgotNotice && !error && (
              <div
                role="status"
                className="mb-5 rounded-2xl bg-[#EFF4FF] border border-[#BFDBFE] px-4 py-3 text-[13.5px] text-[#1E3A8A]"
              >
                Please contact your workspace administrator or email{' '}
                <a href="mailto:info@aflix.co.in" className="font-semibold underline">
                  info@aflix.co.in
                </a>{' '}
                to reset your password.
              </div>
            )}

            <form onSubmit={submit} className="space-y-4" noValidate>
              {/* Email Pill Field */}
              <div className="stockroom-auth-field flex items-center gap-3 rounded-full border border-[#E2E8F0] bg-white px-4 h-[50px] transition-colors focus-within:border-[#0057ff] focus-within:ring-2 focus-within:ring-[#0057ff]/15">
                <label htmlFor="auth-email" className="sr-only">
                  Username
                </label>
                <User className="w-[18px] h-[18px] text-[#6B7280] shrink-0" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  autoComplete="username"
                  required
                  maxLength={254}
                  placeholder="Username"
                  aria-label="Username"
                />
              </div>

              {/* Password Pill Field */}
              <div className="stockroom-auth-field flex items-center gap-3 rounded-full border border-[#E2E8F0] bg-white px-4 h-[50px] transition-colors focus-within:border-[#0057ff] focus-within:ring-2 focus-within:ring-[#0057ff]/15">
                <label htmlFor="auth-password" className="sr-only">
                  Password
                </label>
                <Lock className="w-[18px] h-[18px] text-[#6B7280] shrink-0" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  autoComplete="current-password"
                  required
                  placeholder="Password"
                  aria-label="Password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                  className="text-[#6B7280] hover:text-[#0B0F1A] transition-colors cursor-pointer shrink-0"
                >
                  {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                </button>
              </div>

              <div className="flex justify-end pt-0.5 pb-2">
                <button
                  type="button"
                  onClick={() => setForgotNotice((prev) => !prev)}
                  className="text-[13px] font-medium text-[#0057ff] hover:text-[#0046D5] transition-colors cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-[48px] rounded-full bg-[#0057ff] hover:bg-[#0046D5] active:bg-[#003CB8] disabled:opacity-70 text-white text-[15px] font-semibold shadow-[0_12px_26px_rgba(0,87,255,0.28)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-[18px] h-[18px] animate-spin" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <span>Login</span>
                )}
              </button>
            </form>

            {/* Quick Demo Login */}
            {DEMO_ACCOUNTS.length > 0 && (
              <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#4B5563] text-center mb-3">
                  Quick Demo Login
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {DEMO_ACCOUNTS.map((demo) => (
                    <button
                      key={demo.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleDemoLogin(demo)}
                      className={`rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#EFF4FF] hover:border-[#BFDBFE] disabled:opacity-60 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        demo.id === 'super-admin' ? 'sm:col-span-2' : ''
                      }`}
                    >
                      <div className="text-[12.5px] font-semibold text-[#0B0F1A]">
                        {demo.label}
                      </div>
                      <div className="text-[11px] text-[#4B5563] truncate mt-0.5">
                        {demo.email}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
