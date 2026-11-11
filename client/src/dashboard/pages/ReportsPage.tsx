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
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1C1B18] tracking-tight leading-tight">
            Financial & Analytics Reports
          </h1>
          <p className="text-[13px] text-[#6B665E] mt-0.5">
            Audit sales performance, inventory valuation, gross margins, and GST breakdown.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <DateRangePicker
            value={selectedDateRange}
            onChange={setSelectedDateRange}
          />
          <button
            type="button"
            onClick={fetchSummary}
            disabled={isLoadingSummary}
            title="Refresh authoritative backend summary"
            className="inline-flex items-center justify-center p-2 rounded-full border border-[#EEE6DA] bg-white text-[#6B665E] hover:text-[#1C1B18] hover:bg-[#FAF6EF] transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
          >
            <RefreshCw size={14} className={isLoadingSummary ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={!backendSummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#EEE6DA] bg-white text-xs font-semibold text-[#1C1B18] hover:bg-[#FAF6EF] transition-colors cursor-pointer shadow-2xs disabled:opacity-50"
          >
            <Download size={14} />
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
            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-[#F3E2BD] text-[#8C6D1F] hover:bg-[#FAF6EF] transition-colors cursor-pointer shrink-0 ml-2"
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
            <h2 className="text-base font-semibold text-[#1C1B18]">Financial Analytics Unavailable</h2>
            <p className="text-xs text-[#6B665E] max-w-md mx-auto mt-1 leading-relaxed">
              Could not retrieve authoritative financial analytics from the backend: {summaryError}.
              Client-side estimations are disabled to preserve accounting and tax integrity.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchSummary}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#381e12] text-white text-xs font-semibold hover:bg-[#2a160d] transition-colors cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Retry Connection</span>
          </button>
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[#EEE6DA] pb-2 scrollbar-none">
            {[
              { id: 'sales', label: 'Sales & Revenue' },
              { id: 'valuation', label: 'Inventory Valuation' },
              { id: 'profit', label: 'Profit & Margins' },
              { id: 'salesperson', label: 'Salesperson Performance' },
              { id: 'tax', label: 'GST & Tax Summary' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#381e12] !text-white'
                    : 'text-[#6B665E] hover:text-[#1C1B18] hover:bg-[#FAF6EF]'
                }`}
                style={{ color: activeTab === tab.id ? '#ffffff' : undefined }}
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
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <StatCard
                  icon={<TrendingUp size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#E6F1E6] text-[#2E8B57]"
                  label="Gross Sales Revenue"
                  value={formatINR(totalSalesRevenue)}
                  trend="Verified completed orders"
                  isPositive={true}
                />
                <StatCard
                  icon={<FileBarChart size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#E6F1E6] text-[#2E8B57]"
                  label="Completed Bills"
                  value={completedBillsCount}
                  trend="Processed sales"
                  isPositive={true}
                />
                <StatCard
                  icon={<DollarSign size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#E6F1E6] text-[#2E8B57]"
                  label="Average Order Value"
                  value={formatINR(
                    Math.round(totalSalesRevenue / (completedBillsCount || 1))
                  )}
                  trend="Per completed order"
                  isPositive={true}
                />
              </div>

              {/* Revenue Chart Visual */}
              <div className="bg-white rounded-2xl p-5 border border-[#EEE6DA]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold text-[#1C1B18]">
                    Monthly Revenue Performance (INR)
                  </h3>
                  <span className="text-[11px] text-[#6B665E]">
                    Trailing 6 months ({backendSummary?.businessTimezone || 'Business Timezone'})
                  </span>
                </div>

                {monthlyRevenueData.length === 0 ? (
                  <div className="h-44 flex items-center justify-center text-xs text-[#8C867A]">
                    No monthly sales records found.
                  </div>
                ) : (
                  (() => {
                    const maxRevenue = Math.max(...monthlyRevenueData.map((d: any) => Number(d.revenue) || 0), 1);
                    return (
                      <div className="h-44 flex items-end gap-4 px-4 pt-6 border-b border-[#EEE6DA]">
                        {monthlyRevenueData.map((d: any, i: number) => {
                          const rev = Number(d.revenue) || 0;
                          const heightPercent = maxRevenue > 0 && rev > 0
                            ? Math.min(100, Math.max(8, (rev / maxRevenue) * 100))
                            : 4;
                          return (
                            <div key={`${d.year || ''}-${d.month}`} className="flex-1 flex flex-col items-center gap-1 group">
                              <span className="text-[10px] font-bold text-[#1C1B18] tabular-nums opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                {formatINR(rev)}
                              </span>
                              <div
                                className={`w-full max-w-[42px] rounded-t-lg transition-all ${
                                  i === monthlyRevenueData.length - 1
                                    ? 'bg-[#7FAE82]'
                                    : 'bg-[#B9D4BA] hover:bg-[#a3c9a5]'
                                }`}
                                style={{ height: `${heightPercent}%` }}
                              />
                              <span className="text-xs text-[#6B665E] font-medium mt-1">{d.month}</span>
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
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <StatCard
                  icon={<Layers size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#E6F1E6] text-[#2E8B57]"
                  label="Total Cost Valuation"
                  value={formatINR(totalStockCost)}
                  trend="Purchase cost basis"
                  isPositive={true}
                />
                <StatCard
                  icon={<TrendingUp size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#E6F1E6] text-[#2E8B57]"
                  label="Estimated Retail Valuation"
                  value={formatINR(totalStockRetail)}
                  trend="Selling price basis"
                  isPositive={true}
                />
                <StatCard
                  icon={<Percent size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#E6F1E6] text-[#2E8B57]"
                  label="Unrealized Margin"
                  value={formatINR(totalStockRetail - totalStockCost)}
                  trend="Projected return"
                  isPositive={true}
                />
              </div>

              <div className="bg-white rounded-2xl border border-[#EEE6DA] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[680px]">
                    <thead className="sticky top-0 z-10 bg-[#FAF6EF] border-b border-[#EEE6DA] text-[#8C867A] text-[11px] font-semibold uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Product Name</th>
                        <th className="py-3 px-3">Category</th>
                        <th className="py-3 px-3 text-center">On Hand</th>
                        <th className="py-3 px-3 text-right">Unit Cost</th>
                        <th className="py-3 px-3 text-right">Selling Price</th>
                        <th className="py-3 px-4 text-right">Total Cost Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEE6DA]">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF6EF]/50">
                          <td className="py-3 px-4 font-semibold text-[#1C1B18]">{p.name}</td>
                          <td className="py-3 px-3 text-[#6B665E]">{p.category}</td>
                          <td className="py-3 px-3 text-center font-bold tabular-nums">{p.stock}</td>
                          <td className="py-3 px-3 text-right tabular-nums">{formatINR(p.purchasePrice)}</td>
                          <td className="py-3 px-3 text-right tabular-nums">{formatINR(p.sellingPrice)}</td>
                          <td className="py-3 px-4 text-right font-bold text-[#1C1B18] tabular-nums">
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
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <StatCard
                  icon={<DollarSign size={18} strokeWidth={2} />}
                  iconBgColor={profitStatus === 'unavailable' ? 'bg-[#FAF6EF] text-[#6B665E]' : 'bg-[#E6F1E6] text-[#2E8B57]'}
                  label={profitStatus === 'indicative_partial' ? 'Gross Profit (Indicative Partial)' : 'Gross Profit'}
                  value={profitStatus === 'unavailable' ? 'Unavailable' : formatINR(grossProfit || 0)}
                  trend={
                    profitStatus === 'unavailable'
                      ? 'Missing cost basis'
                      : profitStatus === 'indicative_partial'
                      ? 'Partial estimate'
                      : (grossProfit || 0) >= 0 ? 'Net profit positive' : 'Gross loss'
                  }
                  isPositive={profitStatus !== 'unavailable' && (grossProfit || 0) >= 0}
                />
                <StatCard
                  icon={<Percent size={18} strokeWidth={2} />}
                  iconBgColor={profitStatus === 'unavailable' ? 'bg-[#FAF6EF] text-[#6B665E]' : 'bg-[#E6F1E6] text-[#2E8B57]'}
                  label={profitStatus === 'indicative_partial' ? 'Gross Margin (Partial)' : 'Gross Profit Margin'}
                  value={profitStatus === 'unavailable' ? 'Unavailable' : `${grossMargin}%`}
                  trend={
                    profitStatus === 'unavailable'
                      ? 'Cannot compute'
                      : (grossMargin || 0) > 0 ? `${grossMargin}% margin` : '0% margin'
                  }
                  isPositive={profitStatus !== 'unavailable' && (grossMargin || 0) > 0}
                />
                <StatCard
                  icon={<Layers size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#FAF6EF] text-[#6B665E]"
                  label="Cost of Goods Sold (COGS)"
                  value={cogsStatus === 'unavailable' ? 'Unavailable' : formatINR(cogs)}
                  trend={
                    cogsStatus === 'unavailable'
                      ? 'No items costed'
                      : cogsStatus === 'partial'
                      ? `${uncostedItemsCount} uncosted item(s)`
                      : 'Verified cost basis'
                  }
                  isPositive={false}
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
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-[#EEE6DA] overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[680px]">
                    <thead className="sticky top-0 z-10 bg-[#FAF6EF] border-b border-[#EEE6DA] text-[#8C867A] text-[11px] font-semibold uppercase tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Salesperson</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3 text-center">Bills Count</th>
                        <th className="py-3 px-3 text-right">Total Revenue Generated</th>
                        <th className="py-3 px-4 text-right">Avg Ticket Size</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEE6DA]">
                      {users.map((u) => {
                        const userBills = bills.filter(
                          (b) => b.salespersonId === u.id || b.createdBy.includes(u.name.split(' ')[0])
                        );
                        const userRev = userBills.reduce((acc, b) => acc + b.total, 0);
                        const avg = userBills.length > 0 ? Math.round(userRev / userBills.length) : 0;

                        return (
                          <tr key={u.id} className="hover:bg-[#FAF6EF]/50">
                            <td className="py-3 px-4 font-bold text-[#1C1B18]">{u.name}</td>
                            <td className="py-3 px-3 capitalize text-[#6B665E]">{u.role}</td>
                            <td className="py-3 px-3 text-center font-bold tabular-nums">
                              {userBills.length}
                            </td>
                            <td className="py-3 px-3 text-right font-bold text-[#2E8B57] tabular-nums">
                              {formatINR(userRev)}
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-[#1C1B18] font-semibold">
                              {formatINR(avg)}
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
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <StatCard
                  icon={<DollarSign size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#E6F1E6] text-[#2E8B57]"
                  label="Net GST Liability"
                  value={formatINR(totalTaxesCollected)}
                  trend="Applicable to GSTR-1"
                  isPositive={true}
                />
                <StatCard
                  icon={<FileBarChart size={18} strokeWidth={2} />}
                  iconBgColor="bg-[#FAF6EF] text-[#6B665E]"
                  label="Net Taxable Sales Base"
                  value={formatINR(netRevenue)}
                  trend="Excludes GST liability"
                  isPositive={true}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
