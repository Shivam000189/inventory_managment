import React from 'react';
import { motion, type Variants } from 'motion/react';
import {
  Box,
  ScanBarcode,
  FileText,
  Users,
  RefreshCw,
  Shield,
  Laptop,
  ExternalLink,
  ReceiptText,
  Package,
} from 'lucide-react';
import { ContactlessIcon } from './Icons';

const RECEIPT_BARS = [42, 54, 66, 78, 96];

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

const gridVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
    },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.5, ease: EASE_OUT },
  },
};

const cardHover = {
  y: -4,
  transition: { duration: 0.2, ease: EASE_OUT },
};

const cardBaseClass =
  'group rounded-[20px] border border-[#EAEEF5] bg-white p-5 flex flex-col justify-between shadow-[0_2px_14px_rgba(15,23,42,0.025)] hover:border-[#C7D9FC] hover:shadow-[0_12px_30px_rgba(15,23,42,0.06)] transition-[border-color,box-shadow]';

export function FeaturesSection() {
  return (
    <section id="features" className="relative bg-white py-16 sm:py-24 px-4 sm:px-6 overflow-hidden">
      {/* Subtle Silk Wave Ribbon on Right Background */}
      <svg
        viewBox="0 0 600 420"
        fill="none"
        className="pointer-events-none select-none absolute -right-12 top-1/2 -translate-y-1/2 w-[480px] sm:w-[620px] opacity-65"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="featRibbon1" x1="0" y1="0" x2="600" y2="420" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0ECFF" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#BFD9FF" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#DBEAFE" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        <path
          d="M-30 330 C 120 260, 220 120, 410 140 C 520 152, 570 210, 630 170 L 630 290 C 520 350, 390 250, 240 310 C 110 362, 30 400, -30 390 Z"
          fill="url(#featRibbon1)"
        />
        <path
          d="M-10 310 C 140 240, 240 90, 430 120 C 540 138, 585 185, 630 155"
          stroke="#C7DDFE"
          strokeWidth="1.5"
          strokeOpacity="0.55"
        />
      </svg>

      <div className="relative z-10 max-w-[1220px] mx-auto">
        {/* Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: EASE_OUT }}
          className="text-center"
        >
          <span className="paylance-section-badge inline-block rounded-full px-4 py-1 text-[11.5px] font-medium text-[#1F2430]">
            Features
          </span>
          <h2
            className="mt-4 text-[32px] sm:text-[42px] font-semibold tracking-[-0.025em] leading-[1.15] text-[#0B0F1A]"
            style={{ textWrap: 'balance' }}
          >
            Powerful Features For
            <br />
            Smarter Inventory
          </h2>
        </motion.div>

        {/* 8-Card 4x2 Grid */}
        <motion.div
          variants={gridVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
          className="mt-12 sm:mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        >
          {/* 1. POS / Billing Counter */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <motion.div
              whileHover={{ scale: 1.02 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="paylance-card-blue rounded-[16px] p-4 text-white shadow-[0_12px_26px_rgba(0,87,255,0.22)]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[12px] font-medium text-white/95">POS / Billing Counter</p>
                <ContactlessIcon className="w-4 h-4 text-white/90 shrink-0" />
              </div>
              <p className="mt-1 text-[24px] font-semibold tracking-tight tabular-nums text-white">
                ₹12,340
              </p>
              <div className="mt-3 flex items-end justify-between">
                <div>
                  <p className="text-[10px] text-white/80">Today Sales</p>
                  <p className="text-[11px] font-medium text-white/95">48 Invoices</p>
                </div>
                <span className="w-10 h-10 rounded-xl bg-white/20 border border-white/25 flex items-center justify-center">
                  <ReceiptText className="w-5 h-5 text-white" />
                </span>
              </div>
            </motion.div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                POS / Billing Counter
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Scan items, accept split payments, print GST invoices, and manage shift reconciliation.
              </p>
            </div>
          </motion.div>

          {/* 2. Inventory & Multi-Warehouse */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <div className="space-y-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                    <Box className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[#0B0F1A] truncate">Main Warehouse</p>
                    <p className="text-[11px] text-[#6B7280] tabular-nums">8,420 units</p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#15803D] text-[11px] font-semibold tabular-nums shrink-0">
                  +240
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                    <Box className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-[#0B0F1A] truncate">Store Warehouse</p>
                    <p className="text-[11px] text-[#6B7280] tabular-nums">3,925 units</p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#15803D] text-[11px] font-semibold tabular-nums shrink-0">
                  +120
                </span>
              </div>
            </div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                Inventory &amp; Multi-Warehouse
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Track live stock, stock in/out, adjustments, and transfers across warehouses.
              </p>
            </div>
          </motion.div>

          {/* 3. Products & Bulk Import */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <div className="flex items-center justify-between gap-3 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                  <ScanBarcode className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#0B0F1A] truncate">SKU-10024</p>
                  <p className="text-[11px] text-[#6B7280]">HSN: 3004</p>
                </div>
              </div>
              <span className="w-11 h-11 rounded-xl bg-[#DBEAFE]/70 text-[#60A5FA] flex items-center justify-center shrink-0">
                <Package className="w-6 h-6" />
              </span>
            </div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                Products &amp; Bulk Import
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Manage SKUs, barcodes, HSN/GST rates, categories, and bulk-import from Excel or supplier PDFs.
              </p>
            </div>
          </motion.div>

          {/* 4. Purchasing & Suppliers */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <div className="flex items-center justify-between gap-2 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#0B0F1A] truncate">PO #8841</p>
                  <p className="text-[11px] text-[#6B7280] truncate">Supplier: Medico Pvt. Ltd.</p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#15803D] text-[11px] font-semibold shrink-0">
                Received
              </span>
            </div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                Purchasing &amp; Suppliers
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Maintain suppliers, create POs, receive deliveries (GRN), and track supplier dues.
              </p>
            </div>
          </motion.div>

          {/* 5. Sales, Customers & Returns */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <div className="flex items-center justify-between gap-2 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#0B0F1A] truncate">142 Customers</p>
                  <p className="text-[11px] text-[#6B7280] tabular-nums">Credit: ₹1,24,000</p>
                </div>
              </div>
              <span className="w-9 h-9 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                <RefreshCw className="w-4 h-4 transition-transform duration-500 ease-out group-hover:rotate-180" />
              </span>
            </div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                Sales, Customers &amp; Returns
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Handle POS sales, sales orders, customer credit/dues, and sales &amp; purchase returns.
              </p>
            </div>
          </motion.div>

          {/* 6. Payments & Reports */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <div className="flex items-end justify-between gap-3 py-2">
              <div>
                <p className="text-[11px] text-[#6B7280]">Total Receipts</p>
                <p className="text-[20px] font-semibold text-[#0B0F1A] tracking-tight tabular-nums mt-0.5">
                  ₹5,47,240
                </p>
              </div>
              <div className="w-[96px] h-[54px] grid grid-cols-5 gap-1 items-end shrink-0">
                {RECEIPT_BARS.map((height, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.45, delay: 0.15 + idx * 0.07, ease: EASE_OUT }}
                    className="w-full rounded-t-[4px] origin-bottom"
                    style={{
                      height: `${height}%`,
                      background:
                        idx === RECEIPT_BARS.length - 1
                          ? 'linear-gradient(180deg, #1256F5 0%, #5897FF 100%)'
                          : 'linear-gradient(180deg, #D3DDFA 0%, #E5ECFD 100%)',
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                Payments &amp; Reports
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Settlement ledger, business &amp; inventory reports, and low-stock/expiry notifications.
              </p>
            </div>
          </motion.div>

          {/* 7. Team & Role-Based Access */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <div className="flex items-center justify-between gap-2 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#0B0F1A]">3 Roles</p>
                  <p className="text-[11px] text-[#6B7280] truncate">Owner · Manager · Cashier</p>
                </div>
              </div>
              <span className="w-9 h-9 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4" />
              </span>
            </div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                Team &amp; Role-Based Access
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Separate logins with permission-controlled menus for owners, managers, and cashiers.
              </p>
            </div>
          </motion.div>

          {/* 8. Super Admin Portal */}
          <motion.div variants={cardVariants} whileHover={cardHover} className={cardBaseClass}>
            <div className="flex items-center justify-between gap-2 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                  <Laptop className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#0B0F1A] truncate">Platform Dashboard</p>
                  <p className="text-[11px] text-[#6B7280] truncate">Manage Businesses</p>
                </div>
              </div>
              <span className="w-9 h-9 rounded-xl bg-[#EFF4FF] text-[#0057ff] flex items-center justify-center shrink-0">
                <ExternalLink className="w-4 h-4" />
              </span>
            </div>

            <div className="mt-4">
              <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#0B0F1A]">
                Super Admin Portal
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                A centralized portal for provisioning and managing businesses.
              </p>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
