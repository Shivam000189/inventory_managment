import React, { useState, useMemo } from 'react';
import {
  SlidersHorizontal,
  Package,
  Layers,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  X,
  AlertTriangle,
  Scale,
  FileText,
  User,
  Plus,
  ArrowUpDown,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import {
  Sliders3DIcon,
  Layers3DIcon,
  PaymentCoin3DIcon,
  Box3DIcon,
} from '../components/common/Icons3D';
import { Badge } from '../components/common/Badge';
import { ProductIcon } from '../components/common/ProductIcon';
import { FilterSelect } from '../components/common/FilterSelect';
import { SearchInput } from '../components/common/SearchInput';
import { TableSkeleton } from '../../components/ui/Feedback';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { Product, StockMovement } from '../types';

export const StockAdjustmentsPage: React.FC = () => {
  const {
    products,
    stockMovements,
    adjustStock,
    currentUser,
    businessProfile,
    isLoadingBackend,
    navigate,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterReason, setFilterReason] = useState('All');

  // Drawer state for recording Adjustment
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [newCount, setNewCount] = useState<number | ''>('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('Physical Audit');
  const [notes, setNotes] = useState('');
  const [drawerError, setDrawerError] = useState('');
  const [drawerSuccess, setDrawerSuccess] = useState('');

  // Filter movements to only Adjustment / Reconciliation types
  const adjustmentMovements = useMemo(() => {
    return stockMovements.filter((m) => {
      const typeLower = (m.type || '').toLowerCase();
      const refLower = (m.reference || '').toLowerCase();
      return (
        typeLower.includes('adjust') ||
        typeLower.includes('reconcil') ||
        refLower.includes('adj')
      );
    });
  }, [stockMovements]);

  // Selected product helper
  const selectedProduct = useMemo(() => {
    return products.find((p) => p.id === selectedProductId) || products[0];
  }, [products, selectedProductId]);

  // Compute live delta for drawer preview
  const computedDelta = useMemo(() => {
    if (!selectedProduct || newCount === '') return 0;
    const countNum = typeof newCount === 'number' ? newCount : parseInt(newCount, 10);
    if (isNaN(countNum)) return 0;
    return countNum - selectedProduct.stock;
  }, [selectedProduct, newCount]);

  // Computed metrics for 4 Stat Cards
  const totalAdjustmentsCount = adjustmentMovements.length;

  const netVarianceUnits = adjustmentMovements.reduce(
    (sum, m) => sum + (m.qtyDelta || 0),
    0
  );

  const totalValuationImpact = adjustmentMovements.reduce(
    (sum, m) => sum + (m.amount || 0),
    0
  );

  const uniqueAuditedProductsCount = useMemo(() => {
    const set = new Set(adjustmentMovements.map((m) => m.productId || m.sku));
    return set.size;
  }, [adjustmentMovements]);

  // Filtered table data
  const filteredMovements = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return adjustmentMovements.filter((m) => {
      const matchSearch =
        !q ||
        m.productName.toLowerCase().includes(q) ||
        (m.sku && m.sku.toLowerCase().includes(q)) ||
        (m.reference && m.reference.toLowerCase().includes(q)) ||
        (m.user && m.user.toLowerCase().includes(q));

      const matchFilter =
        filterReason === 'All' ||
        (m.reference && m.reference.toLowerCase().includes(filterReason.toLowerCase())) ||
        (m.type && m.type.toLowerCase().includes(filterReason.toLowerCase()));

      return matchSearch && matchFilter;
    });
  }, [adjustmentMovements, searchQuery, filterReason]);

  // Lookup product helper
  const getProduct = (productId?: string, sku?: string): Product | undefined => {
    if (productId) {
      const found = products.find((p) => p.id === productId);
      if (found) return found;
    }
    if (sku) {
      return products.find((p) => p.sku === sku);
    }
    return undefined;
  };

  const handleOpenDrawer = () => {
    const initialProd = products[0];
    setSelectedProductId(initialProd?.id || '');
    setNewCount(initialProd ? initialProd.stock : '');
    setReference(`ADJ-${Date.now().toString().slice(-5)}`);
    setReason('Physical Audit');
    setNotes('');
    setDrawerError('');
    setDrawerSuccess('');
    setIsDrawerOpen(true);
  };

  const handleSubmitAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError('');
    setDrawerSuccess('');

    if (!selectedProductId) {
      setDrawerError('Please select a product.');
      return;
    }
    const countNum = typeof newCount === 'number' ? newCount : parseInt(newCount, 10);
    if (isNaN(countNum) || countNum < 0) {
      setDrawerError('Please enter a valid non-negative physical count.');
      return;
    }

    if (selectedProduct && countNum === selectedProduct.stock) {
      setDrawerError('Physical count matches current stock (Variance: 0). No adjustment needed.');
      return;
    }

    try {
      const noteWithRef = `${reference ? `[${reference}] ` : ''}${notes || ''}`.trim();
      adjustStock(selectedProductId, countNum, reason, noteWithRef);
      setDrawerSuccess(
        `Adjustment logged: New stock is ${countNum} units (${computedDelta > 0 ? `+${computedDelta}` : computedDelta} variance).`
      );
      setTimeout(() => {
        setIsDrawerOpen(false);
      }, 1200);
    } catch (err: any) {
      setDrawerError(err?.message || 'Failed to record stock adjustment.');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Inventory Adjustments
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Reconcile physical counts vs system records, audit discrepancies, and record stock adjustments.
          </p>
        </div>

        {/* Action Button */}
        <div className="w-full sm:w-auto flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleOpenDrawer}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[38px] bg-[#5329D6] hover:bg-[#451EB8] text-white font-semibold text-[13px] rounded-[10px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>Record Adjustment</span>
          </button>
        </div>
      </div>

      {/* 4 StatCards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<Sliders3DIcon size={24} />}
          tone="lavender"
          label="Total Adjustments"
          value={totalAdjustmentsCount.toLocaleString('en-IN')}
          subtext={`${totalAdjustmentsCount} audit records`}
        />
        <StatCard
          icon={<Layers3DIcon size={24} />}
          tone="cream"
          label="Net Variance"
          value={`${netVarianceUnits >= 0 ? '+' : ''}${netVarianceUnits.toLocaleString('en-IN')} units`}
          subtext={netVarianceUnits >= 0 ? 'Net surplus' : 'Net deficit / shrinkage'}
        />
        <StatCard
          icon={<PaymentCoin3DIcon size={24} />}
          tone="blue"
          label="Valuation Impact"
          value={formatINR(totalValuationImpact)}
          subtext="Cumulative value adjusted"
        />
        <StatCard
          icon={<Box3DIcon size={24} />}
          tone="mint"
          label="Products Audited"
          value={uniqueAuditedProductsCount}
          subtext={`${products.length} total in catalog`}
        />
      </div>

      {/* Full-Width Filter Bar Card (matching port 3000) */}
      <div className="bg-white border border-[#EAE9F2] rounded-[15px] p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search product, SKU, audit reference, user..."
          ariaLabel="Search inventory adjustments"
          className="flex-1 min-w-0"
        />

        <FilterSelect
          value={filterReason}
          onChange={setFilterReason}
          icon={<Filter size={14} />}
          ariaLabel="Filter by adjustment reason"
          className="w-full sm:w-[200px] shrink-0"
          options={[
            { value: 'All', label: 'All Reasons' },
            { value: 'Physical Audit', label: 'Physical Audit / Cycle Count' },
            { value: 'Shrinkage', label: 'Shrinkage / Discrepancy' },
            { value: 'Damaged', label: 'Damaged / Spoiled' },
            { value: 'Found Stock', label: 'Found Stock / Surplus' },
            { value: 'Correction', label: 'Data Entry / Correction' },
          ]}
        />

        {(searchQuery || filterReason !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterReason('All');
            }}
            className="text-[12px] font-semibold text-[#666B7F] hover:text-[#5329D6] px-3 py-1.5 rounded-[10px] hover:bg-[#F3F0FF] transition-colors self-end sm:self-center shrink-0 cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
        {isLoadingBackend ? (
          <TableSkeleton rows={8} />
        ) : filteredMovements.length === 0 ? (
          <div className="py-16 text-center flex flex-col items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-[#F3F0FF] text-[#5329D6] flex items-center justify-center mb-3">
              <SlidersHorizontal size={22} aria-hidden="true" />
            </div>
            <h3 className="text-[16px] font-semibold text-[#11131E] text-center w-full">
              No Inventory Adjustments Found
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1.5 max-w-md mx-auto text-center w-full leading-relaxed">
              {searchQuery || filterReason !== 'All'
                ? 'Try adjusting your search query or selected reason filter.'
                : 'No stock variance or reconciliation entries logged yet. Click "Record Adjustment" to audit physical stock.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#EFEFF6] bg-[#FAF9FE] text-[12px] font-semibold text-[#666B7F]">
                  <th className="py-3 px-4">Product / Item</th>
                  <th className="py-3 px-4">Audit Reference</th>
                  <th className="py-3 px-4">Reason / Type</th>
                  <th className="py-3 px-4 text-right">Variance (Delta)</th>
                  <th className="py-3 px-4 text-right">Balance After</th>
                  <th className="py-3 px-4 text-right">Value Impact</th>
                  <th className="py-3 px-4">Audited By / Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F1F8] text-[13.5px] text-[#11131E]">
                {filteredMovements.map((m) => {
                  const product = getProduct(m.productId, m.sku);
                  const categoryName = product?.category || 'General';
                  const isPositive = m.qtyDelta > 0;
                  const isZero = m.qtyDelta === 0;

                  return (
                    <tr
                      key={m.id}
                      className="hover:bg-[#FAF9FF] transition-colors"
                    >
                      {/* Product details with icon */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ProductIcon category={categoryName} size="md" />
                          <div>
                            <div className="font-semibold text-[#11131E] text-[13.5px]">
                              {m.productName}
                            </div>
                            <div className="text-[11.5px] text-[#666B7F] flex items-center gap-1.5">
                              <span>SKU: {m.sku || 'N/A'}</span>
                              <span>•</span>
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-[#F8FAFC] border border-[#E5EAF2] text-[#4C5564]">
                                {categoryName}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Reference */}
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-medium bg-[#F8FAFC] text-[#0B0F1A] border border-[#E5EAF2]">
                          {m.reference || 'ADJ-AUDIT'}
                        </span>
                      </td>

                      {/* Reason / Type */}
                      <td className="py-3 px-4">
                        <span className="text-[12px] font-medium text-[#4C5564] bg-[#F8FAFC] px-2.5 py-0.5 rounded-full inline-block border border-[#E5EAF2]">
                          {m.type || 'Adjustment'}
                        </span>
                      </td>

                      {/* Variance / Delta */}
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`inline-flex items-center font-semibold px-2 py-0.5 rounded text-[12px] tabular-nums ${
                            isZero
                              ? 'bg-[#F8FAFC] text-[#4C5564]'
                              : isPositive
                              ? 'bg-[#ECFDF5] text-[#15803D]'
                              : 'bg-[#FEF2F2] text-[#DC2626]'
                          }`}
                        >
                          {isPositive ? `+${m.qtyDelta}` : m.qtyDelta} units
                        </span>
                      </td>

                      {/* Balance After */}
                      <td className="py-3 px-4 text-right font-semibold text-[#0B0F1A] tabular-nums">
                        {m.balanceAfter?.toLocaleString('en-IN') ?? '-'}
                      </td>

                      {/* Value Impact */}
                      <td className="py-3 px-4 text-right text-[#4C5564] tabular-nums">
                        {m.amount ? formatINR(m.amount) : '-'}
                      </td>

                      {/* User & Date */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#3B82F6] font-semibold text-[10px] flex items-center justify-center shrink-0">
                            {(m.user || 'SYS').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-[12px] font-medium text-[#0B0F1A]">
                              {m.user || 'System'}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {m.date || 'Today'}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slide-over Right Drawer for Stock Adjustment */}
      {isDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="adjustment-drawer-title"
          className="fixed inset-0 z-50 overflow-hidden"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-[#0B0F1A]/40 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white shadow-2xl border-l border-[#E5EAF2] flex flex-col animate-in slide-in-from-right duration-200">
              {/* Drawer Header */}
              <div className="p-5 border-b border-[#E5EAF2] flex items-center justify-between bg-[#F8FAFC]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#EFF6FF] text-[#3B82F6]">
                    <SlidersHorizontal size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="adjustment-drawer-title" className="text-[16px] font-semibold text-[#0B0F1A]">
                      Record Stock Adjustment
                    </h2>
                    <p className="text-[12px] text-[#4C5564]">
                      Audit recorded stock against actual physical counts
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Close adjustment drawer"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0B0F1A] hover:bg-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {/* Drawer Body / Form */}
              <form onSubmit={handleSubmitAdjustment} className="flex-1 overflow-y-auto p-5 space-y-4">
                {drawerError && (
                  <div className="p-3 rounded-xl bg-[#FEF2F2] text-[#DC2626] text-[12px] border border-[#FECACA]">
                    {drawerError}
                  </div>
                )}
                {drawerSuccess && (
                  <div className="p-3 rounded-xl bg-[#ECFDF5] text-[#15803D] text-[12px] border border-[#BBF7D0] flex items-center gap-2">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{drawerSuccess}</span>
                  </div>
                )}

                {/* Product Select */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Select Product to Adjust *
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedProductId(id);
                      const p = products.find((prod) => prod.id === id);
                      if (p) setNewCount(p.stock);
                    }}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku || 'No SKU'}) - Current: {p.stock} units
                      </option>
                    ))}
                  </select>

                  {/* Current Balance Banner */}
                  {selectedProduct && (
                    <div className="mt-2 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF2] flex items-center justify-between text-[12px]">
                      <span className="text-[#4C5564]">Current Recorded Balance:</span>
                      <span className="font-semibold text-[#0B0F1A] tabular-nums">
                        {selectedProduct.stock} units
                      </span>
                    </div>
                  )}
                </div>

                {/* Physical Count Input */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Actual Physical Count *
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Enter physical count"
                    value={newCount}
                    onChange={(e) =>
                      setNewCount(e.target.value === '' ? '' : parseInt(e.target.value, 10))
                    }
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                    required
                  />

                  {/* Auto-computed Variance indicator */}
                  {selectedProduct && newCount !== '' && (
                    <div
                      className={`mt-2 p-2.5 rounded-xl border flex items-center justify-between text-[12px] ${
                        computedDelta > 0
                          ? 'bg-[#ECFDF5] border-[#BBF7D0] text-[#15803D]'
                          : computedDelta < 0
                          ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                          : 'bg-[#F8FAFC] border-[#E5EAF2] text-[#4C5564]'
                      }`}
                    >
                      <span className="font-medium">Calculated Variance (Delta):</span>
                      <span className="font-semibold text-[13px] tabular-nums">
                        {computedDelta > 0 ? `+${computedDelta}` : computedDelta} units
                      </span>
                    </div>
                  )}
                </div>

                {/* Audit Reference */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Audit Reference / Memo No.
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. AUDIT-Q1-01 or COUNT-12"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  />
                </div>

                {/* Adjustment Reason */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Adjustment Reason *
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  >
                    <option value="Physical Audit">Physical Audit / Cycle Count</option>
                    <option value="Shrinkage">Shrinkage / Inventory Discrepancy</option>
                    <option value="Damaged / Spoiled">Damaged / Expired / Spoiled</option>
                    <option value="Found Stock">Found Stock / Unaccounted Surplus</option>
                    <option value="Data Entry Correction">Data Entry / Administrative Correction</option>
                  </select>
                </div>

                {/* Remarks / Notes */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Remarks / Investigation Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Provide details on root cause or audit sheet page number..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  />
                </div>

                {/* Submit Action */}
                <div className="pt-4 border-t border-[#E5EAF2] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    className="px-4 py-2 min-h-[44px] sm:min-h-[38px] border border-[#E5EAF2] hover:border-[#BFDBFE] text-[#0B0F1A] bg-white hover:bg-[#F8FAFC] rounded-full text-[13px] font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 min-h-[44px] sm:min-h-[38px] bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold text-[13px] rounded-full transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] focus-visible:ring-offset-2"
                  >
                    Confirm Adjustment
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

