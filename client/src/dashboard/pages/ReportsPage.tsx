import React, { useState, useEffect, useCallback } from 'react';
import {
  FileBarChart,
  Download,
  TrendingUp,
  Percent,
  Layers,
  DollarSign,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import {
  PaymentCoin3DIcon,
  Pos3DIcon,
  Reports3DIcon,
  Box3DIcon,
  Clock3DIcon,
  Check3DIcon,
} from '../components/common/Icons3D';
import { StatGridSkeleton, ChartSkeleton } from '../../components/ui/Feedback';
import { DateRangePicker } from '../components/common/DateRangePicker';
import { useApp } from '../context/AppContext';
import { formatINR, downloadCSV } from '../lib/formatters';
import { reportsApi } from '../lib/api';

export const ReportsPage: React.FC = () => {
  const {
    bills,
    products,
    users,
    selectedDateRange,
    setSelectedDateRange,
  } = useApp();

  const [activeTab, setActiveTab] = useState<
    'sales' | 'valuation' | 'profit' | 'salesperson' | 'tax'
  >('sales');

  const [backendSummary, setBackendSummary] = useState<any | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [isStaleSummary, setIsStaleSummary] = useState<boolean>(false);

  const fetchSummary = useCallback(async () => {
    setIsLoadingSummary(true);
    setSummaryError(null);
    try {
      const data = await reportsApi.summary();
      setBackendSummary(data);
      setIsStaleSummary(false);
    } catch (err: any) {
      setSummaryError(err?.message || 'Failed to sync report summary from backend.');
      // If we already had data, mark it as stale
      if (backendSummary) {
        setIsStaleSummary(true);
      }
    } finally {
      setIsLoadingSummary(false);
    }
  }, [backendSummary]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleExportCSV = () => {
    if (!backendSummary) {
      alert('Authoritative financial report is currently unavailable. Please reconnect before exporting financial data.');
      return;
    }

    const todayStr = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const periodStr = selectedDateRange ? String(selectedDateRange).replace(/_/g, ' ').toUpperCase() : 'ALL TIME';
    const timestamp = new Date().toISOString().slice(0, 10);

    if (activeTab === 'sales') {
      const headers = ['Invoice Number', 'Date', 'Customer', 'Items Count', 'Payment Method', 'Status', 'Total (INR)'];
      const rows = bills.map((b) => [
        b.billNumber,
        b.date,
        b.customerName,
        b.items.length,
        b.paymentMethod,
        b.status,
        b.total,
      ]);
      downloadCSV(`Inventory-sales-report-${timestamp}`, headers, rows);
    } else if (activeTab === 'valuation') {
      const headers = ['SKU', 'Product Name', 'Category', 'Quantity On Hand', 'Unit Cost', 'Stock Valuation (Cost)', 'Retail Value'];
      const rows = products.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.stock,
        p.purchasePrice,
        p.stock * p.purchasePrice,
        p.stock * p.sellingPrice,
      ]);
      downloadCSV(`Inventory-valuation-report-${timestamp}`, headers, rows);
    } else if (activeTab === 'profit') {
      const headers = ['Reporting Period', 'Metric', 'Amount (INR)', 'Notes'];
      const rows = [
        [periodStr, 'Reporting Period', periodStr, `Generated on ${todayStr}`],
        [periodStr, 'COGS Completeness Status', backendSummary.cogsStatus, 'complete | partial | unavailable'],
        [periodStr, 'Profit Completeness Status', backendSummary.profitStatus, 'complete | indicative_partial | unavailable'],
        [periodStr, 'Gross Sales Revenue', backendSummary.grossSalesTotal, 'Completed sales orders total (tax-inclusive)'],
        [periodStr, 'Gross GST Collected', backendSummary.taxTotal, 'Total GST collected on completed sales'],
        [periodStr, 'Sales Returns Total', backendSummary.salesReturnTotal, 'Monetary value of returned items'],
        [periodStr, 'Returned GST Tax', backendSummary.returnedTaxTotal || 0, 'GST portion of returned merchandise'],
        [periodStr, 'Returned Taxable Base', backendSummary.returnedTaxableTotal || 0, 'Taxable value of returned merchandise'],
        [periodStr, 'Net GST Payable', backendSummary.netGstPayable ?? backendSummary.taxTotal, 'GST liability after return adjustments'],
        [periodStr, 'Net Sales Revenue', backendSummary.netSalesRevenue, 'Gross sales minus net GST and returns'],
        [
          periodStr,
          'Cost of Goods Sold (COGS)',
          backendSummary.profitStatus === 'unavailable' ? 'Unavailable' : backendSummary.totalCogs,
          backendSummary.uncostedItemsCount > 0 ? `${backendSummary.uncostedItemsCount} item(s) uncosted` : 'Verified cost basis',
        ],
        [
          periodStr,
          backendSummary.profitStatus === 'indicative_partial' ? 'Gross Profit (Indicative Partial)' : 'Gross Profit',
          backendSummary.profitStatus === 'unavailable' ? 'Unavailable' : backendSummary.grossProfit,
          backendSummary.profitStatus === 'unavailable' ? 'Missing inventory purchase cost basis' : 'Net sales minus verified COGS',
        ],
        [
          periodStr,
          backendSummary.profitStatus === 'indicative_partial' ? 'Gross Margin (Indicative Partial)' : 'Gross Profit Margin',
          backendSummary.profitStatus === 'unavailable' ? 'Unavailable' : `${backendSummary.grossMargin}%`,
          'Gross Profit / Net Revenue',
        ],
        [periodStr, 'Costed Sold Items Count', backendSummary.costedItemsCount || 0, 'Items with verified purchase cost'],
        [periodStr, 'Uncosted Sold Items Count', backendSummary.uncostedItemsCount || 0, 'Items missing purchase cost records'],
      ];
      downloadCSV(`Inventory-profit-report-${timestamp}`, headers, rows);
    } else if (activeTab === 'tax') {
      const headers = ['Reporting Period', 'Metric', 'Amount (INR)', 'Notes'];
      const rows = [
        [periodStr, 'Reporting Period', periodStr, `Generated on ${todayStr}`],
        [periodStr, 'Gross GST Collected', backendSummary.taxTotal, 'Gross tax collected on sales'],
        [periodStr, 'Returned GST Credit', backendSummary.returnedTaxTotal || 0, 'GST on sales returns'],
        [periodStr, 'Net GST Payable', backendSummary.netGstPayable ?? backendSummary.taxTotal, 'Statutory liability payable (GSTR-1)'],
        [periodStr, 'Gross Sales with GST', backendSummary.grossSalesTotal, 'All completed sales'],
        [periodStr, 'Net Taxable Sales Base', backendSummary.netSalesRevenue, 'Revenue excluding GST liability'],
      ];
      downloadCSV(`Inventory-tax-report-${timestamp}`, headers, rows);
    } else if (activeTab === 'salesperson') {
      const headers = ['Salesperson', 'Role', 'Bills Count', 'Total Revenue Generated (INR)', 'Avg Ticket Size (INR)'];
      const rows = users.map((u) => {
        const userBills = bills.filter(
          (b) => b.salespersonId === u.id || b.createdBy.includes(u.name.split(' ')[0])
        );
        const userRev = userBills.reduce((acc, b) => acc + b.total, 0);
        const avg = userBills.length > 0 ? Math.round(userRev / userBills.length) : 0;
        return [u.name, u.role, userBills.length, userRev, avg];
      });
      downloadCSV(`Inventory-salesperson-report-${timestamp}`, headers, rows);
    }
  };

  const isInitialLoading = isLoadingSummary && !backendSummary;
  const isInitialLoadFailed = !isLoadingSummary && !backendSummary && summaryError;

  // Extract authoritative values from backend summary
  const totalSalesRevenue = backendSummary?.grossSalesTotal ?? 0;
  const totalTaxesCollected = backendSummary?.netGstPayable ?? backendSummary?.taxTotal ?? 0;
  const netRevenue = backendSummary?.netSalesRevenue ?? 0;
  const totalStockCost = backendSummary?.inventoryValue ?? products.reduce((acc, p) => acc + p.stock * p.purchasePrice, 0);
  const totalStockRetail = backendSummary?.totalStockRetail ?? products.reduce((acc, p) => acc + p.stock * p.sellingPrice, 0);

  const cogsStatus = backendSummary?.cogsStatus || 'complete';
  const profitStatus = backendSummary?.profitStatus || 'complete';
  const cogs = backendSummary?.totalCogs ?? 0;
  const grossProfit = backendSummary?.grossProfit;
  const grossMargin = backendSummary?.grossMargin;
  const uncostedItemsCount = backendSummary?.uncostedItemsCount ?? 0;
  const costedItemsCount = backendSummary?.costedItemsCount ?? 0;
  const monthlyRevenueData = backendSummary?.monthlyRevenue || [];
  const completedBillsCount = bills.filter((b) => b.status === 'Paid' || b.status !== 'Cancelled').length;

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Page Header (matching Port 3000) */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Financial &amp; Inventory Reports
          </h1>
          <p className="text-[13.5px] text-[#666B7F] mt-1">
            Audit sales performance, stock valuation, gross margins, salesperson output, and GST liability
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
          <DateRangePicker
            value={selectedDateRange}
            onChange={setSelectedDateRange}
          />
          <button
            type="button"
            onClick={fetchSummary}
            disabled={isLoadingSummary}
            aria-label="Refresh financial summary"
            title="Refresh authoritative backend summary"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[38px] min-w-[44px] lg:min-w-0 text-[13px] font-medium text-[#1E2030] bg-white border border-[#E2E1EC] hover:bg-[#F8F7FC] rounded-[10px] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={isLoadingSummary ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={!backendSummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] lg:min-h-[38px] text-[13px] font-medium text-[#1E2030] bg-white border border-[#E2E1EC] hover:bg-[#F8F7FC] rounded-[10px] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Stale Cache Warning Banner */}
      {isStaleSummary && summaryError && (
        <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FFF8EB] border border-[#F3E2BD] text-xs text-[#8C6D1F]">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0 text-[#C4841D]" />
            <span>
              <strong>Warning:</strong> Displaying cached financial data from previous synchronization. Refresh failed: {summaryError}. Data may be stale.
            </span>
          </div>
          <button
            type="button"
            onClick={fetchSummary}
            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-[#F3E2BD] text-[#8C6D1F] hover:bg-[#FAF9FF] transition-colors cursor-pointer shrink-0 ml-2"
          >
            Retry
          </button>
        </div>
      )}

      {/* Initial Load Failed Panel (No Fallback to fabricated or unverified client data) */}
      {isInitialLoadFailed ? (
        <div className="bg-white rounded-2xl border border-[#F8D7DA] p-10 text-center space-y-4 shadow-2xs">
          <div className="w-12 h-12 rounded-full bg-[#FDF2F2] text-[#991B1B] mx-auto flex items-center justify-center">
            <AlertCircle size={24} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#11131E]">Financial Analytics Unavailable</h2>
            <p className="text-xs text-[#666B7F] max-w-md mx-auto mt-1 leading-relaxed">
              Could not retrieve authoritative financial analytics from the backend: {summaryError}.
              Client-side estimations are disabled to preserve accounting and tax integrity.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchSummary}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5329D6] text-white text-xs font-semibold hover:bg-[#451EB8] transition-colors cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Retry Connection</span>
          </button>
        </div>
      ) : (
        <>
          {/* Segmented Pill Tabs (matching Port 3000) */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] overflow-x-auto max-w-full no-scrollbar">
            {[
              { id: 'sales', label: 'Sales' },
              { id: 'valuation', label: 'Valuation' },
              { id: 'profit', label: 'Profit & COGS' },
              { id: 'salesperson', label: 'Salesperson' },
              { id: 'tax', label: 'GST & Tax' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-[8px] text-[13px] font-medium whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                    : 'text-[#5A5F75] hover:text-[#181A25]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Content based on Active Tab */}
          {isInitialLoading ? (
            <div className="space-y-6" role="status" aria-busy="true">
              <span className="sr-only">Loading reports analytics...</span>
              <StatGridSkeleton count={3} />
              <ChartSkeleton className="min-h-[280px]" />
            </div>
          ) : activeTab === 'sales' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                  icon={<PaymentCoin3DIcon size={24} />}
                  tone="lavender"
                  label="Gross Sales Revenue"
                  value={formatINR(totalSalesRevenue)}
                  subtext="Verified completed orders"
                />
                <StatCard
                  icon={<Pos3DIcon size={24} />}
                  tone="blue"
                  label="Completed Bills"
                  value={completedBillsCount}
                  subtext="POS counter & bulk invoices"
                />
                <StatCard
                  icon={<Reports3DIcon size={24} />}
                  tone="mint"
                  label="Average Order Value"
                  value={formatINR(
                    Math.round(totalSalesRevenue / (completedBillsCount || 1))
                  )}
                  subtext="Mean basket value per bill"
                />
              </div>

              {/* Revenue Chart Visual */}
              <div className="bg-white rounded-[16px] p-5 sm:p-6 border border-[#EAE9F2]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15.5px] font-bold text-[#11131E]">
                    Gross Sales Revenue Trend ({backendSummary?.businessTimezone || 'Trailing 6 Months'})
                  </h3>
                </div>

                {monthlyRevenueData.length === 0 ? (
                  <div className="h-44 flex items-center justify-center text-[13px] text-[#666B7F]">
                    No monthly sales records found.
                  </div>
                ) : (
                  (() => {
                    const maxRevenue = Math.max(...monthlyRevenueData.map((d: any) => Number(d.revenue) || 0), 1);
                    return (
                      <div className="h-44 flex items-end gap-4 px-4 pt-6 border-b border-[#EFEFF6]">
                        {monthlyRevenueData.map((d: any, i: number) => {
                          const rev = Number(d.revenue) || 0;
                          const heightPercent = maxRevenue > 0 && rev > 0
                            ? Math.min(100, Math.max(8, (rev / maxRevenue) * 100))
                            : 4;
                          return (
                            <div key={`${d.year || ''}-${d.month}`} className="flex-1 flex flex-col items-center gap-1 group">
                              <span className="text-[10px] font-bold text-[#11131E] tabular-nums opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                {formatINR(rev)}
                              </span>
                              <div
                                className={`w-full max-w-[42px] rounded-t-lg transition-all ${
                                  i === monthlyRevenueData.length - 1
                                    ? 'bg-[#5329D6]'
                                    : 'bg-[#DDD6FE] hover:bg-[#C4B5FD]'
                                }`}
                                style={{ height: `${heightPercent}%` }}
                              />
                              <span className="text-xs text-[#666B7F] font-medium mt-1">{d.month}</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                )}
              </div>
            </div>
          )}

          {activeTab === 'valuation' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                  icon={<Box3DIcon size={24} />}
                  tone="lavender"
                  label="Total Cost Valuation"
                  value={formatINR(totalStockCost)}
                  subtext="Purchase cost basis"
                />
                <StatCard
                  icon={<PaymentCoin3DIcon size={24} />}
                  tone="blue"
                  label="Estimated Retail Valuation"
                  value={formatINR(totalStockRetail)}
                  subtext="Selling price basis"
                />
                <StatCard
                  icon={<Reports3DIcon size={24} />}
                  tone="mint"
                  label="Unrealized Margin"
                  value={formatINR(totalStockRetail - totalStockCost)}
                  subtext="Projected return"
                />
              </div>

              <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr className="bg-[#FAF9FE] border-b border-[#EFEFF6] text-[12px] font-semibold text-[#666B7F]">
                        <th className="py-3 px-4">Product Name</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3 text-center">On Hand</th>
                        <th className="py-3 px-3 text-right">Unit Cost</th>
                        <th className="py-3 px-3 text-right">Selling Price</th>
                        <th className="py-3 px-4 text-right">Total Cost Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F1F8] text-[13.5px]">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF9FE] transition-colors">
                          <td className="py-3 px-4 font-semibold text-[#11131E]">{p.name}</td>
                          <td className="py-3 px-3 text-[#666B7F]">{p.category}</td>
                          <td className="py-3 px-3 text-center font-bold tabular-nums text-[#11131E]">{p.stock}</td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#4E5266]">{formatINR(p.purchasePrice)}</td>
                          <td className="py-3 px-3 text-right tabular-nums text-[#4E5266]">{formatINR(p.sellingPrice)}</td>
                          <td className="py-3 px-4 text-right font-bold text-[#5329D6] tabular-nums">
                            {formatINR(p.stock * p.purchasePrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'profit' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                  icon={<Check3DIcon size={24} />}
                  tone="mint"
                  label={profitStatus === 'indicative_partial' ? 'Gross Profit (Indicative Partial)' : 'Gross Profit'}
                  value={profitStatus === 'unavailable' ? 'Unavailable' : formatINR(grossProfit || 0)}
                  subtext={
                    profitStatus === 'unavailable'
                      ? 'Missing cost basis'
                      : profitStatus === 'indicative_partial'
                      ? 'Partial estimate'
                      : (grossProfit || 0) >= 0 ? 'Net profit positive' : 'Gross loss'
                  }
                />
                <StatCard
                  icon={<Reports3DIcon size={24} />}
                  tone="lavender"
                  label={profitStatus === 'indicative_partial' ? 'Gross Margin (Partial)' : 'Gross Profit Margin'}
                  value={profitStatus === 'unavailable' ? 'Unavailable' : `${grossMargin}%`}
                  subtext={
                    profitStatus === 'unavailable'
                      ? 'Cannot compute'
                      : `${grossMargin || 0}% margin`
                  }
                />
                <StatCard
                  icon={<Clock3DIcon size={24} />}
                  tone="cream"
                  label="Cost of Goods Sold (COGS)"
                  value={cogsStatus === 'unavailable' ? 'Unavailable' : formatINR(cogs)}
                  subtext={
                    cogsStatus === 'unavailable'
                      ? 'No items costed'
                      : cogsStatus === 'partial'
                      ? `${uncostedItemsCount} uncosted item(s)`
                      : 'Verified cost basis'
                  }
                />
              </div>

              {/* Transparency Notice based on COGS completeness status */}
              {cogsStatus === 'unavailable' ? (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F8D7DA] text-xs text-[#991B1B]">
                  <AlertCircle size={16} className="shrink-0 text-[#991B1B] mt-0.5" />
                  <span>
                    <strong>Accounting Notice (COGS Unavailable):</strong> None of the sold inventory items have recorded purchase costs in the system ({uncostedItemsCount} uncosted items). Gross profit and margin are unavailable rather than misleadingly displaying 100% profit.
                  </span>
                </div>
              ) : cogsStatus === 'partial' ? (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FFF8EB] border border-[#F3E2BD] text-xs text-[#8C6D1F]">
                  <AlertCircle size={16} className="shrink-0 text-[#C4841D] mt-0.5" />
                  <span>
                    <strong>Accounting Notice (Indicative Partial):</strong> {uncostedItemsCount} item(s) in completed sales lack recorded purchase costs and are excluded from COGS. Gross profit reflects only verified cost records ({costedItemsCount} items).
                  </span>
                </div>
              ) : null}
            </div>
          )}

          {activeTab === 'salesperson' && (
            <div className="space-y-5">
              <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr className="bg-[#FAF9FE] border-b border-[#EFEFF6] text-[12px] font-semibold text-[#666B7F]">
                        <th className="py-3 px-4">Team Member</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3 text-center">Bills Processed</th>
                        <th className="py-3 px-3 text-right">Avg Ticket Size</th>
                        <th className="py-3 px-4 text-right">Total Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F1F8] text-[13.5px]">
                      {users.map((u) => {
                        const userBills = bills.filter(
                          (b) => b.salespersonId === u.id || b.createdBy.includes(u.name.split(' ')[0])
                        );
                        const userRev = userBills.reduce((acc, b) => acc + b.total, 0);
                        const avg = userBills.length > 0 ? Math.round(userRev / userBills.length) : 0;

                        return (
                          <tr key={u.id} className="hover:bg-[#FAF9FE] transition-colors">
                            <td className="py-3 px-4 font-bold text-[#11131E]">{u.name}</td>
                            <td className="py-3 px-3 capitalize text-[#4E5266]">{u.role}</td>
                            <td className="py-3 px-3 text-center font-bold tabular-nums text-[#11131E]">
                              {userBills.length}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums text-[#4E5266]">
                              {formatINR(avg)}
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-[#5329D6] tabular-nums">
                              {formatINR(userRev)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tax' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <StatCard
                  icon={<PaymentCoin3DIcon size={24} />}
                  tone="lavender"
                  label="Net GST Liability"
                  value={formatINR(totalTaxesCollected)}
                  subtext="Applicable to GSTR-1"
                />
                <StatCard
                  icon={<Reports3DIcon size={24} />}
                  tone="cream"
                  label="Output GST Collected"
                  value={formatINR(backendSummary?.taxTotal ?? totalTaxesCollected)}
                  subtext="Gross tax collected on sales"
                />
                <StatCard
                  icon={<Check3DIcon size={24} />}
                  tone="mint"
                  label="Net Taxable Sales Base"
                  value={formatINR(netRevenue)}
                  subtext="Excludes GST liability"
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
