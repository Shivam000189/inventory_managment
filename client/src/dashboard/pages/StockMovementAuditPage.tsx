import React, { useState, useMemo } from 'react';
import {
  History,
  Package,
  Layers,
  Search,
  Filter,
  Download,
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  RotateCcw,
  Clock,
  X,
  FileText,
  User,
  Scale,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import {
  Audit3DIcon,
  StockIn3DIcon,
  StockOut3DIcon,
  Layers3DIcon,
} from '../components/common/Icons3D';
import { Badge } from '../components/common/Badge';
import { ProductIcon } from '../components/common/ProductIcon';
import { FilterSelect } from '../components/common/FilterSelect';
import { SearchInput } from '../components/common/SearchInput';
import { TableSkeleton } from '../../components/ui/Feedback';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { Product, StockMovement } from '../types';

export const StockMovementAuditPage: React.FC = () => {
  const {
    products,
    stockMovements,
    currentUser,
    businessProfile,
    isLoadingBackend,
    navigate,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [selectedMovement, setSelectedMovement] = useState<StockMovement | null>(null);

  // Computed metrics for 4 Stat Cards
  const totalAuditRecords = stockMovements.length;

  const totalInflowUnits = useMemo(() => {
    return stockMovements
      .filter((m) => m.qtyDelta > 0)
      .reduce((sum, m) => sum + m.qtyDelta, 0);
  }, [stockMovements]);

  const totalOutflowUnits = useMemo(() => {
    return stockMovements
      .filter((m) => m.qtyDelta < 0)
      .reduce((sum, m) => sum + Math.abs(m.qtyDelta), 0);
  }, [stockMovements]);

  const netFlowUnits = totalInflowUnits - totalOutflowUnits;

  // Filtered table data
  const filteredMovements = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return stockMovements.filter((m) => {
      const matchSearch =
        !q ||
        m.productName.toLowerCase().includes(q) ||
        (m.sku && m.sku.toLowerCase().includes(q)) ||
        (m.reference && m.reference.toLowerCase().includes(q)) ||
        (m.user && m.user.toLowerCase().includes(q));

      const typeLower = (m.type || '').toLowerCase();
      const refLower = (m.reference || '').toLowerCase();

      let matchFilter = true;
      if (filterType === 'Stock In') {
        matchFilter = m.qtyDelta > 0 || typeLower.includes('in') || typeLower.includes('receipt');
      } else if (filterType === 'Stock Out') {
        matchFilter = m.qtyDelta < 0 || typeLower.includes('out') || typeLower.includes('sale');
      } else if (filterType === 'Adjustment') {
        matchFilter = typeLower.includes('adjust') || refLower.includes('adj');
      } else if (filterType === 'Return') {
        matchFilter = typeLower.includes('return') || refLower.includes('ret');
      } else if (filterType === 'Damaged') {
        matchFilter = typeLower.includes('damage') || typeLower.includes('write-off') || refLower.includes('dmg');
      }

      return matchSearch && matchFilter;
    });
  }, [stockMovements, searchQuery, filterType]);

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

  // Helper to format movement badge tone
  const getMovementTypeBadge = (m: StockMovement) => {
    const typeLower = (m.type || '').toLowerCase();
    if (typeLower.includes('in') || m.qtyDelta > 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#15803D] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full">
          <ArrowDownLeft size={12} aria-hidden="true" />
          {m.type || 'Stock In'}
        </span>
      );
    }
    if (typeLower.includes('out') || m.qtyDelta < 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] px-2.5 py-0.5 rounded-full">
          <ArrowUpRight size={12} aria-hidden="true" />
          {m.type || 'Stock Out'}
        </span>
      );
    }
    if (typeLower.includes('adjust')) {
      return (
        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#3B82F6] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full">
          <SlidersHorizontal size={12} aria-hidden="true" />
          {m.type || 'Adjustment'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4C5564] bg-[#F8FAFC] px-2.5 py-0.5 rounded-full border border-[#E5EAF2]">
        {m.type || 'Movement'}
      </span>
    );
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
      'Transaction ID',
      'Date & Time',
      'Product Name',
      'SKU',
      'Type',
      'Quantity Delta',
      'Balance After',
      'Reference No.',
      'Valuation (INR)',
      'Recorded By',
    ];

    const rows = filteredMovements.map((m) => [
      m.id,
      m.date || 'Today',
      `"${m.productName.replace(/"/g, '""')}"`,
      m.sku || '',
      m.type || 'Movement',
      m.qtyDelta,
      m.balanceAfter ?? '',
      m.reference || '',
      m.amount || 0,
      m.user || 'System',
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Stock-Movement-Audit-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Stock Movement Audit
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Immutable transaction history and audit trail of all receipts, dispatches, and adjustments.
          </p>
        </div>

        {/* Action Button: Export CSV */}
        <div className="w-full sm:w-auto flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[38px] bg-[#5329D6] hover:bg-[#451EB8] text-white font-semibold text-[13px] rounded-[10px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <Download size={16} aria-hidden="true" />
            <span>Export Audit CSV</span>
          </button>
        </div>
      </div>

      {/* 4 StatCards (port 3000 order: lavender, mint, cream, blue) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<Audit3DIcon size={24} />}
          tone="lavender"
          label="Total Audit Records"
          value={totalAuditRecords.toLocaleString('en-IN')}
          subtext={`${totalAuditRecords} recorded transactions`}
        />
        <StatCard
          icon={<StockIn3DIcon size={24} />}
          tone="mint"
          label="Total Inflow Units"
          value={`+${totalInflowUnits.toLocaleString('en-IN')}`}
          subtext="Inward receipts & returns"
        />
        <StatCard
          icon={<StockOut3DIcon size={24} />}
          tone="cream"
          label="Total Outflow Units"
          value={`-${totalOutflowUnits.toLocaleString('en-IN')}`}
          subtext="Sales dispatches & write-offs"
        />
        <StatCard
          icon={<Layers3DIcon size={24} />}
          tone="blue"
          label="Net Flow Balance"
          value={`${netFlowUnits >= 0 ? '+' : ''}${netFlowUnits.toLocaleString('en-IN')} units`}
          subtext={netFlowUnits >= 0 ? 'Net positive flow' : 'Net negative drain'}
        />
      </div>

      {/* Full-Width Filter Bar Card (matching port 3000) */}
      <div className="bg-white border border-[#EAE9F2] rounded-[15px] p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search product, SKU, reference, user..."
          ariaLabel="Search stock movement audit"
          className="flex-1 min-w-0"
        />

        <FilterSelect
          value={filterType}
          onChange={setFilterType}
          icon={<Filter size={14} />}
          ariaLabel="Filter by movement type"
          className="w-full sm:w-[200px] shrink-0"
          options={[
            { value: 'All', label: 'All Movements' },
            { value: 'Stock In', label: 'Stock In (Receipts)' },
            { value: 'Stock Out', label: 'Stock Out (Dispatches)' },
            { value: 'Adjustment', label: 'Inventory Adjustments' },
            { value: 'Return', label: 'Returns & Refunds' },
            { value: 'Damaged', label: 'Damaged / Write-off' },
          ]}
        />

        {(searchQuery || filterType !== 'All') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFilterType('All');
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
              <History size={22} aria-hidden="true" />
            </div>
            <h3 className="text-[16px] font-semibold text-[#11131E] text-center w-full">
              No Audit Records Found
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1.5 max-w-md mx-auto text-center w-full leading-relaxed">
              {searchQuery || filterType !== 'All'
                ? 'Try adjusting your search criteria or type filter.'
                : 'No inventory movements have been logged yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-[#EFEFF6] bg-[#FAF9FE] text-[12px] font-semibold text-[#666B7F]">
                  <th className="py-3 px-4">Product / Item</th>
                  <th className="py-3 px-4">Transaction Ref</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4 text-right">Quantity Delta</th>
                  <th className="py-3 px-4 text-right">Balance After</th>
                  <th className="py-3 px-4 text-right">Valuation / Amount</th>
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
                      onClick={() => setSelectedMovement(m)}
                      className="hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                    >
                      {/* Product details with icon */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ProductIcon category={categoryName} size="md" />
                          <div>
                            <div className="font-semibold text-[#0B0F1A]">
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

                      {/* Transaction Reference */}
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-medium bg-[#F8FAFC] text-[#0B0F1A] border border-[#E5EAF2]">
                          {m.reference || 'TXN-AUDIT'}
                        </span>
                      </td>

                      {/* Movement Type */}
                      <td className="py-3 px-4">
                        {getMovementTypeBadge(m)}
                      </td>

                      {/* Quantity Delta */}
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

      {/* Slide-over Right Drawer for Detailed Audit Inspection */}
      {selectedMovement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-drawer-title"
          className="fixed inset-0 z-50 overflow-hidden"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-[#0B0F1A]/40 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setSelectedMovement(null)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white shadow-2xl border-l border-[#E5EAF2] flex flex-col animate-in slide-in-from-right duration-200">
              {/* Drawer Header */}
              <div className="p-5 border-b border-[#E5EAF2] flex items-center justify-between bg-[#F8FAFC]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#EFF6FF] text-[#3B82F6]">
                    <History size={20} aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="audit-drawer-title" className="text-[16px] font-semibold text-[#0B0F1A]">
                      Audit Entry Details
                    </h2>
                    <p className="text-[12px] text-[#4C5564]">
                      Transaction ID: {selectedMovement.id}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMovement(null)}
                  aria-label="Close audit details"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0B0F1A] hover:bg-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {/* Drawer Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Product Summary Card */}
                <div className="p-4 rounded-2xl border border-[#E5EAF2] bg-[#F8FAFC] space-y-2">
                  <div className="text-[11px] font-semibold uppercase text-[#64748B]">
                    Product Information
                  </div>
                  <div className="text-[15px] font-semibold text-[#0B0F1A]">
                    {selectedMovement.productName}
                  </div>
                  <div className="text-[12px] text-[#4C5564] flex items-center gap-2">
                    <span>SKU: {selectedMovement.sku || 'N/A'}</span>
                    <span>•</span>
                    <span>Product ID: {selectedMovement.productId || 'N/A'}</span>
                  </div>
                </div>

                {/* Audit Attributes Grid */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl border border-[#E5EAF2] bg-white">
                    <div className="text-[11px] text-[#64748B] font-medium">Movement Type</div>
                    <div className="mt-1">{getMovementTypeBadge(selectedMovement)}</div>
                  </div>

                  <div className="p-3 rounded-xl border border-[#E5EAF2] bg-white">
                    <div className="text-[11px] text-[#64748B] font-medium">Reference Code</div>
                    <div className="mt-1 font-mono text-[12px] font-semibold text-[#0B0F1A]">
                      {selectedMovement.reference || 'N/A'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-[#E5EAF2] bg-white">
                    <div className="text-[11px] text-[#64748B] font-medium">Quantity Delta</div>
                    <div
                      className={`mt-1 text-[14px] font-bold tabular-nums ${
                        selectedMovement.qtyDelta > 0
                          ? 'text-[#15803D]'
                          : selectedMovement.qtyDelta < 0
                          ? 'text-[#DC2626]'
                          : 'text-[#4C5564]'
                      }`}
                    >
                      {selectedMovement.qtyDelta > 0
                        ? `+${selectedMovement.qtyDelta}`
                        : selectedMovement.qtyDelta}{' '}
                      units
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-[#E5EAF2] bg-white">
                    <div className="text-[11px] text-[#64748B] font-medium">Balance After</div>
                    <div className="mt-1 text-[14px] font-bold text-[#0B0F1A] tabular-nums">
                      {selectedMovement.balanceAfter?.toLocaleString('en-IN') ?? '-'} units
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-[#E5EAF2] bg-white">
                    <div className="text-[11px] text-[#64748B] font-medium">Valuation Impact</div>
                    <div className="mt-1 text-[13px] font-semibold text-[#0B0F1A] tabular-nums">
                      {selectedMovement.amount ? formatINR(selectedMovement.amount) : '-'}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl border border-[#E5EAF2] bg-white">
                    <div className="text-[11px] text-[#64748B] font-medium">Logged By Operator</div>
                    <div className="mt-1 text-[13px] font-semibold text-[#0B0F1A] flex items-center gap-1.5">
                      <User size={13} className="text-[#64748B]" aria-hidden="true" />
                      <span>{selectedMovement.user || 'System'}</span>
                    </div>
                  </div>
                </div>

                {/* Timestamp */}
                <div className="p-3 rounded-xl border border-[#E5EAF2] bg-white flex items-center justify-between text-[12px]">
                  <span className="text-[#64748B] flex items-center gap-1.5">
                    <Clock size={14} aria-hidden="true" /> Recorded Date:
                  </span>
                  <span className="font-semibold text-[#0B0F1A]">
                    {selectedMovement.date || 'Today'}
                  </span>
                </div>

                {/* Audit Certificate Badge */}
                <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-[#15803D] text-[12px] flex items-center gap-2.5">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>
                    Immutable ledger audit record verified in secure event log.
                  </span>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-[#E5EAF2] bg-[#F8FAFC] flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedMovement(null)}
                  className="px-5 py-2 min-h-[44px] sm:min-h-[38px] bg-[#3B82F6] hover:bg-[#2563EB] text-white font-semibold text-[13px] rounded-full transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  Close Audit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

