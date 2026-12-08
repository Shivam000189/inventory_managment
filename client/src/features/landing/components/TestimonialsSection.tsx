import React, { useState } from 'react';
import { motion } from 'motion/react';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQS: FaqItem[] = [
  {
    id: 'multi-warehouse',
    question: 'Can I manage multiple warehouses and retail stores in one account?',
    answer:
      'Yes. StockRoom lets you track live stock, reorder levels, Stock In / Stock Out, adjustments, movement audit history, and inter-warehouse transfers across all your locations from one unified dashboard.',
  },
  {
    id: 'pos-billing',
    question: 'Does the POS billing counter support split payments and GST invoices?',
    answer:
      'Yes. Cashiers can scan or search items, accept split payments across Cash, UPI, Card, and Customer Credit, print thermal or A4 GST-ready invoices, and manage shift open/close cash reconciliation.',
  },
  {
    id: 'bulk-import',
    question: 'How fast can I import my existing product catalog?',
    answer:
      'You can bulk-import SKUs, barcodes, HSN/GST rates, and categories in minutes directly from Excel spreadsheets or supplier PDFs.',
  },
  {
    id: 'rbac',
    question: 'Can I control what my managers and cashiers can access?',
    answer:
      'Absolutely. StockRoom provides separate role-based logins for Owners, Managers, and Cashiers with permission-controlled menus, plus a Super Admin portal for provisioning and managing businesses.',
  },
  {
    id: 'purchasing-returns',
    question: 'How do Purchase Orders, GRNs, and returns work?',
    answer:
      'You can create Purchase Orders from your supplier directory, receive full or partial deliveries (GRN), track supplier and customer dues, and handle both sales and purchase returns seamlessly.',
  },
];

export function TestimonialsSection() {
  const [openId, setOpenId] = useState<string | null>(null);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="faq"
      aria-label="Frequently Asked Questions"
      className="bg-[#F7F7F8] py-20 sm:py-28 px-4 sm:px-6 overflow-hidden"
    >
      <div className="max-w-[1120px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-start">
        {/* Left Info */}
        <div className="lg:col-span-5">
          <span className="paylance-section-badge inline-block rounded-full px-4 py-1 text-[11.5px] font-medium text-[#1F2430]">
            FAQ
          </span>

          <h2
            className="mt-4 text-[34px] sm:text-[42px] font-semibold tracking-[-0.025em] leading-[1.14] text-[#0B0F1A]"
            style={{ textWrap: 'balance' }}
          >
            Questions?
            <br />
            We&apos;ve Got Answers
          </h2>

          <p className="mt-4 text-[14.5px] leading-[1.65] text-[#6B7280] max-w-[360px]">
            Everything you need to know about StockRoom—from POS billing and multi-warehouse tracking to GST invoices and team access.
          </p>
        </div>

        {/* Right FAQ Accordion */}
        <div className="lg:col-span-7 space-y-3">
          {FAQS.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-[20px] bg-white border border-[#E8EAEF] shadow-[0_4px_18px_rgba(15,23,42,0.03)] transition-colors duration-200 hover:border-[#D4D9E2]"
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-4.5 flex items-center justify-between gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0057ff] rounded-[20px]"
                >
                  <span className="text-[14.5px] sm:text-[15.5px] font-medium text-[#111827] leading-snug">
                    {item.question}
                  </span>

                  {/* Smooth morphing + / - circle icon */}
                  <span
                    className={`relative w-6 h-6 rounded-full border-[1.5px] border-[#111827] flex items-center justify-center shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                    aria-hidden="true"
                  >
                    {/* Horizontal bar (always visible) */}
                    <span className="w-2.5 h-[1.6px] bg-[#111827] rounded-full" />
                    {/* Vertical bar (collapses smoothly into horizontal bar when open) */}
                    <span
                      className={`absolute w-[1.6px] h-2.5 bg-[#111827] rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'scale-y-0 opacity-0' : 'scale-y-100 opacity-100'
                      }`}
                    />
                  </span>
                </button>

                {/* Smooth Mounted Motion Accordion */}
                <motion.div
                  initial={false}
                  animate={{
                    height: isOpen ? 'auto' : 0,
                    opacity: isOpen ? 1 : 0,
                  }}
                  transition={{
                    height: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
                    opacity: { duration: 0.24, ease: 'easeOut' },
                  }}
                  className="overflow-hidden"
                >
                  <div className="px-6 pb-5 pt-0.5 text-[13.5px] sm:text-[14px] leading-[1.65] text-[#6B7280]">
                    {item.answer}
                  </div>
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
