import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  AlertTriangle,
  Clock,
  Trash2,
  X,
  CheckCircle2,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import { SearchInput } from '../components/common/SearchInput';
import {
  Layers3DIcon,
  Check3DIcon,
  Clock3DIcon,
  Alert3DIcon,
} from '../components/common/Icons3D';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { batchApi, ProductBatch } from '../../api/batchApi';

export const BatchManagementPage: React.FC = () => {
  const { products, suppliers, navigate } = useApp();
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'expiring' | 'expired' | 'depleted'>('all');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDisposeModalOpen, setIsDisposeModalOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<ProductBatch | null>(null);
  const [disposeQty, setDisposeQty] = useState(1);
  const [disposeReason, setDisposeReason] = useState('Expired medicine disposal');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [disposeError, setDisposeError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const isAnyModalOpen = isAddModalOpen || isDisposeModalOpen;

  // Add form state
  const [formData, setFormData] = useState({
    productId: '',
    batchNumber: '',
    manufacturingDate: '',
    expiryDate: '',
    mrp: 0,
    purchasePrice: 0,
    sellingPrice: 0,
    quantity: 10,
    supplierId: '',
    notes: '',
  });

  const [loadError, setLoadError] = useState<string | null>(null);

  const loadBatches = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await batchApi.list();
      setBatches(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Failed to load batches from API:', err);
      setLoadError(err?.message || 'Failed to load batch ledger from server.');
      setBatches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBatches();
  }, [products]);

  useEffect(() => {
    if (isAnyModalOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => modalRef.current?.focus());
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isAnyModalOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isAddModalOpen) setIsAddModalOpen(false);
        if (isDisposeModalOpen) setIsDisposeModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAddModalOpen, isDisposeModalOpen]);

  const showToast = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3500);
  };

  // Metrics (only categorize lots with a genuine valid expiry date; never classify missing expiry as safe)
  const totalLots = batches.length;
  const batchesWithExpiry = batches.filter((b) => b.expiryDate && !isNaN(new Date(b.expiryDate).getTime()));
  const activeLots = batchesWithExpiry.filter((b) => b.currentStock > 0 && b.daysUntilExpiry >= 0).length;
  const expiringSoon = batchesWithExpiry.filter((b) => b.currentStock > 0 && b.daysUntilExpiry >= 0 && b.daysUntilExpiry <= 60).length;
  const expiredLots = batchesWithExpiry.filter((b) => b.currentStock > 0 && b.daysUntilExpiry < 0).length;

  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        b.batchNumber.toLowerCase().includes(q) ||
        b.productName.toLowerCase().includes(q) ||
        b.productSku.toLowerCase().includes(q) ||
        (b.genericName && b.genericName.toLowerCase().includes(q));

      if (!matchSearch) return false;

      const hasValidExpiry = Boolean(b.expiryDate && !isNaN(new Date(b.expiryDate).getTime()));

      if (activeTab === 'active') return b.currentStock > 0 && hasValidExpiry && b.daysUntilExpiry > 60;
      if (activeTab === 'expiring') return b.currentStock > 0 && hasValidExpiry && b.daysUntilExpiry >= 0 && b.daysUntilExpiry <= 60;
      if (activeTab === 'expired') return b.currentStock > 0 && hasValidExpiry && b.daysUntilExpiry < 0;
      if (activeTab === 'depleted') return b.currentStock <= 0;
      return true;
    });
  }, [batches, searchQuery, activeTab]);

  const handleOpenAdd = () => {
    const firstMed = products[0];
    setFormData({
      productId: firstMed?.id || '',
      batchNumber: `B${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      manufacturingDate: new Date().toISOString().slice(0, 10),
      expiryDate: '', // Explicit empty - must be entered by user
      mrp: firstMed?.mrp || firstMed?.sellingPrice || 100,
      purchasePrice: firstMed?.purchasePrice || 60,
      sellingPrice: firstMed?.sellingPrice || 90,
      quantity: 20,
      supplierId: suppliers[0]?.id || '',
      notes: '',
    });
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleProductSelect = (prodId: string) => {
    const p = products.find((x) => x.id === prodId);
    if (!p) return;
    setFormData((prev) => ({
      ...prev,
      productId: prodId,
      mrp: p.mrp || p.sellingPrice || 100,
      purchasePrice: p.purchasePrice || 60,
      sellingPrice: p.sellingPrice || 90,
    }));
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!formData.productId || !formData.batchNumber.trim() || !formData.expiryDate.trim()) {
      setFormError('Please select a medicine, enter a batch number, and provide an expiry date.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await batchApi.create(formData);
      showToast(`Batch ${formData.batchNumber} recorded successfully.`);
      setIsAddModalOpen(false);
      loadBatches();
    } catch (err: any) {
      setFormError(err?.message || 'Unable to save batch. Please check the details and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDispose = (b: ProductBatch) => {
    setSelectedBatch(b);
    setDisposeQty(Math.min(1, b.currentStock));
    setDisposeReason('Expired medicine disposal');
    setDisposeError(null);
    setIsDisposeModalOpen(true);
  };

  const handleConfirmDispose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch || submitting) return;
    if (disposeQty < 1 || disposeQty > selectedBatch.currentStock) {
      setDisposeError(`Enter a quantity between 1 and ${selectedBatch.currentStock}.`);
      return;
    }
    setSubmitting(true);
    setDisposeError(null);
    try {
      await batchApi.dispose(selectedBatch.id, {
        quantity: disposeQty,
        reason: disposeReason,
      });
      showToast(`Disposed ${disposeQty} units from lot ${selectedBatch.batchNumber}.`);
      setIsDisposeModalOpen(false);
      loadBatches();
    } catch (err: any) {
      setDisposeError(err?.message || 'Unable to record disposal. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Toast Notice */}
      {actionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 right-5 z-50 bg-[#11131E] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-medium animate-in slide-in-from-top-2"
        >
          <CheckCircle2 size={16} className="text-[#34D399]" aria-hidden="true" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5329D6] bg-[#EFEBFD] px-2.5 py-0.5 rounded-full">
              Pharmacy Industry
            </span>
            <span className="text-xs text-[#5A5F75]">Lot-wise Stock Ledger</span>
          </div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight mt-1">
            Batch Management
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Monitor drug manufacturing lots, shelf-life expiry dates, MRP compliance, and lot-wise stock.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/expiry')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#FAF9FE] text-[#11131E] border border-[#EAE9F2] text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
          >
            <Clock size={15} className="text-[#5329D6]" aria-hidden="true" />
            <span>Expiry Radar</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <Plus size={16} aria-hidden="true" />
            <span>New Batch Lot</span>
          </button>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<Layers3DIcon size={24} />}
          tone="lavender"
          label="Total Tracked Lots"
          value={totalLots}
          subtext="Master catalog"
        />
        <StatCard
          icon={<Check3DIcon size={24} />}
          tone="mint"
          label="Active In-Stock Lots"
          value={activeLots}
          subtext="Healthy shelf-life"
        />
        <StatCard
          icon={<Clock3DIcon size={24} />}
          tone="cream"
          label="Expiring Soon (≤60 Days)"
          value={expiringSoon}
          subtext="Prioritize FEFO sales"
          onClick={() => setActiveTab('expiring')}
        />
        <StatCard
          icon={<Alert3DIcon size={24} />}
          tone="blue"
          label="Expired Lots"
          value={expiredLots}
          subtext="Requires disposal"
          onClick={() => setActiveTab('expired')}
        />
      </div>

      {/* Error state banner */}
      {loadError && (
        <div role="alert" className="bg-[#FDECEC] border border-[#F8B4B4] rounded-[16px] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#C53030]">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadBatches}
            className="px-3 py-1.5 rounded-[10px] bg-white text-[#C53030] border border-[#F8B4B4] hover:bg-[#FDECEC] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[34px]"
          >
            Retry Loading
          </button>
        </div>
      )}

      {/* Segmented Pill Tabs + Search Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter batches by status" className="inline-flex items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] overflow-x-auto no-scrollbar w-full xl:w-auto">
          {[
            { id: 'all', label: 'All Lots', count: batches.length },
            { id: 'active', label: 'Active', count: activeLots },
            { id: 'expiring', label: 'Expiring Soon', count: expiringSoon },
            { id: 'expired', label: 'Expired', count: expiredLots },
            { id: 'depleted', label: 'Depleted', count: batches.filter((b) => b.currentStock <= 0).length },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 sm:px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs sm:text-[13px] rounded-[8px] transition-all whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
                  isActive
                    ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                    : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`text-xs tabular-nums ${isActive ? 'text-[#5329D6]' : 'text-[#5A5F75]'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search batch #, medicine, molecule..."
          ariaLabel="Search medicine batches"
          className="w-full xl:w-[280px]"
        />
      </div>

      {/* Batches Mobile Cards (below md) & Desktop Table (md+) */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3" aria-busy="true" aria-label="Loading medicine batches">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-14 rounded-[12px] bg-[#F6F5FB] animate-pulse" />
            ))}
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="py-12 px-4 text-center flex flex-col items-center justify-center">
            <h3 className="text-[15px] font-semibold text-[#11131E]">
              {searchQuery || activeTab !== 'all' ? 'No batches match your filters' : 'No medicine batches recorded yet'}
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1 max-w-md">
              {searchQuery || activeTab !== 'all'
                ? 'Try clearing your search query or switching to All Lots.'
                : 'Record your first medicine lot to track expiry dates and FEFO stock.'}
            </p>
            {searchQuery || activeTab !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveTab('all');
                }}
                className="mt-4 px-4 py-2 rounded-[10px] border border-[#EAE9F2] text-[13px] font-semibold text-[#5329D6] hover:bg-[#FAF9FE] transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px]"
              >
                Reset Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px]"
              >
                <Plus size={16} aria-hidden="true" />
                <span>New Batch Lot</span>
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
                  <div key={b.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-[14px] text-[#11131E]">{b.productName}</div>
                        <div className="font-mono text-xs font-semibold text-[#5329D6] mt-0.5">{b.batchNumber}</div>
                        {b.genericName && <div className="text-xs text-[#666B7F] mt-0.5">{b.genericName}</div>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-[14px] font-bold tabular-nums ${b.currentStock <= 5 ? 'text-[#C53030]' : 'text-[#11131E]'}`}>
                          {b.currentStock} {b.unit || 'strip'}
                        </div>
                        <div className="text-xs text-[#666B7F] tabular-nums">{formatINR(b.mrp)}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div>
                        {!hasValidExpiry ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2.5 py-0.5 rounded-full">
                            <AlertTriangle size={12} aria-hidden="true" /> Action Required
                          </span>
                        ) : isExp ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2.5 py-0.5 rounded-full">
                            <AlertTriangle size={12} aria-hidden="true" /> Expired {Math.abs(b.daysUntilExpiry)}d ago
                          </span>
                        ) : isCrit ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] bg-[#FEF4E4] px-2.5 py-0.5 rounded-full">
                            <Clock size={12} aria-hidden="true" /> {b.daysUntilExpiry}d left (Critical)
                          </span>
                        ) : isSoon ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] bg-[#FEF4E4] px-2.5 py-0.5 rounded-full">
                            <Clock size={12} aria-hidden="true" /> {b.daysUntilExpiry}d left
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] bg-[#E8F8EE] px-2.5 py-0.5 rounded-full">
                            <CheckCircle2 size={12} aria-hidden="true" /> Valid ({b.daysUntilExpiry}d)
                          </span>
                        )}
                      </div>

                      {b.currentStock > 0 && (
                        <button
                          type="button"
                          onClick={() => handleOpenDispose(b)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[10px] border border-[#EAE9F2] hover:bg-[#FDECEC] hover:border-[#F8B4B4] text-[#C53030] text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Dispose</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px] min-w-[820px]">
                <thead>
                  <tr className="bg-[#FAF9FE] text-[#666B7F] border-b border-[#EFEFF6] text-xs font-semibold">
                    <th className="py-3 px-3 font-semibold">Batch / Lot #</th>
                    <th className="py-3 px-3 font-semibold">Medicine & Generic Molecule</th>
                    <th className="py-3 px-3 font-semibold text-right">In Stock</th>
                    <th className="py-3 px-3 font-semibold">Expiry Date & Shelf-Life</th>
                    <th className="py-3 px-3 font-semibold">Mfg Date</th>
                    <th className="py-3 px-3 font-semibold text-right">MRP / Selling</th>
                    <th className="py-3 px-3 font-semibold">Supplier / Source</th>
                    <th className="py-3 px-3 font-semibold text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1F8]">
                  {filteredBatches.map((b) => {
                    const isExp = b.daysUntilExpiry < 0;
                    const isCrit = b.daysUntilExpiry >= 0 && b.daysUntilExpiry <= 30;
                    const isSoon = b.daysUntilExpiry > 30 && b.daysUntilExpiry <= 60;

                    return (
                      <tr key={b.id} className="hover:bg-[#FAF9FF] transition-colors">
                        <td className="py-3.5 px-3 font-mono font-bold text-[#11131E]">
                          {b.batchNumber}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-[#11131E]">{b.productName}</div>
                          {b.genericName ? (
                            <div className="text-xs text-[#5329D6] font-medium">{b.genericName}</div>
                          ) : (
                            <div className="text-xs text-[#5A5F75]">{b.productSku}</div>
                          )}
                          {b.manufacturer && (
                            <div className="text-xs text-[#5A5F75]">Mfr: {b.manufacturer}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <span className={`font-bold tabular-nums ${b.currentStock <= 5 ? 'text-[#C53030]' : 'text-[#11131E]'}`}>
                            {b.currentStock}
                          </span>{' '}
                          <span className="text-xs text-[#5A5F75]">{b.unit || 'strip'}</span>
                        </td>
                        <td className="py-3.5 px-3">
                          {!b.expiryDate || isNaN(new Date(b.expiryDate).getTime()) ? (
                            <>
                              <div className="font-semibold text-[#C53030]">
                                No Expiry Specified
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2 py-0.5 rounded-full mt-0.5">
                                <AlertTriangle size={12} aria-hidden="true" /> Action Required
                              </span>
                            </>
                          ) : (
                            <>
                              <div className="font-medium text-[#11131E]">
                                {new Date(b.expiryDate).toLocaleDateString('en-IN', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </div>
                              {isExp ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C53030] bg-[#FDECEC] px-2 py-0.5 rounded-full mt-0.5">
                                  <AlertTriangle size={12} aria-hidden="true" /> Expired {Math.abs(b.daysUntilExpiry)}d ago
                                </span>
                              ) : isCrit ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] bg-[#FEF4E4] px-2 py-0.5 rounded-full mt-0.5">
                                  <Clock size={12} aria-hidden="true" /> {b.daysUntilExpiry} days left (Critical)
                                </span>
                              ) : isSoon ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] bg-[#FEF4E4] px-2 py-0.5 rounded-full mt-0.5">
                                  <Clock size={12} aria-hidden="true" /> {b.daysUntilExpiry} days left
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] bg-[#E8F8EE] px-2 py-0.5 rounded-full mt-0.5">
                                  <CheckCircle2 size={12} aria-hidden="true" /> Valid ({b.daysUntilExpiry}d)
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-[#666B7F]">
                          {b.manufacturingDate
                            ? new Date(b.manufacturingDate).toLocaleDateString('en-IN', {
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—'}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="font-bold text-[#11131E]">{formatINR(b.mrp)}</div>
                          <div className="text-xs text-[#666B7F]">Sell: {formatINR(b.sellingPrice)}</div>
                        </td>
                        <td className="py-3.5 px-3 text-[#666B7F]">
                          {b.supplierName || 'Primary Distributor'}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {b.currentStock > 0 && (
                            <button
                              type="button"
                              onClick={() => handleOpenDispose(b)}
                              title="Disposal / Write-off"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[#EAE9F2] hover:bg-[#FDECEC] hover:border-[#F8B4B4] text-[#C53030] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 size={12} aria-hidden="true" />
                              <span>Dispose</span>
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

      {/* Add New Batch Lot Modal */}
      {isAddModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-batch-modal-title"
          onClick={() => setIsAddModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] border border-[#EAE9F2] shadow-xl w-full max-w-lg p-4 sm:p-6 space-y-4 animate-in zoom-in-95 my-auto max-h-[calc(100vh-1.5rem)] overflow-y-auto outline-none"
          >
            <div className="flex items-center justify-between border-b border-[#EAE9F2] pb-3">
              <div>
                <h3 id="add-batch-modal-title" className="text-base font-bold text-[#11131E]">
                  New Medicine Batch Inward
                </h3>
                <p className="text-xs text-[#666B7F]">Record manufacturing lot, expiry, and initial inward units.</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-lg text-[#666B7F] hover:bg-[#FAF9FE] hover:text-[#11131E] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div role="alert" className="bg-[#FDECEC] border border-[#F8B4B4] rounded-[10px] px-3 py-2 text-xs text-[#C53030] font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveBatch} noValidate className="space-y-3.5">
              <div>
                <label htmlFor="batch-product-select" className="block text-xs font-semibold text-[#11131E] mb-1">
                  Medicine Catalog SKU
                </label>
                <select
                  id="batch-product-select"
                  value={formData.productId}
                  onChange={(e) => handleProductSelect(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                  required
                >
                  <option value="">Select a medicine...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) {p.genericName ? `• ${p.genericName}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="batch-number-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                    Batch / Lot Number
                  </label>
                  <input
                    id="batch-number-input"
                    type="text"
                    value={formData.batchNumber}
                    onChange={(e) => setFormData({ ...formData, batchNumber: e.target.value })}
                    placeholder="e.g. AUG-24B01"
                    className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] font-mono text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="batch-qty-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                    Initial Units Inward
                  </label>
                  <input
                    id="batch-qty-input"
                    type="number"
                    min="0"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="batch-mfg-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                    Manufacturing Date <span className="font-normal text-[#5A5F75]">(Optional)</span>
                  </label>
                  <input
                    id="batch-mfg-input"
                    type="date"
                    value={formData.manufacturingDate}
                    onChange={(e) => setFormData({ ...formData, manufacturingDate: e.target.value })}
                    className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                  />
                </div>
                <div>
                  <label htmlFor="batch-expiry-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                    Expiry Date
                  </label>
                  <input
                    id="batch-expiry-input"
                    type="date"
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="batch-mrp-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                    MRP (₹)
                  </label>
                  <input
                    id="batch-mrp-input"
                    type="number"
                    step="0.01"
                    value={formData.mrp}
                    onChange={(e) => setFormData({ ...formData, mrp: Number(e.target.value) })}
                    className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="batch-selling-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    id="batch-selling-input"
                    type="number"
                    step="0.01"
                    value={formData.sellingPrice}
                    onChange={(e) => setFormData({ ...formData, sellingPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                  />
                </div>
                <div>
                  <label htmlFor="batch-purchase-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                    Purchase Rate (₹)
                  </label>
                  <input
                    id="batch-purchase-input"
                    type="number"
                    step="0.01"
                    value={formData.purchasePrice}
                    onChange={(e) => setFormData({ ...formData, purchasePrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EAE9F2]">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] border border-[#EAE9F2] text-xs font-semibold text-[#5A5F75] hover:bg-[#FAF9FE] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {submitting ? 'Recording...' : 'Record Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Disposal Modal */}
      {isDisposeModalOpen && selectedBatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dispose-batch-modal-title"
          onClick={() => setIsDisposeModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] border border-[#EAE9F2] shadow-xl w-full max-w-md p-6 space-y-4 animate-in zoom-in-95 outline-none"
          >
            <div className="flex items-center justify-between border-b border-[#EAE9F2] pb-3">
              <div className="flex items-center gap-2 text-[#C53030]">
                <Trash2 size={18} aria-hidden="true" />
                <h3 id="dispose-batch-modal-title" className="text-base font-bold text-[#11131E]">
                  Write-off / Dispose Lot
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsDisposeModalOpen(false)}
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-lg text-[#666B7F] hover:bg-[#FAF9FE] hover:text-[#11131E] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {disposeError && (
              <div role="alert" className="bg-[#FDECEC] border border-[#F8B4B4] rounded-[10px] px-3 py-2 text-xs text-[#C53030] font-medium">
                {disposeError}
              </div>
            )}

            <form onSubmit={handleConfirmDispose} noValidate className="space-y-3.5">
              <div className="bg-[#FAF9FE] p-3 rounded-[14px] border border-[#EAE9F2] space-y-1 text-xs">
                <div>
                  <span className="text-[#666B7F]">Medicine:</span>{' '}
                  <span className="font-semibold text-[#11131E]">{selectedBatch.productName}</span>
                </div>
                <div>
                  <span className="text-[#666B7F]">Lot Number:</span>{' '}
                  <span className="font-mono font-bold text-[#11131E]">{selectedBatch.batchNumber}</span>
                </div>
                <div>
                  <span className="text-[#666B7F]">Available Stock:</span>{' '}
                  <span className="font-bold text-[#C53030]">{selectedBatch.currentStock} units</span>
                </div>
              </div>

              <div>
                <label htmlFor="dispose-qty-input" className="block text-xs font-semibold text-[#11131E] mb-1">
                  Quantity to Dispose
                </label>
                <input
                  id="dispose-qty-input"
                  type="number"
                  min="1"
                  max={selectedBatch.currentStock}
                  value={disposeQty}
                  onChange={(e) => setDisposeQty(Number(e.target.value))}
                  className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#C53030] focus:ring-2 focus:ring-[#C53030]/15"
                  required
                />
              </div>

              <div>
                <label htmlFor="dispose-reason-select" className="block text-xs font-semibold text-[#11131E] mb-1">
                  Disposal Reason
                </label>
                <select
                  id="dispose-reason-select"
                  value={disposeReason}
                  onChange={(e) => setDisposeReason(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                >
                  <option value="Expired medicine disposal">Expired medicine disposal</option>
                  <option value="Damaged packaging / seal broken">Damaged packaging / seal broken</option>
                  <option value="Batch recall by manufacturer">Batch recall by manufacturer</option>
                  <option value="Storage temperature excursion">Storage temperature excursion</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EAE9F2]">
                <button
                  type="button"
                  onClick={() => setIsDisposeModalOpen(false)}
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

export default BatchManagementPage;
