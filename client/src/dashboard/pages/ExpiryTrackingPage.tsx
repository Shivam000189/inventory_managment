import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  AlertTriangle,
  Trash2,
  Download,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import { SearchInput } from '../components/common/SearchInput';
import {
  Alert3DIcon,
  Clock3DIcon,
  Check3DIcon,
} from '../components/common/Icons3D';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { batchApi, ProductBatch } from '../../api/batchApi';

export const ExpiryTrackingPage: React.FC = () => {
  const { products, navigate } = useApp();
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'expired' | '30days' | '60days' | '90days'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Disposal state
  const [disposeBatch, setDisposeBatch] = useState<ProductBatch | null>(null);
  const [disposeQty, setDisposeQty] = useState(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [disposeError, setDisposeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await batchApi.list();
      setBatches(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Failed to load expiry batches:', err);
      setLoadError(err?.message || 'Failed to scan inventory shelf-life from server.');
      setBatches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [products]);

  useEffect(() => {
    if (disposeBatch) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => modalRef.current?.focus());
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [disposeBatch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && disposeBatch) {
        setDisposeBatch(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disposeBatch]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Metrics (only categorize lots with genuine valid expiry date; never classify missing expiry as safe)
  const batchesWithExpiry = batches.filter((b) => b.expiryDate && !isNaN(new Date(b.expiryDate).getTime()));
  const expiredList = batchesWithExpiry.filter((b) => b.currentStock > 0 && b.daysUntilExpiry < 0);
  const critList = batchesWithExpiry.filter((b) => b.currentStock > 0 && b.daysUntilExpiry >= 0 && b.daysUntilExpiry <= 30);
  const soonList = batchesWithExpiry.filter((b) => b.currentStock > 0 && b.daysUntilExpiry > 30 && b.daysUntilExpiry <= 60);
  const watchList = batchesWithExpiry.filter((b) => b.currentStock > 0 && b.daysUntilExpiry > 60 && b.daysUntilExpiry <= 90);

  const expiredValue = expiredList.reduce((acc, b) => acc + b.currentStock * b.purchasePrice, 0);
  const atRisk30Value = critList.reduce((acc, b) => acc + b.currentStock * b.purchasePrice, 0);
  const atRisk60Value = soonList.reduce((acc, b) => acc + b.currentStock * b.purchasePrice, 0);

  const totalStockUnits = batches.reduce((acc, b) => acc + b.currentStock, 0);
  const totalExpiredUnits = expiredList.reduce((acc, b) => acc + b.currentStock, 0);
  const healthScore = totalStockUnits > 0
    ? Math.max(0, Math.round(((totalStockUnits - totalExpiredUnits - critList.reduce((acc, b) => acc + b.currentStock, 0)) / totalStockUnits) * 100))
    : 100;

  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        b.batchNumber.toLowerCase().includes(q) ||
        b.productName.toLowerCase().includes(q) ||
        (b.genericName && b.genericName.toLowerCase().includes(q));

      if (!matchSearch) return false;

      const hasValidExpiry = Boolean(b.expiryDate && !isNaN(new Date(b.expiryDate).getTime()));

      if (urgencyFilter === 'expired') return b.currentStock > 0 && hasValidExpiry && b.daysUntilExpiry < 0;
      if (urgencyFilter === '30days') return b.currentStock > 0 && hasValidExpiry && b.daysUntilExpiry >= 0 && b.daysUntilExpiry <= 30;
      if (urgencyFilter === '60days') return b.currentStock > 0 && hasValidExpiry && b.daysUntilExpiry > 30 && b.daysUntilExpiry <= 60;
      if (urgencyFilter === '90days') return b.currentStock > 0 && hasValidExpiry && b.daysUntilExpiry > 60 && b.daysUntilExpiry <= 90;
      return true;
    });
  }, [batches, searchQuery, urgencyFilter]);

  const handleExportCSV = () => {
    const headers = ['Batch Number', 'Medicine', 'Generic Molecule', 'Current Stock', 'Expiry Date', 'Days Left', 'MRP', 'Purchase Price'];
    const rows = filteredBatches.map((b) => {
      const hasValidExpiry = Boolean(b.expiryDate && !isNaN(new Date(b.expiryDate).getTime()));
      return [
        `"${b.batchNumber}"`,
        `"${b.productName}"`,
        `"${b.genericName || ''}"`,
        b.currentStock,
        hasValidExpiry ? b.expiryDate : 'No Expiry Specified',
        hasValidExpiry ? b.daysUntilExpiry : 'N/A',
        b.mrp,
        b.purchasePrice,
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `pharmacy_expiry_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDispose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposeBatch || submitting) return;
    if (disposeQty < 1 || disposeQty > disposeBatch.currentStock) {
      setDisposeError(`Enter a quantity between 1 and ${disposeBatch.currentStock}.`);
      return;
    }
    setSubmitting(true);
    setDisposeError(null);
    try {
      await batchApi.dispose(disposeBatch.id, {
        quantity: disposeQty,
        reason: 'Outward disposal via Expiry Radar',
      });
      showToast(`Successfully disposed ${disposeQty} expired units of ${disposeBatch.productName}.`);
      setDisposeBatch(null);
      loadData();
    } catch (err: any) {
      setDisposeError(err?.message || 'Unable to record disposal. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Toast Notice */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 right-5 z-50 bg-[#11131E] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-medium animate-in slide-in-from-top-2"
        >
          <CheckCircle2 size={16} className="text-[#34D399]" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#C53030] bg-[#FDECEC] px-2.5 py-0.5 rounded-full">
              Drug Safety & Compliance
            </span>
            <span className="text-xs text-[#5A5F75]">30 / 60 / 90-Day Radar</span>
          </div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight mt-1">
            Expiry Tracking Radar
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Identify near-expiry medicine batches, separate expired inventory, and prevent loss via FEFO sales.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#FAF9FE] text-[#11131E] border border-[#EAE9F2] text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px]"
          >
            <Download size={15} className="text-[#5329D6]" />
            <span>Export Report</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/batches')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <span>Batch Ledger</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Error state banner */}
      {loadError && (
        <div className="bg-[#FDECEC] border border-[#F8B4B4] rounded-[16px] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#C53030]">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 rounded-[10px] bg-white text-[#C53030] border border-[#F8B4B4] hover:bg-[#FDECEC] font-semibold transition-colors cursor-pointer"
          >
            Retry Radar Sync
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<Alert3DIcon size={24} />}
          tone="cream"
          label="Expired Stock (Action Needed)"
          value={`${expiredList.length} lots`}
          subtext={`${formatINR(expiredValue)} at cost`}
          onClick={() => setUrgencyFilter('expired')}
        />
        <StatCard
          icon={<Clock3DIcon size={24} />}
          tone="lavender"
          label="Critical (≤ 30 Days)"
          value={`${critList.length} lots`}
          subtext={`${formatINR(atRisk30Value)} value`}
          onClick={() => setUrgencyFilter('30days')}
        />
        <StatCard
          icon={<Clock3DIcon size={24} />}
          tone="blue"
          label="Expiring in 31–60 Days"
          value={`${soonList.length} lots`}
          subtext={`${formatINR(atRisk60Value)} value`}
          onClick={() => setUrgencyFilter('60days')}
        />
        <StatCard
          icon={<Check3DIcon size={24} />}
          tone="mint"
          label="Inventory Health Meter"
          value={`${healthScore}%`}
          subtext="Healthy shelf-life"
        />
      </div>

      {/* Visual Shelf-Life Distribution Meter */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-[#11131E] uppercase tracking-wider flex items-center gap-2">
            <Clock size={14} className="text-[#5329D6]" />
            <span>Shelf-Life Distribution Radar</span>
          </div>
          <span className="text-xs text-[#666B7F]">
            {totalStockUnits} total medicine units tracked
          </span>
        </div>

        {/* Visual Multi-Segment Bar */}
        <div className="w-full h-3 rounded-full bg-[#F2F1F8] overflow-hidden flex">
          <div
            style={{ width: `${totalStockUnits > 0 ? (totalExpiredUnits / totalStockUnits) * 100 : 0}%` }}
            className="h-full bg-[#C53030] transition-all"
            title={`Expired: ${totalExpiredUnits} units`}
          />
          <div
            style={{
              width: `${totalStockUnits > 0 ? (critList.reduce((a, b) => a + b.currentStock, 0) / totalStockUnits) * 100 : 0}%`,
            }}
            className="h-full bg-[#EA580C] transition-all"
            title="≤ 30 Days"
          />
          <div
            style={{
              width: `${totalStockUnits > 0 ? (soonList.reduce((a, b) => a + b.currentStock, 0) / totalStockUnits) * 100 : 0}%`,
            }}
            className="h-full bg-[#D97706] transition-all"
            title="31–60 Days"
          />
          <div
            style={{
              width: `${totalStockUnits > 0 ? (watchList.reduce((a, b) => a + b.currentStock, 0) / totalStockUnits) * 100 : 0}%`,
            }}
            className="h-full bg-[#5329D6] transition-all"
            title="61–90 Days"
          />
          <div className="h-full flex-1 bg-[#16A34A]" title="Safe (>90 Days)" />
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#666B7F] pt-1">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C53030]" />
            <span>Expired ({expiredList.length} lots)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" />
            <span>≤ 30 Days ({critList.length} lots)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
            <span>31–60 Days ({soonList.length} lots)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" />
            <span>Safe &gt; 60 Days ({batches.filter((b) => b.daysUntilExpiry > 60).length} lots)</span>
          </div>
        </div>
      </div>

      {/* Segmented Pill Tabs & Search */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter lots by expiry urgency" className="inline-flex items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] overflow-x-auto no-scrollbar w-full xl:w-auto">
          {[
            { id: 'all', label: 'All Lots' },
            { id: 'expired', label: 'Expired', badge: expiredList.length, danger: true },
            { id: '30days', label: '≤ 30 Days (Critical)', badge: critList.length, warning: true },
            { id: '60days', label: '31–60 Days', badge: soonList.length },
            { id: '90days', label: '61–90 Days', badge: watchList.length },
          ].map((tab) => {
            const isActive = urgencyFilter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setUrgencyFilter(tab.id as any)}
                className={`px-3 sm:px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs sm:text-[13px] rounded-[8px] transition-all whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
                  isActive
                    ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                    : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`text-xs px-1.5 py-0.2 rounded-full font-semibold tabular-nums ${
                      isActive
                        ? 'bg-[#EFEBFD] text-[#5329D6]'
                        : tab.danger
                        ? 'bg-[#FDECEC] text-[#C53030]'
                        : 'bg-[#FEF4E4] text-[#B45309]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search medicine, salt, batch #..."
          ariaLabel="Search expiry batches"
          className="w-full xl:w-[280px]"
        />
      </div>

      {/* Mobile Cards (below md) & Desktop Table (md+) */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3" aria-busy="true" aria-label="Scanning inventory shelf-life">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-14 rounded-[12px] bg-[#F6F5FB] animate-pulse" />
            ))}
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="py-12 px-4 text-center flex flex-col items-center justify-center">
            <h3 className="text-[15px] font-semibold text-[#11131E]">
              No lots found in this shelf-life radar tier
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1 max-w-md">
              {searchQuery || urgencyFilter !== 'all'
                ? 'Try clearing your search or switching back to All Lots.'
                : 'Add medicine batches to monitor upcoming expiry dates.'}
            </p>
            {searchQuery || urgencyFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setUrgencyFilter('all');
                }}
                className="mt-4 px-4 py-2 rounded-[10px] border border-[#EAE9F2] text-[13px] font-semibold text-[#5329D6] hover:bg-[#FAF9FE] transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px]"
              >
                Reset Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/batches')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px]"
              >
                <span>Open Batch Ledger</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List (no horizontal scroll) */}
            <div className="md:hidden divide-y divide-[#F2F1F8]">
              {filteredBatches.map((b) => {
                const isExp = b.daysUntilExpiry < 0;
                const isCrit = b.daysUntilExpiry >= 0 && b.daysUntilExpiry <= 30;
                const isSoon = b.daysUntilExpiry > 30 && b.daysUntilExpiry <= 60;
                const hasValidExpiry = Boolean(b.expiryDate && !isNaN(new Date(b.expiryDate).getTime()));

                return (
                  <div
                    key={b.id}
                    className={`p-4 space-y-2.5 ${isExp ? 'bg-[#FDECEC]/25' : isCrit ? 'bg-[#FEF4E4]/25' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-[14px] text-[#11131E]">{b.productName}</div>
                        <div className="font-mono text-xs font-semibold text-[#5329D6] mt-0.5">{b.batchNumber}</div>
                        {b.genericName && <div className="text-xs text-[#666B7F] mt-0.5">{b.genericName}</div>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-[14px] font-bold tabular-nums ${isExp ? 'text-[#C53030]' : 'text-[#11131E]'}`}>
                          {b.currentStock} {b.unit || 'strip'}
                        </div>
                        <div className="text-xs text-[#666B7F] tabular-nums">
                          {formatINR(b.currentStock * b.purchasePrice)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div>
                        {!hasValidExpiry ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2.5 py-0.5 rounded-full">
                            <AlertTriangle size={12} aria-hidden="true" /> Unspecified Expiry
                          </span>
                        ) : isExp ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2.5 py-0.5 rounded-full">
                            <AlertTriangle size={12} aria-hidden="true" /> Expired ({Math.abs(b.daysUntilExpiry)}d ago)
                          </span>
                        ) : isCrit ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] bg-[#FFF1E6] px-2.5 py-0.5 rounded-full">
                            <Clock size={12} aria-hidden="true" /> Critical: {b.daysUntilExpiry}d left
                          </span>
                        ) : isSoon ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] bg-[#FEF4E4] px-2.5 py-0.5 rounded-full">
                            <Clock size={12} aria-hidden="true" /> Warning: {b.daysUntilExpiry}d left
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] bg-[#E8F8EE] px-2.5 py-0.5 rounded-full">
                            <CheckCircle2 size={12} aria-hidden="true" /> Healthy ({b.daysUntilExpiry}d)
                          </span>
                        )}
                      </div>

                      {isExp ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDisposeBatch(b);
                            setDisposeQty(b.currentStock);
                            setDisposeError(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[10px] bg-[#C53030] hover:bg-[#A52424] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Dispose Lot</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate('/pos')}
                          className="inline-flex items-center gap-1 px-3 py-2 min-h-[44px] rounded-[10px] border border-[#EAE9F2] hover:bg-[#FAF9FE] text-[#5329D6] text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <span>FEFO Sale</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px] min-w-[780px]">
                <thead>
                  <tr className="bg-[#FAF9FE] text-[#666B7F] border-b border-[#EFEFF6] text-xs font-semibold">
                    <th className="py-3 px-3 font-semibold">Medicine & Generic Molecule</th>
                    <th className="py-3 px-3 font-semibold">Batch / Lot #</th>
                    <th className="py-3 px-3 font-semibold text-right">Stock</th>
                    <th className="py-3 px-3 font-semibold">Expiry Date</th>
                    <th className="py-3 px-3 font-semibold">Shelf-Life Status</th>
                    <th className="py-3 px-3 font-semibold text-right">Value at Cost</th>
                    <th className="py-3 px-3 font-semibold text-center">Urgent Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1F8]">
                  {filteredBatches.map((b) => {
                    const isExp = b.daysUntilExpiry < 0;
                    const isCrit = b.daysUntilExpiry >= 0 && b.daysUntilExpiry <= 30;
                    const isSoon = b.daysUntilExpiry > 30 && b.daysUntilExpiry <= 60;

                    return (
                      <tr
                        key={b.id}
                        className={`hover:bg-[#FAF9FF] transition-colors ${
                          isExp ? 'bg-[#FDECEC]/25' : isCrit ? 'bg-[#FEF4E4]/25' : ''
                        }`}
                      >
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-[#11131E]">{b.productName}</div>
                          {b.genericName && (
                            <div className="text-xs text-[#5329D6] font-medium">{b.genericName}</div>
                          )}
                          {b.manufacturer && (
                            <div className="text-xs text-[#5A5F75]">Mfr: {b.manufacturer}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono font-bold text-[#11131E]">
                          {b.batchNumber}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <span className={`font-bold tabular-nums ${isExp ? 'text-[#C53030]' : 'text-[#11131E]'}`}>
                            {b.currentStock}
                          </span>{' '}
                          <span className="text-xs text-[#5A5F75]">{b.unit || 'strip'}</span>
                        </td>
                        <td className="py-3.5 px-3">
                          {!b.expiryDate || isNaN(new Date(b.expiryDate).getTime()) ? (
                            <span className="font-semibold text-[#C53030]">
                              No Expiry Specified
                            </span>
                          ) : (
                            <span className="font-medium text-[#11131E]">
                              {new Date(b.expiryDate).toLocaleDateString('en-IN', {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          {!b.expiryDate || isNaN(new Date(b.expiryDate).getTime()) ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2.5 py-0.5 rounded-full">
                              <AlertTriangle size={12} aria-hidden="true" /> Unspecified Expiry (Hazard)
                            </span>
                          ) : isExp ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2.5 py-0.5 rounded-full">
                              <AlertTriangle size={12} aria-hidden="true" /> Expired ({Math.abs(b.daysUntilExpiry)} days ago)
                            </span>
                          ) : isCrit ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] bg-[#FFF1E6] px-2.5 py-0.5 rounded-full">
                              <Clock size={12} aria-hidden="true" /> Critical: {b.daysUntilExpiry} days left
                            </span>
                          ) : isSoon ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] bg-[#FEF4E4] px-2.5 py-0.5 rounded-full">
                              <Clock size={12} aria-hidden="true" /> Warning: {b.daysUntilExpiry} days left
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] bg-[#E8F8EE] px-2.5 py-0.5 rounded-full">
                              <CheckCircle2 size={12} aria-hidden="true" /> Healthy ({b.daysUntilExpiry}d)
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold tabular-nums text-[#11131E]">
                          {formatINR(b.currentStock * b.purchasePrice)}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {isExp ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDisposeBatch(b);
                                setDisposeQty(b.currentStock);
                                setDisposeError(null);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#C53030] hover:bg-[#A52424] text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 size={12} aria-hidden="true" />
                              <span>Dispose Lot</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigate('/pos')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[#EAE9F2] hover:bg-[#FAF9FE] text-[#5329D6] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <span>FEFO Sale</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Disposal Dialog */}
      {disposeBatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="expiry-dispose-modal-title"
          onClick={() => setDisposeBatch(null)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] border border-[#EAE9F2] shadow-xl w-full max-w-md p-6 space-y-4 animate-in zoom-in-95 outline-none"
          >
            <div className="flex items-center gap-2 text-[#C53030] border-b border-[#EAE9F2] pb-3">
              <Trash2 size={20} aria-hidden="true" />
              <h3 id="expiry-dispose-modal-title" className="text-base font-bold text-[#11131E]">
                Confirm Outward Disposal
              </h3>
            </div>

            {disposeError && (
              <div role="alert" className="bg-[#FDECEC] border border-[#F8B4B4] rounded-[10px] px-3 py-2 text-xs text-[#C53030] font-medium">
                {disposeError}
              </div>
            )}

            <form onSubmit={handleDispose} noValidate className="space-y-3.5">
              <p className="text-xs text-[#666B7F]">
                Write off expired units of <strong className="text-[#11131E]">{disposeBatch.productName}</strong> (Batch{' '}
                <span className="font-mono font-bold text-[#11131E]">{disposeBatch.batchNumber}</span>). This will log
                an outward disposal movement in the stock ledger audit trail.
              </p>

              <div>
                <label htmlFor="expiry-dispose-qty" className="block text-xs font-semibold text-[#11131E] mb-1">
                  Units to Write Off
                </label>
                <input
                  id="expiry-dispose-qty"
                  type="number"
                  min="1"
                  max={disposeBatch.currentStock}
                  value={disposeQty}
                  onChange={(e) => setDisposeQty(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#C53030] focus:ring-2 focus:ring-[#C53030]/15"
                  required
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EAE9F2]">
                <button
                  type="button"
                  onClick={() => setDisposeBatch(null)}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] border border-[#EAE9F2] text-xs font-semibold text-[#5A5F75] hover:bg-[#FAF9FE] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] bg-[#C53030] hover:bg-[#A52424] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {submitting ? 'Disposing...' : `Dispose ${disposeQty} Units`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExpiryTrackingPage;
