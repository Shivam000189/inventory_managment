import React, { useCallback, useMemo, useState, useEffect } from 'react';
import {
  CreditCard,
  Receipt,
  ArrowUpRight,
  Clock,
  Search,
  Download,
  Printer,
  Plus,
  Filter,
  Package,
  X,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { StatCard } from '../../dashboard/components/common/StatCard.tsx';
import {
  PaymentCoin3DIcon,
  StockIn3DIcon,
  StockOut3DIcon,
  Clock3DIcon,
} from '../../dashboard/components/common/Icons3D.tsx';
import { Badge } from '../../dashboard/components/common/Badge.tsx';
import { TableSkeleton } from '../../components/ui/Feedback.tsx';
import { paymentApi } from '../../api/paymentApi.js';
import { salesOrderApi } from '../../api/salesOrderApi.js';
import { purchaseOrderApi } from '../../api/purchaseOrderApi.js';
import { useResource } from '../../hooks/useResource.js';
import { formatINR } from '../../dashboard/lib/formatters.ts';

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const METHODS = ['UPI', 'Cash', 'Card', 'Bank transfer', 'Credit', 'Other'];

export default function PaymentsPage({ business = {}, account = {} }) {
  const load = useCallback(
    () => Promise.all([paymentApi.list(), salesOrderApi.list(), purchaseOrderApi.list()]),
    []
  );
  const { data, loading, error, refetch, setData } = useResource(load, [], [[], [], []]);
  const [payments, salesOrders, purchaseOrders] = data;

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All'); // All, sale, purchase
  const [methodFilter, setMethodFilter] = useState('All'); // All, UPI, Cash, Card, Bank transfer

  // Slide-over Right Drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerType, setDrawerType] = useState('sale'); // 'sale' or 'purchase'
  const [selectedReferenceId, setSelectedReferenceId] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [drawerSuccess, setDrawerSuccess] = useState('');
  const [globalMessage, setGlobalMessage] = useState(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 12;

  const currency = business?.currency || 'INR';
  const money = (value) => {
    return formatINR(Number(value || 0));
  };

  const currentOrders = drawerType === 'sale' ? salesOrders : purchaseOrders;

  const getPaid = useCallback(
    (referenceId) =>
      payments
        .filter((payment) => payment.referenceId === referenceId)
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
    [payments]
  );

  const selectedOrder = useMemo(() => {
    if (!selectedReferenceId) return null;
    return (
      currentOrders.find(
        (item) => (item.orderId || item.purchaseOrderId) === selectedReferenceId
      ) || null
    );
  }, [currentOrders, selectedReferenceId]);

  const selectedPaid = useMemo(() => {
    if (!selectedReferenceId) return 0;
    return getPaid(selectedReferenceId);
  }, [selectedReferenceId, getPaid]);

  const selectedTotal = useMemo(() => {
    if (!selectedOrder) return 0;
    return Number(selectedOrder.totalAmount || 0);
  }, [selectedOrder]);

  const selectedOutstanding = useMemo(() => {
    return Math.max(0, selectedTotal - selectedPaid);
  }, [selectedTotal, selectedPaid]);

  const handleOrderChange = (refId) => {
    setSelectedReferenceId(refId);
    const ord = currentOrders.find((o) => (o.orderId || o.purchaseOrderId) === refId);
    if (ord) {
      const out = Math.max(0, Number(ord.totalAmount || 0) - getPaid(refId));
      if (out > 0) {
        setAmount(String(out));
      }
    }
  };

  const handleDrawerTypeSwitch = (newType) => {
    setDrawerType(newType);
    setSelectedReferenceId('');
    setAmount('');
    setDrawerError('');
  };

  const orderName = (referenceId) => {
    const sale = salesOrders.find((order) => order.orderId === referenceId);
    if (sale) {
      return {
        entity: sale.customerName || 'Walk-in customer',
        ref: sale.orderNumber,
        gstin: sale.customerSnapshot?.gstin,
      };
    }
    const po = purchaseOrders.find((order) => order.purchaseOrderId === referenceId);
    if (po) return { entity: po.supplierName || 'Vendor', ref: po.orderNumber };
    return { entity: referenceId || 'Walk-in / Direct', ref: '' };
  };

  // Open Drawer handler
  const handleOpenDrawer = () => {
    setDrawerType('sale');
    setSelectedReferenceId('');
    setAmount('');
    setPaymentMethod('UPI');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setDrawerError('');
    setDrawerSuccess('');
    setIsDrawerOpen(true);
  };

  // Drawer Form Submission
  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (saving) return;

    setDrawerError('');
    setDrawerSuccess('');

    const value = Number(amount);
    const order = currentOrders.find(
      (item) => item.orderId === selectedReferenceId || item.purchaseOrderId === selectedReferenceId
    );
    const paid = getPaid(selectedReferenceId);

    if (!order || !value || value <= 0 || paid + value > Number(order.totalAmount || 0) + 0.01) {
      setDrawerError('Please enter a valid payment amount that does not exceed the remaining due.');
      return;
    }

    setSaving(true);
    try {
      await paymentApi.create({
        type: drawerType,
        referenceId: selectedReferenceId,
        amount: value,
        paymentMethod,
        paymentDate,
        notes: notes.trim(),
      });

      const [freshPayments, freshSales, freshPurchases] = await Promise.all([
        paymentApi.list(),
        salesOrderApi.list(),
        purchaseOrderApi.list(),
      ]);
      setData([freshPayments, freshSales, freshPurchases]);
      setDrawerSuccess(`${money(value)} payment recorded and posted to ledger!`);
      setTimeout(() => {
        setIsDrawerOpen(false);
      }, 1000);
    } catch (caught) {
      setDrawerError(caught?.message || 'Could not record the payment.');
    } finally {
      setSaving(false);
    }
  };

  // Metrics for 4 StatCards
  const stats = useMemo(() => {
    const today = startOfToday();
    const isToday = (payment) => new Date(payment.paymentDate || payment.createdAt) >= today;

    const salesToday = payments
      .filter((p) => p.type === 'sale' && isToday(p))
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    const salesTxns = payments.filter((p) => p.type === 'sale' && isToday(p)).length;

    const purchasePayments = payments.filter((p) => p.type === 'purchase');
    const purchasesOut = purchasePayments.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );
    const vendorCount = new Set(purchasePayments.map((p) => p.referenceId)).size;

    const dues = salesOrders
      .filter((order) => order.status !== 'Cancelled')
      .map((order) => Number(order.totalAmount || 0) - getPaid(order.orderId))
      .filter((value) => value > 0.5);

    return {
      salesToday,
      salesTxns,
      purchasesOut,
      vendorCount,
      duesTotal: dues.reduce((sum, val) => sum + val, 0),
      duesCount: dues.length,
    };
  }, [payments, salesOrders, getPaid]);

  // Filtered payments list
  const filteredPayments = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return payments.filter((payment) => {
      const info = orderName(payment.referenceId);
      const matchSearch =
        !q ||
        (payment.paymentId && payment.paymentId.toLowerCase().includes(q)) ||
        info.entity.toLowerCase().includes(q) ||
        (info.ref && info.ref.toLowerCase().includes(q)) ||
        (payment.transactionReference && payment.transactionReference.toLowerCase().includes(q)) ||
        (payment.notes && payment.notes.toLowerCase().includes(q));

      const matchType =
        typeFilter === 'All' ||
        (typeFilter === 'sale' && payment.type === 'sale') ||
        (typeFilter === 'purchase' && payment.type === 'purchase');

      const matchMethod =
        methodFilter === 'All' ||
        (payment.paymentMethod && payment.paymentMethod.toLowerCase().includes(methodFilter.toLowerCase()));

      return matchSearch && matchType && matchMethod;
    });
  }, [payments, searchQuery, typeFilter, methodFilter, salesOrders, purchaseOrders]);

  // Paginated payments
  const totalPages = Math.ceil(filteredPayments.length / pageSize) || 1;
  const paginatedPayments = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPayments.slice(start, start + pageSize);
  }, [filteredPayments, currentPage, pageSize]);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, typeFilter, methodFilter]);

  // Export CSV helper
  const exportCsv = () => {
    const escapeCell = (value) => {
      const t = String(value ?? '');
      const s = /^[=+@\-\t\r]/.test(t) ? `'${t}` : t;
      return `"${s.replaceAll('"', '""')}"`;
    };
    const rows = [
      ['Receipt ID', 'Type', 'Entity', 'Order Ref', 'Method', 'Reference Note', 'Amount', 'Date'],
      ...filteredPayments.map((p) => {
        const info = orderName(p.referenceId);
        return [
          `RCP-${p.paymentId?.slice(-6).toUpperCase() || 'PAY'}`,
          p.type === 'sale' ? 'Customer Inflow' : 'Vendor Outflow',
          info.entity,
          info.ref,
          p.paymentMethod,
          p.transactionReference || p.notes,
          p.amount,
          p.paymentDate || new Date(p.createdAt).toLocaleDateString('en-GB'),
        ];
      }),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `payments-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10" aria-labelledby="pay-title">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 id="pay-title" className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Payments & Collections
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Track customer receipts, supplier payouts, UPI/NEFT settlements, and printable vouchers.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#E2E1EC] bg-white text-[13px] font-medium text-[#1E2030] hover:bg-[#F8F7FC] hover:border-[#CFC9E2] transition-colors cursor-pointer whitespace-nowrap min-h-[40px] sm:min-h-[36px]"
          >
            <Printer size={15} />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!filteredPayments.length}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#E2E1EC] bg-white text-[13px] font-medium text-[#1E2030] hover:bg-[#F8F7FC] hover:border-[#CFC9E2] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 min-h-[40px] sm:min-h-[36px]"
          >
            <Download size={15} />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={handleOpenDrawer}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#5329D6] hover:bg-[#451EB8] text-white font-semibold text-[13px] rounded-[10px] transition-colors cursor-pointer whitespace-nowrap min-h-[44px] sm:min-h-[36px]"
          >
            <Plus size={16} />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* Global Alert Notification */}
      {globalMessage && (
        <div
          className={`p-3.5 rounded-[12px] text-xs font-medium border ${
            globalMessage.type === 'error'
              ? 'bg-[#FDECEC] text-[#C53030] border-[#F9C2C2]'
              : 'bg-[#E8F8EE] text-[#15803D] border-[#C6EED3]'
          }`}
          role={globalMessage.type === 'error' ? 'alert' : 'status'}
        >
          {globalMessage.text}
        </div>
      )}

      {/* 4 StatCards (matching port 3000) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<PaymentCoin3DIcon size={24} />}
          tone="lavender"
          label="Today's Collections"
          value={money(stats.salesToday)}
          subtext="Cash, UPI & bank inflows today"
        />
        <StatCard
          icon={<StockIn3DIcon size={24} />}
          tone="mint"
          label="Total Receipts"
          value={payments.length.toLocaleString('en-IN')}
          subtext="Customer payments settled"
        />
        <StatCard
          icon={<StockOut3DIcon size={24} />}
          tone="blue"
          label="Vendor Outflows"
          value={money(stats.purchasesOut)}
          subtext="Disbursed to suppliers"
        />
        <StatCard
          icon={<Clock3DIcon size={24} />}
          tone="cream"
          label="Outstanding Dues"
          value={money(stats.duesTotal)}
          subtext="Pending customer receivables"
        />
      </div>

      {/* Full-Width Filter Bar Card (matching port 3000) */}
      <div className="bg-white rounded-[15px] border border-[#EAE9F2] p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        {/* Search Box */}
        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#969BB0]"
          />
          <input
            type="text"
            placeholder="Search receipt #, invoice ref, customer or supplier..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-3.5 py-2 bg-white text-[13.5px] border border-[#E2E1EC] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] text-[#11131E] placeholder:text-[#969BB0] transition-colors"
          />
        </div>

        {/* Type Dropdown */}
        <div className="relative w-full sm:w-[195px] shrink-0">
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[#666B7F] pointer-events-none">
            <Filter size={14} />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full pl-8 pr-3.5 py-2 bg-white text-[13px] font-medium whitespace-nowrap border border-[#E2E1EC] hover:border-[#C7C2DC] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] text-[#181A25] cursor-pointer transition-colors"
          >
            <option value="All">All Transactions</option>
            <option value="sale">Customer Receipts</option>
            <option value="purchase">Vendor Outflows</option>
          </select>
        </div>

        {/* Mode Dropdown */}
        <div className="relative w-full sm:w-[160px] shrink-0">
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="w-full pl-3.5 pr-3.5 py-2 bg-white text-[13px] font-medium whitespace-nowrap border border-[#E2E1EC] hover:border-[#C7C2DC] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] text-[#181A25] cursor-pointer transition-colors"
          >
            <option value="All">All Modes</option>
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Card">Card</option>
            <option value="Bank transfer">Bank Transfer</option>
            <option value="Credit">Credit</option>
          </select>
        </div>

        {/* Reset button */}
        {(searchQuery || typeFilter !== 'All' || methodFilter !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setTypeFilter('All');
              setMethodFilter('All');
            }}
            className="text-[12px] font-semibold text-[#666B7F] hover:text-[#5329D6] px-3 py-1.5 rounded-[10px] hover:bg-[#F3F0FF] transition-colors self-end sm:self-center shrink-0 cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
        {loading && payments.length === 0 ? (
          <TableSkeleton rows={8} />
        ) : filteredPayments.length === 0 ? (
          <div className="py-16 text-center px-4">
            <div className="w-12 h-12 rounded-full bg-[#F3F0FF] text-[#5329D6] flex items-center justify-center mx-auto mb-3">
              <Receipt size={22} />
            </div>
            <h3 className="text-[16px] font-semibold text-[#11131E]">No Payments Found</h3>
            <p className="text-[13px] text-[#666B7F] mt-1 max-w-sm mx-auto">
              {searchQuery || typeFilter !== 'All' || methodFilter !== 'All'
                ? 'Try adjusting your search criteria or payment method filters.'
                : 'No payments recorded yet. Click "Record Payment" to log an inflow or vendor outflow.'}
            </p>
            <button
              onClick={handleOpenDrawer}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#5329D6] hover:bg-[#451EB8] text-white font-semibold text-[13px] rounded-[10px] transition-colors cursor-pointer"
            >
              <Plus size={15} />
              <span>Record First Payment</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-[#FAF9FE] border-b border-[#EFEFF6] text-[12px] font-semibold text-[#666B7F]">
                  <th className="py-3 px-4">Voucher # & Date</th>
                  <th className="py-3 px-4">Party</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Reference & Mode</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F1F8] text-[13.5px]">
                {paginatedPayments.map((payment, index) => {
                  const info = orderName(payment.referenceId);
                  const isSale = payment.type === 'sale';

                  return (
                    <tr
                      key={payment.paymentId || `pay-${index}`}
                      className="hover:bg-[#FAF9FF] transition-colors"
                    >
                      {/* Voucher # & Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-bold text-[#5329D6] tabular-nums">
                          #RCP-{payment.paymentId?.slice(-6).toUpperCase() || 'PAY'}
                        </p>
                        <p className="text-[12px] text-[#666B7F] tabular-nums">
                          {new Date(payment.paymentDate || payment.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      </td>

                      {/* Party */}
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#11131E]">{info.entity}</p>
                        <p className="text-[12px] text-[#666B7F]">
                          {isSale ? 'Customer' : 'Supplier'}{info.gstin ? ` · GSTIN ${info.gstin}` : ''}
                        </p>
                      </td>

                      {/* Type */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-[7px] text-[12px] font-semibold whitespace-nowrap ${
                            isSale ? 'text-[#15803D] bg-[#E8F8EE]' : 'text-[#B45309] bg-[#FEF4E4]'
                          }`}
                        >
                          {isSale ? 'Receipt In' : 'Vendor Out'}
                        </span>
                      </td>

                      {/* Reference & Mode */}
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#11131E] tabular-nums">
                          {info.ref || 'Direct Settlement'}
                        </p>
                        <p className="text-[12px] text-[#666B7F]">
                          {payment.paymentMethod || 'UPI'}{payment.notes ? ` · ${payment.notes}` : ''}
                        </p>
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap">
                        <span className={isSale ? 'text-[#15803D]' : 'text-[#C53030]'}>
                          {isSale ? '+' : '−'}{money(payment.amount)}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#5329D6] hover:bg-[#F3F0FF] px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                          title="Print Receipt"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="p-3.5 border-t border-[#EAE9F2] flex items-center justify-between text-xs text-[#666B7F] bg-[#FAF9FF]">
            <span>
              Showing {Math.min((currentPage - 1) * pageSize + 1, filteredPayments.length)} to{' '}
              {Math.min(currentPage * pageSize, filteredPayments.length)} of {filteredPayments.length} entries
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-[#EAE9F2] bg-white text-xs font-semibold text-[#11131E] hover:bg-[#FAF9FF] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                Previous
              </button>
              <span className="px-2 font-medium text-[#11131E]">
                {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg border border-[#EAE9F2] bg-white text-xs font-semibold text-[#11131E] hover:bg-[#FAF9FF] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Slide-over Right Drawer for Record Payment */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-xs transition-opacity"
            onClick={() => !saving && setIsDrawerOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white shadow-2xl border-l border-[#EAE9F2] flex flex-col animate-in slide-in-from-right duration-200">
              {/* Drawer Header */}
              <div className="p-5 border-b border-[#EAE9F2] flex items-center justify-between bg-[#FAF9FF]">
                <div>
                  <h2 className="text-[16px] font-semibold text-[#11131E]">
                    Record Payment Receipt
                  </h2>
                  <p className="text-[12px] text-[#666B7F] mt-0.5">
                    Clear open invoice balances and post immediate entries to the financial ledger.
                  </p>
                </div>
                <button
                  onClick={() => !saving && setIsDrawerOpen(false)}
                  className="p-1.5 text-[#666B7F] hover:text-[#11131E] rounded-lg hover:bg-white transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Drawer Body Form */}
              <form onSubmit={handleSubmitPayment} className="flex-1 overflow-y-auto p-5 space-y-4">
                {drawerError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-[12px] text-red-700 flex items-start gap-2">
                    <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-500" />
                    <span>{drawerError}</span>
                  </div>
                )}

                {drawerSuccess && (
                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-[12px] text-green-700 flex items-start gap-2">
                    <CheckCircle2 size={15} className="shrink-0 mt-0.5 text-green-500" />
                    <span>{drawerSuccess}</span>
                  </div>
                )}

                {/* Segmented Flow Toggle */}
                <div>
                  <label className="block text-[12px] font-medium text-[#11131E] mb-1.5">
                    Transaction Direction
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#FAF9FF] rounded-xl border border-[#EAE9F2]">
                    <button
                      type="button"
                      onClick={() => handleDrawerTypeSwitch('sale')}
                      className={`py-2 text-[12px] font-semibold rounded-lg transition-all cursor-pointer ${
                        drawerType === 'sale'
                          ? 'bg-[#5329D6] text-white shadow-xs'
                          : 'text-[#666B7F] hover:text-[#11131E]'
                      }`}
                    >
                      Customer Inflow
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDrawerTypeSwitch('purchase')}
                      className={`py-2 text-[12px] font-semibold rounded-lg transition-all cursor-pointer ${
                        drawerType === 'purchase'
                          ? 'bg-[#5329D6] text-white shadow-xs'
                          : 'text-[#666B7F] hover:text-[#11131E]'
                      }`}
                    >
                      Vendor Outflow
                    </button>
                  </div>
                </div>

                {/* Order Selector */}
                <div>
                  <label className="block text-[12px] font-medium text-[#11131E] mb-1.5">
                    Select {drawerType === 'sale' ? 'Sales Order / Invoice' : 'Purchase Order'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={selectedReferenceId}
                    onChange={(e) => handleOrderChange(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-[#FAF9FF] text-[13px] border border-[#EAE9F2] rounded-lg focus:outline-none focus:border-[#C4BAAE] focus:bg-white text-[#11131E] cursor-pointer"
                  >
                    <option value="" disabled>
                      Choose {drawerType === 'sale' ? 'sales order…' : 'purchase order…'}
                    </option>
                    {currentOrders.map((order) => {
                      const id = order.orderId || order.purchaseOrderId;
                      const outstanding = Math.max(0, Number(order.totalAmount || 0) - getPaid(id));
                      return (
                        <option key={id} value={id}>
                          {order.orderNumber || id} · {drawerType === 'sale' ? (order.customerName || 'Walk-in') : (order.supplierName || 'Vendor')} · due {money(outstanding)}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Selected Order Insight Bar */}
                {selectedOrder && (
                  <div className="p-3.5 bg-[#FAF9FF] rounded-xl border border-[#EAE9F2] text-[12px] space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-[#666B7F]">Party:</span>
                      <span className="font-semibold text-[#11131E]">
                        {drawerType === 'sale' ? (selectedOrder.customerName || 'Walk-in') : (selectedOrder.supplierName || 'Vendor')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666B7F]">Invoice Total:</span>
                      <span className="font-medium text-[#11131E]">{money(selectedTotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#666B7F]">Settled To Date:</span>
                      <span className="text-[#2E8B57] font-semibold">{money(selectedPaid)}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-[#EAE9F2]">
                      <span className="font-semibold text-[#11131E]">Remaining Due:</span>
                      <span className="font-bold text-[#DC2626] text-[13px]">{money(selectedOutstanding)}</span>
                    </div>

                    {selectedOutstanding > 0 && Number(amount) !== selectedOutstanding && (
                      <button
                        type="button"
                        onClick={() => setAmount(String(selectedOutstanding))}
                        className="mt-2 w-full py-1.5 text-[11px] font-bold text-[#2E8B57] bg-white border border-[#BCE2BC] hover:bg-[#E6F1E6] rounded-lg transition-colors cursor-pointer text-center"
                      >
                        Auto-fill Full Due ({money(selectedOutstanding)})
                      </button>
                    )}
                  </div>
                )}

                {/* Amount Received Input */}
                <div>
                  <label className="block text-[12px] font-medium text-[#11131E] mb-1.5">
                    Amount Received / Paid <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-[#666B7F]">₹</span>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full pl-8 pr-3 py-2 bg-[#FAF9FF] text-[14px] font-bold border border-[#EAE9F2] rounded-lg focus:outline-none focus:border-[#C4BAAE] focus:bg-white text-[#11131E]"
                    />
                  </div>

                  {/* Quick Presets */}
                  <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[11px] text-[#666B7F] font-medium">Quick:</span>
                    {[500, 1000, 2000, 5000].map((quick) => (
                      <button
                        type="button"
                        key={quick}
                        onClick={() => setAmount(String(quick))}
                        className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FAF9FF] border border-[#EAE9F2] text-[#4A443F] hover:bg-white cursor-pointer transition-colors"
                      >
                        +₹{quick.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Payment Method */}
                <div>
                  <label className="block text-[12px] font-medium text-[#11131E] mb-1.5">
                    Payment Mode <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF9FF] text-[13px] border border-[#EAE9F2] rounded-lg focus:outline-none focus:border-[#C4BAAE] focus:bg-white text-[#11131E] cursor-pointer"
                  >
                    {METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Payment Date */}
                <div>
                  <label className="block text-[12px] font-medium text-[#11131E] mb-1.5">
                    Payment Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF9FF] text-[13px] border border-[#EAE9F2] rounded-lg focus:outline-none focus:border-[#C4BAAE] focus:bg-white text-[#11131E]"
                  />
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[12px] font-medium text-[#11131E] mb-1.5">
                    Transaction Reference / Notes
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. UPI-HDFC-9940291482 or Cheque #49201"
                    className="w-full px-3 py-2 bg-[#FAF9FF] text-[13px] border border-[#EAE9F2] rounded-lg focus:outline-none focus:border-[#C4BAAE] focus:bg-white text-[#11131E]"
                  />
                </div>

                {/* Submit Buttons */}
                <div className="pt-4 border-t border-[#EAE9F2] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    disabled={saving}
                    className="px-4 py-2 border border-[#EAE9F2] text-[#4A443F] hover:bg-[#FAF9FF] text-[13px] font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-[#5329D6] hover:bg-[#451EB8] text-[#ffffff] text-[13px] font-medium rounded-lg transition-colors shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <span className="text-[#ffffff]">
                      {saving ? 'Recording…' : 'Confirm & Record Payment'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
