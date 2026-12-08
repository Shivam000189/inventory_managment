import React, { useState, useMemo } from 'react';
import {
  Filter,
  Package,
  Layers,
  Search,
  ArrowDownLeft,
  Plus,
  CheckCircle2,
  Clock,
  X,
  Sparkles,
  FileText,
  User,
  Truck,
  Building,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import {
  StockIn3DIcon,
  Layers3DIcon,
  Box3DIcon,
  Suppliers3DIcon,
} from '../components/common/Icons3D';
import { Badge } from '../components/common/Badge';
import { ProductIcon } from '../components/common/ProductIcon';
import { FilterSelect } from '../components/common/FilterSelect';
import { SearchInput } from '../components/common/SearchInput';
import { TableSkeleton } from '../../components/ui/Feedback';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { Product, StockMovement } from '../types';
import { isForeignCategoryForBusiness } from '../../shared/industryConfig';

export const StockInwardPage: React.FC = () => {
  const {
    products,
    stockMovements,
    stockIn,
    suppliers,
    currentUser,
    businessProfile,
    isLoadingBackend,
    navigate,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterReason, setFilterReason] = useState('All');

  // Drawer state for recording Inward
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('Supplier Receipt');
  const [notes, setNotes] = useState('');
  const [drawerError, setDrawerError] = useState('');
  const [drawerSuccess, setDrawerSuccess] = useState('');

  // Filter movements to only Inward types
  const inwardMovements = useMemo(() => {
    return stockMovements.filter((m) => {
      const isPositive = m.qtyDelta > 0;
      const typeLower = (m.type || '').toLowerCase();
      const isExplicitIn =
        typeLower.includes('in') ||
        typeLower.includes('receipt') ||
        typeLower.includes('purchase') ||
        typeLower.includes('return') ||
        typeLower.includes('initial');
      return isPositive || isExplicitIn;
    });
  }, [stockMovements]);

  // Computed metrics for 4 Stat Cards
  const totalInwardEntries = inwardMovements.length;
  const totalInwardUnits = inwardMovements.reduce(
    (sum, m) => sum + Math.max(0, m.qtyDelta),
    0
  );
  const totalInwardValue = inwardMovements.reduce(
    (sum, m) => sum + (m.amount || 0),
    0
  );
  const activeSuppliersCount = suppliers.length;

  // Filtered table data
  const filteredMovements = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return inwardMovements.filter((m) => {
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
  }, [inwardMovements, searchQuery, filterReason]);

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

  // Store products filtered by industry context
  const storeProducts = useMemo(() => {
    const relevant = products.filter((p) => !isForeignCategoryForBusiness(p.category, businessProfile));
    return relevant.length > 0 ? relevant : products;
  }, [products, businessProfile]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId),
    [products, selectedProductId]
  );

  const handleOpenDrawer = () => {
    setSelectedProductId(storeProducts[0]?.id || products[0]?.id || '');
    setQuantity('');
    setReference(`IN-${Date.now().toString().slice(-5)}`);
    setReason('Supplier Receipt');
    setNotes('');
    setDrawerError('');
    setDrawerSuccess('');
    setIsDrawerOpen(true);
  };

  const handleSubmitInward = (e: React.FormEvent) => {
    e.preventDefault();
    setDrawerError('');
    setDrawerSuccess('');

    if (!selectedProductId) {
      setDrawerError('Please select a product.');
      return;
    }
    const numQty = typeof quantity === 'number' ? quantity : parseInt(quantity, 10);
    if (isNaN(numQty) || numQty <= 0) {
      setDrawerError('Please enter a valid positive quantity.');
      return;
    }

    try {
      const noteWithReason = `${reason}${notes ? ` - ${notes}` : ''}`;
      stockIn(selectedProductId, numQty, reference || 'STK-IN', noteWithReason);
      setDrawerSuccess(`Successfully added +${numQty} units inward!`);
      setTimeout(() => {
        setIsDrawerOpen(false);
      }, 1200);
    } catch (err: any) {
      setDrawerError(err?.message || 'Failed to record stock inward.');
    }
  };

  const filterPills = [
    'All',
    'Supplier Receipt',
    'Purchase Order',
    'Customer Return',
    'Production Intake',
    'Transfer In',
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Stock Inward
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Record, verify, and trace incoming supplier shipments, purchase deliveries, and customer returns.
          </p>
        </div>

        {/* Action Button */}
        <div className="w-full sm:w-auto flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleOpenDrawer}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[38px] bg-[#5329D6] hover:bg-[#451EB8] text-white font-semibold text-[13px] rounded-[10px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Record Inward</span>
          </button>
        </div>
      </div>

      {/* 4 StatCards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<StockIn3DIcon size={24} />}
          tone="lavender"
          label="Inward Entries"
          value={totalInwardEntries.toLocaleString('en-IN')}
          subtext={`${totalInwardEntries} recorded transactions`}
        />
        <StatCard
          icon={<Layers3DIcon size={24} />}
          tone="cream"
          label="Total Units Inward"
          value={totalInwardUnits.toLocaleString('en-IN')}
          subtext="Total received units"
        />
        <StatCard
          icon={<Box3DIcon size={24} />}
          tone="blue"
          label="Inward Valuation"
          value={formatINR(totalInwardValue)}
          subtext="Purchase cost value"
        />
        <StatCard
          icon={<Suppliers3DIcon size={24} />}
          tone="mint"
          label="Active Suppliers"
          value={activeSuppliersCount}
          subtext={`${activeSuppliersCount} registered vendors`}
        />
      </div>

      {/* Full-Width Filter Bar Card (matching port 3000) */}
      <div className="bg-white border border-[#EAE9F2] rounded-[15px] p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search product, SKU, reference, user..."
          ariaLabel="Search stock inward entries"
          className="flex-1 min-w-0"
        />

        <FilterSelect
          value={filterReason}
          onChange={setFilterReason}
          icon={<Filter size={14} />}
          ariaLabel="Filter by inward type"
          className="w-full sm:w-[200px] shrink-0"
          options={[
            { value: 'All', label: 'All Inward Types' },
            { value: 'Supplier Receipt', label: 'Supplier Receipt' },
            { value: 'Purchase Order', label: 'Purchase Order Delivery' },
            { value: 'Customer Return', label: 'Customer Return' },
            { value: 'Production Intake', label: 'Production Intake' },
            { value: 'Transfer In', label: 'Transfer In' },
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
            <div className="w-12 h-12 rounded-full bg-[#DCF5E6] text-[#15803D] flex items-center justify-center mb-3">
              <ArrowDownLeft size={22} aria-hidden="true" />
            </div>
            <h3 className="text-[16px] font-semibold text-[#11131E] text-center w-full">
              No Inward Movements Found
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1.5 max-w-md mx-auto text-center w-full leading-relaxed">
              {searchQuery || filterReason !== 'All'
                ? 'Try adjusting your search criteria or filter pills.'
                : 'No incoming shipments recorded yet. Click "Record Inward" to log your first receipt.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#EFEFF6] bg-[#FAF9FE] text-[12px] font-semibold text-[#666B7F]">
                  <th className="py-3 px-4">Product / Item</th>
                  <th className="py-3 px-4">Reference / Receipt</th>
                  <th className="py-3 px-4">Type / Source</th>
                  <th className="py-3 px-4 text-right">Qty Received</th>
                  <th className="py-3 px-4 text-right">Balance After</th>
                  <th className="py-3 px-4 text-right">Valuation</th>
                  <th className="py-3 px-4">Logged By / Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F1F8] text-[13.5px] text-[#11131E]">
                {filteredMovements.map((m) => {
                  const product = getProduct(m.productId, m.sku);
                  const categoryName = product?.category || 'General';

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
                          {m.reference || 'IN-RECEIPT'}
                        </span>
                      </td>

                      {/* Type / Source */}
                      <td className="py-3 px-4">
                        <span className="text-[12px] font-semibold text-[#15803D] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full inline-block">
                          {m.type || 'Stock In'}
                        </span>
                      </td>

                      {/* Qty Received */}
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center font-semibold text-[#15803D] bg-[#ECFDF5] px-2 py-0.5 rounded text-[12px] tabular-nums">
                          +{Math.abs(m.qtyDelta)} units
                        </span>
                      </td>

                      {/* Balance After */}
                      <td className="py-3 px-4 text-right font-semibold text-[#0B0F1A] tabular-nums">
                        {m.balanceAfter?.toLocaleString('en-IN') ?? '-'}
                      </td>

                      {/* Valuation */}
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

      {/* Slide-over Right Drawer for Inward */}
      {isDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inward-drawer-title"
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
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#ECFDF5] text-[#15803D]">
                    <ArrowDownLeft size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="inward-drawer-title" className="text-[16px] font-semibold text-[#0B0F1A]">
                      Record Stock Inward
                    </h2>
                    <p className="text-[12px] text-[#4C5564]">
                      Add received inventory quantities to the ledger
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Close inward drawer"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0B0F1A] hover:bg-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {/* Drawer Body / Form */}
              <form onSubmit={handleSubmitInward} className="flex-1 overflow-y-auto p-5 space-y-4">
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
                    Select Product *
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku || 'No SKU'}) - Current: {p.stock} units
                      </option>
                    ))}
                  </select>
                </div>

                {/* Quantity */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Quantity Received *
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 50"
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))
                    }
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                    required
                  />
                </div>

                {/* Reference / Invoice */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Reference / PO / GRN No.
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. PO-2026-001 or INV-4491"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  />
                </div>

                {/* Reason */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Inward Source / Reason
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  >
                    <option value="Supplier Receipt">Supplier Receipt</option>
                    <option value="Purchase Order Delivery">Purchase Order Delivery</option>
                    <option value="Customer Return">Customer Return</option>
                    <option value="Production Intake">Production Intake</option>
                    <option value="Transfer In">Transfer In</option>
                    <option value="Opening Stock">Opening Stock / Initial</option>
                  </select>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Remarks / Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Add batch info, courier receipt number, or inspection notes..."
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
                    Confirm Inward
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

