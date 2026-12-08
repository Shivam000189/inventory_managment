import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import '../landing.css';

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalPageLayoutProps {
  badge: string;
  title: string;
  subtitle: string;
  lastUpdated: string;
  sections: LegalSection[];
  onSignIn?: () => void;
  onSignUp?: () => void;
}

export function LegalPageLayout({
  badge,
  title,
  subtitle,
  lastUpdated,
  sections,
  onSignIn,
  onSignUp,
}: LegalPageLayoutProps) {
  const handleGetStarted = () => {
    if (onSignUp) {
      onSignUp();
    } else if (onSignIn) {
      onSignIn();
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [title]);

  return (
    <div className="paylance-landing min-h-screen bg-white text-[#0B0F1A] font-sans flex flex-col">
      <Navbar onOpenGetStarted={handleGetStarted} onSignIn={onSignIn} />

      <main className="flex-1">
        {/* Atmospheric Header */}
        <section className="paylance-hero-bg pt-32 sm:pt-36 pb-12 sm:pb-16 px-4 sm:px-6 border-b border-slate-100">
          <div className="max-w-[820px] mx-auto">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-[13.5px] font-medium text-[#4B5563] hover:text-[#0057ff] transition-colors mb-6"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </Link>

            <div className="flex flex-wrap items-center gap-3 mb-4">
              <span className="paylance-section-badge inline-flex items-center px-3.5 py-1 rounded-full text-[12px] font-semibold tracking-wide text-[#0057ff]">
                {badge}
              </span>
              <span className="text-[12.5px] text-[#6B7280]">
                Last updated: {lastUpdated}
              </span>
            </div>

            <h1 className="text-[32px] sm:text-[42px] font-bold tracking-[-0.03em] text-[#0B0F1A] leading-[1.15]">
              {title}
            </h1>
            <p className="mt-4 text-[16px] sm:text-[17px] leading-[1.65] text-[#4B5563] max-w-[660px]">
              {subtitle}
            </p>
          </div>
        </section>

        {/* Document Body */}
        <section className="py-12 sm:py-16 px-4 sm:px-6">
          <div className="max-w-[820px] mx-auto space-y-10">
            {sections.map((section, idx) => (
              <article
                key={section.id}
                id={section.id}
                className="scroll-mt-28 pb-8 border-b border-slate-100 last:border-b-0 last:pb-0"
              >
                <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#0B0F1A] mb-3.5">
                  {idx + 1}. {section.title}
                </h2>
                <div className="space-y-3.5 text-[15px] leading-[1.75] text-[#4B5563]">
                  {section.paragraphs.map((paragraph, pIdx) => (
                    <p key={pIdx}>{paragraph}</p>
                  ))}
                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-2 pt-1 text-[#4B5563]">
                      {section.bullets.map((item, bIdx) => (
                        <li key={bIdx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            ))}

            {/* Contact Card */}
            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-6 sm:p-8">
              <h3 className="text-[17px] font-semibold text-[#0B0F1A]">
                Questions about this policy?
              </h3>
              <p className="mt-2 text-[14.5px] leading-[1.65] text-[#4B5563]">
                If you have any questions, requests, or concerns regarding this document or how StockRoom handles your business data, please contact us at{' '}
                <a
                  href="mailto:info@aflix.co.in"
                  className="font-medium text-[#0057ff] hover:underline"
                >
                  info@aflix.co.in
                </a>{' '}
                or visit{' '}
                <a
                  href="https://aflix.co.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#0057ff] hover:underline"
                >
                  aflix.co.in
                </a>
                .
              </p>
            </div>
          </div>
        </section>
      </main>

      <Footer onOpenGetStarted={handleGetStarted} />
    </div>
  );
}
