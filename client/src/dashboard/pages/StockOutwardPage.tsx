import React, { useState, useMemo } from 'react';
import {
  Filter,
  Package,
  Layers,
  Search,
  ArrowUpRight,
  Minus,
  CheckCircle2,
  Clock,
  X,
  AlertTriangle,
  FileText,
  User,
  Truck,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import {
  StockOut3DIcon,
  Layers3DIcon,
  PaymentCoin3DIcon,
  Alert3DIcon,
} from '../components/common/Icons3D';
import { Badge } from '../components/common/Badge';
import { ProductIcon } from '../components/common/ProductIcon';
import { FilterSelect } from '../components/common/FilterSelect';
import { SearchInput } from '../components/common/SearchInput';
import { TableSkeleton } from '../../components/ui/Feedback';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { Product, StockMovement } from '../types';

export const StockOutwardPage: React.FC = () => {
  const {
    products,
    stockMovements,
    stockOut,
    currentUser,
    businessProfile,
    isLoadingBackend,
    navigate,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterReason, setFilterReason] = useState('All');

  // Drawer state for recording Outward
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('Sales Dispatch');
  const [notes, setNotes] = useState('');
  const [drawerError, setDrawerError] = useState('');
  const [drawerSuccess, setDrawerSuccess] = useState('');

  // Filter movements to only Outward types
  const outwardMovements = useMemo(() => {
    return stockMovements.filter((m) => {
      const isNegative = m.qtyDelta < 0;
      const typeLower = (m.type || '').toLowerCase();
      const isExplicitOut =
        typeLower.includes('out') ||
        typeLower.includes('sale') ||
        typeLower.includes('dispatch') ||
        typeLower.includes('write-off') ||
        typeLower.includes('damage') ||
        typeLower.includes('loss');
      return isNegative || isExplicitOut;
    });
  }, [stockMovements]);

  // Selected product object for drawer
  const selectedProduct = useMemo(() => {
    return products.find((p) => p.id === selectedProductId) || products[0];
  }, [products, selectedProductId]);

  // Computed metrics for 4 Stat Cards
  const totalOutwardEntries = outwardMovements.length;
  const totalOutwardUnits = outwardMovements.reduce(
    (sum, m) => sum + Math.abs(m.qtyDelta),
    0
  );
  const totalOutwardValue = outwardMovements.reduce(
    (sum, m) => sum + (m.amount || 0),
    0
  );
  const lowStockItemsCount = products.filter(
    (p) => p.stock > 0 && p.stock <= p.reorderLevel
  ).length;

  // Filtered table data
  const filteredMovements = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return outwardMovements.filter((m) => {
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
  }, [outwardMovements, searchQuery, filterReason]);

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
    setSelectedProductId(products[0]?.id || '');
    setQuantity('');
    setReference(`OUT-${Date.now().toString().slice(-5)}`);
    setReason('Sales Dispatch');
    setNotes('');
    setDrawerError('');
    setDrawerSuccess('');
    setIsDrawerOpen(true);
  };

  const handleSubmitOutward = (e: React.FormEvent) => {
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

    const currentStock = selectedProduct ? selectedProduct.stock : 0;
    if (numQty > currentStock) {
      setDrawerError(
        `Quantity (${numQty}) exceeds available stock (${currentStock} units).`
      );
      return;
    }

    try {
      const noteWithReason = `${reason}${notes ? ` - ${notes}` : ''}`;
      stockOut(selectedProductId, numQty, reason, noteWithReason);
      setDrawerSuccess(`Successfully logged -${numQty} units outward!`);
      setTimeout(() => {
        setIsDrawerOpen(false);
      }, 1200);
    } catch (err: any) {
      setDrawerError(err?.message || 'Failed to record stock outward.');
    }
  };

  const filterPills = [
    'All',
    'Sales Dispatch',
    'Damaged / Write-off',
    'Vendor Return',
    'Transfer Out',
    'Loss / Adjustment',
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Stock Outward
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Record, dispatch, and trace outgoing sales shipments, customer deliveries, and stock write-offs.
          </p>
        </div>

        {/* Action Button */}
        <div className="w-full sm:w-auto flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleOpenDrawer}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[38px] bg-[#5329D6] hover:bg-[#451EB8] text-white font-semibold text-[13px] rounded-[10px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <Minus size={16} aria-hidden="true" />
            <span>Record Outward</span>
          </button>
        </div>
      </div>

      {/* 4 StatCards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<StockOut3DIcon size={24} />}
          tone="lavender"
          label="Outward Entries"
          value={totalOutwardEntries.toLocaleString('en-IN')}
          subtext={`${totalOutwardEntries} recorded dispatches`}
        />
        <StatCard
          icon={<Layers3DIcon size={24} />}
          tone="cream"
          label="Total Units Outward"
          value={totalOutwardUnits.toLocaleString('en-IN')}
          subtext="Total dispatched units"
        />
        <StatCard
          icon={<PaymentCoin3DIcon size={24} />}
          tone="blue"
          label="Outward Valuation"
          value={formatINR(totalOutwardValue)}
          subtext="Cumulative sales value"
        />
        <StatCard
          icon={<Alert3DIcon size={24} />}
          tone="mint"
          label="Low Stock Risk"
          value={lowStockItemsCount}
          subtext={`${lowStockItemsCount} items near threshold`}
        />
      </div>

      {/* Full-Width Filter Bar Card (matching port 3000) */}
      <div className="bg-white border border-[#EAE9F2] rounded-[15px] p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search product, SKU, reference, user..."
          ariaLabel="Search stock outward entries"
          className="flex-1 min-w-0"
        />

        <FilterSelect
          value={filterReason}
          onChange={setFilterReason}
          icon={<Filter size={14} />}
          ariaLabel="Filter by outward type"
          className="w-full sm:w-[200px] shrink-0"
          options={[
            { value: 'All', label: 'All Outward' },
            { value: 'Sales Dispatch', label: 'Sales Dispatch' },
            { value: 'Damaged / Write-off', label: 'Damaged / Write-off' },
            { value: 'Vendor Return', label: 'Vendor Return' },
            { value: 'Transfer Out', label: 'Transfer Out' },
            { value: 'Loss / Adjustment', label: 'Loss / Adjustment' },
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
            <div className="w-12 h-12 rounded-full bg-[#FDECEC] text-[#C53030] flex items-center justify-center mb-3">
              <ArrowUpRight size={22} aria-hidden="true" />
            </div>
            <h3 className="text-[16px] font-semibold text-[#11131E] text-center w-full">
              No Outward Movements Found
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1.5 max-w-md mx-auto text-center w-full leading-relaxed">
              {searchQuery || filterReason !== 'All'
                ? 'Try adjusting your search criteria or filter pills.'
                : 'No outbound shipments recorded yet. Click "Record Outward" to log your first dispatch.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#EFEFF6] bg-[#FAF9FE] text-[12px] font-semibold text-[#666B7F]">
                  <th className="py-3 px-4">Product / Item</th>
                  <th className="py-3 px-4">Reference / Order</th>
                  <th className="py-3 px-4">Type / Reason</th>
                  <th className="py-3 px-4 text-right">Qty Dispatched</th>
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
                            <div className="text-[11px] text-[#64748B] flex items-center gap-1.5">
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
                          {m.reference || 'OUT-DISPATCH'}
                        </span>
                      </td>

                      {/* Type / Reason */}
                      <td className="py-3 px-4">
                        <span className="text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] px-2.5 py-0.5 rounded-full inline-block">
                          {m.type || 'Stock Out'}
                        </span>
                      </td>

                      {/* Qty Dispatched */}
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center font-semibold text-[#DC2626] bg-[#FEF2F2] px-2 py-0.5 rounded text-[12px] tabular-nums">
                          -{Math.abs(m.qtyDelta)} units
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

      {/* Slide-over Right Drawer for Outward */}
      {isDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="outward-drawer-title"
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
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#FEF2F2] text-[#DC2626]">
                    <ArrowUpRight size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="outward-drawer-title" className="text-[16px] font-semibold text-[#0B0F1A]">
                      Record Stock Outward
                    </h2>
                    <p className="text-[12px] text-[#4C5564]">
                      Deduct dispatched or damaged inventory from the ledger
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Close outward drawer"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0B0F1A] hover:bg-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {/* Drawer Body / Form */}
              <form onSubmit={handleSubmitOutward} className="flex-1 overflow-y-auto p-5 space-y-4">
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
                        {p.name} ({p.sku || 'No SKU'}) - Available: {p.stock} units
                      </option>
                    ))}
                  </select>
                  {selectedProduct && (
                    <div className="mt-1.5 text-[11px] text-[#64748B] flex items-center gap-2">
                      <span>Available on hand:</span>
                      <span className="font-semibold text-[#0B0F1A]">
                        {selectedProduct.stock} units
                      </span>
                    </div>
                  )}
                </div>

                {/* Quantity */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Quantity Dispatched *
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 10"
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))
                    }
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                    required
                  />
                </div>

                {/* Reference / Order */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Reference / Dispatch / Order No.
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. DISP-2026-004 or INV-1092"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  />
                </div>

                {/* Reason */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Outward Reason / Destination
                  </label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-[#E5EAF2] rounded-xl text-[13px] text-[#0B0F1A] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 focus:bg-white"
                  >
                    <option value="Sales Dispatch">Sales Dispatch</option>
                    <option value="Damaged / Write-off">Damaged / Write-off</option>
                    <option value="Vendor Return">Vendor Return</option>
                    <option value="Transfer Out">Transfer Out</option>
                    <option value="Sample / Promotion">Sample / Promotion</option>
                    <option value="Loss / Adjustment">Loss / Stock Adjustment</option>
                  </select>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#0B0F1A] mb-1.5">
                    Remarks / Notes
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Add delivery tracking, customer reference, or reason for write-off..."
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
                    Confirm Outward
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

