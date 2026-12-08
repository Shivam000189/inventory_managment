import React from 'react';
import { Activity } from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import {
  Box3DIcon,
  PaymentCoin3DIcon,
  Alert3DIcon,
  PurchaseOrder3DIcon,
  Clock3DIcon,
  Layers3DIcon,
} from '../components/common/Icons3D';
import { QuickActionsRibbon } from '../components/dashboard/QuickActionsRibbon';
import { InventoryTrendChart } from '../components/dashboard/InventoryTrendChart';
import { StockAlertsCard } from '../components/dashboard/StockAlertsCard';
import { RecentTransactionsCard } from '../components/dashboard/RecentTransactionsCard';
import { TopSellingProductsCard } from '../components/dashboard/TopSellingProductsCard';
import {
  StatGridSkeleton,
  InventoryTrendSkeleton,
  StockAlertsSkeleton,
  RecentTransactionsSkeleton,
  TopStockSkeleton,
} from '../../components/ui/Feedback';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { isPharmacyBusiness } from '../../shared/industryConfig';
import { batchApi, type PharmacySummary } from '../../api/batchApi';

export interface PharmacyHealthMetrics {
  healthMeter: number | null;
  totalUnits: number;
  expiredStockUnits: number;
  expiring30DaysUnits: number;
  expiring60DaysUnits: number;
  expiredLots: number;
  expiring30to60Lots: number;
  batchAlerts: number;
  statusText: string;
}

/**
 * Calculates pharmacy stock health using compatible unit-level metrics from batch ledger.
 * Units: (Healthy Stock Units / Total Stock Units) * 100
 */
export function calculatePharmacyHealth(summary: PharmacySummary | null): PharmacyHealthMetrics {
  if (!summary) {
    return {
      healthMeter: null,
      totalUnits: 0,
      expiredStockUnits: 0,
      expiring30DaysUnits: 0,
      expiring60DaysUnits: 0,
      expiredLots: 0,
      expiring30to60Lots: 0,
      batchAlerts: 0,
      statusText: 'No batch summary data available.',
    };
  }

  const totalUnits = Number(summary.totalUnits || 0);
  const expiredUnits = Number(summary.expiredStockUnits || 0);
  const expiring30Units = Number(summary.expiring30DaysUnits || 0);
  const expiring60Units = Number(summary.expiring60DaysUnits || 0);
  const expiredLots = Number(summary.expiredLots || 0);
  const expiring30Lots = Number(summary.expiring30DaysLots || 0);
  const expiring60Lots = Number(summary.expiring60DaysLots || 0);
  const batchAlerts = expiredLots + expiring30Lots + expiring60Lots;

  let healthMeter = 100;
  if (totalUnits > 0) {
    const healthyUnits = Math.max(0, totalUnits - (expiredUnits + expiring30Units + expiring60Units));
    healthMeter = Math.round((healthyUnits / totalUnits) * 100);
  }

  let statusText = `${totalUnits} total units across active batches. No critical stock hazards.`;
  if (totalUnits === 0) {
    statusText = '0 total units across active batches.';
  } else if (expiredLots > 0) {
    statusText = `${totalUnits} total units across active batches. ${expiredLots} expired lots (${expiredUnits} units) require write-off.`;
  } else if (expiring30Lots > 0) {
    statusText = `${totalUnits} total units across active batches. ${expiring30Lots} lots (${expiring30Units} units) expiring within 30 days.`;
  }

  return {
    healthMeter,
    totalUnits,
    expiredStockUnits: expiredUnits,
    expiring30DaysUnits: expiring30Units,
    expiring60DaysUnits: expiring60Units,
    expiredLots,
    expiring30to60Lots: expiring60Lots,
    batchAlerts,
    statusText,
  };
}

export const OverviewPage: React.FC = () => {
  const { metrics, loadingStates, isLoadingBackend, navigate, businessProfile } = useApp();

  const isPharmacy = isPharmacyBusiness(businessProfile);

  const [pharmacySummary, setPharmacySummary] = React.useState<PharmacySummary | null>(null);
  const [isPharmacySummaryLoading, setIsPharmacySummaryLoading] = React.useState(false);
  const [pharmacySummaryError, setPharmacySummaryError] = React.useState<string | null>(null);

  const fetchPharmacySummary = React.useCallback(async () => {
    if (!isPharmacy) return;
    setIsPharmacySummaryLoading(true);
    setPharmacySummaryError(null);
    try {
      const summary = await batchApi.getSummary();
      setPharmacySummary(summary);
    } catch (err: any) {
      console.warn('Failed to load pharmacy batch summary:', err);
      setPharmacySummaryError(err?.message || 'Unable to connect to pharmacy batch ledger.');
      setPharmacySummary(null);
    } finally {
      setIsPharmacySummaryLoading(false);
    }
  }, [isPharmacy]);

  React.useEffect(() => {
    fetchPharmacySummary();
  }, [fetchPharmacySummary]);

  // Pharmacy specific KPIs derived from unit-level batch ledger summary
  const pharmacyMetrics = React.useMemo(() => {
    return calculatePharmacyHealth(pharmacySummary);
  }, [pharmacySummary]);

  const isStatsLoading = Boolean(loadingStates?.products || loadingStates?.salesOrders || loadingStates?.purchaseOrders);
  const isTrendLoading = Boolean(loadingStates?.products || loadingStates?.inventory);
  const isAlertsLoading = Boolean(loadingStates?.products);
  const isTransactionsLoading = Boolean(loadingStates?.inventory);
  const isTopStockLoading = Boolean(loadingStates?.products || loadingStates?.salesOrders || loadingStates?.inventory);

  const isAnyLoading =
    isStatsLoading ||
    isTrendLoading ||
    isAlertsLoading ||
    isTransactionsLoading ||
    isTopStockLoading ||
    isLoadingBackend;

  return (
    <div
      className="space-y-6 animate-in fade-in duration-150 pb-10"
      role={isAnyLoading ? 'status' : undefined}
      aria-busy={isAnyLoading ? 'true' : 'false'}
    >
      {isAnyLoading && (
        <span className="sr-only">Updating overview dashboard metrics…</span>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#11131E] leading-tight">
            {businessProfile?.name || 'Welcome back'}
          </h1>
          <p className="text-[13.5px] text-[#666B7F] mt-1">
            {isPharmacy
              ? 'Batch-tracked inventory, FEFO expiry & pharmacy POS'
              : 'Inventory valuation, sales velocity & stock operations'}
          </p>
        </div>
      </div>

      {/* 3D Quick Actions Ribbon */}
      <QuickActionsRibbon isPharmacy={isPharmacy} navigate={navigate} />

      {/* Row 1 — 4 Metric Stat Cards in 2x2 Grid on Mobile, 4 columns on Desktop */}
      {isStatsLoading ? (
        <StatGridSkeleton count={4} />
      ) : isPharmacy ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
            <StatCard
              icon={<PaymentCoin3DIcon size={24} />}
              tone="lavender"
              label="Today's Sales"
              value={formatINR(metrics.todaySales)}
              trend="Counter"
              subtext="Pharmacy billing today"
              isPositive={true}
              onClick={() => navigate('/pos')}
            />

            <StatCard
              icon={<Clock3DIcon size={24} />}
              tone="cream"
              label="Expiring (30–60d)"
              value={
                isPharmacySummaryLoading
                  ? '...'
                  : pharmacySummaryError
                  ? 'Unavailable'
                  : `${pharmacyMetrics.expiring30to60Lots} lots`
              }
              trend={
                pharmacySummaryError
                  ? 'Offline'
                  : `${pharmacyMetrics.expiring60DaysUnits} units`
              }
              subtext="FEFO expiry watch"
              isPositive={false}
              onClick={() => navigate('/expiry')}
            />

            <StatCard
              icon={<Alert3DIcon size={24} />}
              tone="blue"
              label="Expired Stock"
              value={
                isPharmacySummaryLoading
                  ? '...'
                  : pharmacySummaryError
                  ? 'Unavailable'
                  : `${pharmacyMetrics.expiredLots} lots`
              }
              trend={
                pharmacySummaryError
                  ? 'Offline'
                  : pharmacyMetrics.expiredStockUnits > 0
                  ? `${pharmacyMetrics.expiredStockUnits} units`
                  : 'Clear'
              }
              subtext={
                pharmacySummaryError
                  ? 'Check connection'
                  : pharmacyMetrics.expiredStockUnits > 0
                  ? 'Requires write-off'
                  : 'No expired units'
              }
              isPositive={pharmacySummaryError ? false : pharmacyMetrics.expiredLots === 0}
              onClick={() => navigate('/expiry')}
            />

            <StatCard
              icon={<Layers3DIcon size={24} />}
              tone="mint"
              label="Batch Alerts"
              value={
                isPharmacySummaryLoading
                  ? '...'
                  : pharmacySummaryError
                  ? 'Unavailable'
                  : `${pharmacyMetrics.batchAlerts} lots`
              }
              trend="Review"
              subtext="Lot ledger review"
              isPositive={pharmacySummaryError ? false : pharmacyMetrics.batchAlerts === 0}
              onClick={() => navigate('/batches')}
            />
          </div>

          {/* Stock Health Meter Widget */}
          <div className="bg-white rounded-[15px] border border-[#EAE9F2] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pharmacySummaryError
                    ? 'bg-[#FEF2F2] text-[#DC2626]'
                    : (pharmacyMetrics.healthMeter ?? 100) >= 80
                    ? 'bg-[#ECFDF5] text-[#15803D]'
                    : 'bg-[#FEF3C7] text-[#B45309]'
                }`}
              >
                <Activity size={20} />
              </div>
              <div>
                <div className="text-xs font-bold text-[#0B0F1A] flex items-center gap-2">
                  <span>Pharmacy Stock Health Meter</span>
                  {isPharmacySummaryLoading ? (
                    <span className="text-[11px] font-semibold text-[#4C5564] bg-[#F3F6FB] px-2 py-0.5 rounded-full">
                      Syncing...
                    </span>
                  ) : pharmacySummaryError ? (
                    <span className="text-[11px] font-semibold text-[#DC2626] bg-[#FEF2F2] px-2 py-0.5 rounded-full">
                      Unavailable
                    </span>
                  ) : (
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        (pharmacyMetrics.healthMeter ?? 100) >= 80
                          ? 'text-[#15803D] bg-[#ECFDF5]'
                          : 'text-[#B45309] bg-[#FEF3C7]'
                      }`}
                    >
                      {pharmacyMetrics.healthMeter}% Optimal
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#6B7686]">
                  {pharmacySummaryError
                    ? 'Unable to load real-time batch health metrics from server.'
                    : pharmacyMetrics.statusText}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {pharmacySummaryError ? (
                <button
                  type="button"
                  onClick={fetchPharmacySummary}
                  className="px-4 min-h-[44px] lg:min-h-[36px] rounded-full bg-[#F8FAFC] hover:bg-[#EFF6FF] text-[#0B0F1A] border border-[#E5EAF2] text-xs font-semibold transition-all cursor-pointer shadow-2xs"
                >
                  Retry Batch Sync
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/expiry')}
                    className="px-3.5 py-2 rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    Open Expiry Radar
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/batches')}
                    className="px-3.5 py-2 rounded-[10px] bg-white border border-[#EAE8F3] hover:border-[#C9BFF2] hover:bg-[#FAF9FF] text-xs font-semibold text-[#181A25] transition-colors cursor-pointer"
                  >
                    Manage Batches
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
          <StatCard
            icon={<Box3DIcon size={24} />}
            tone="lavender"
            label="Total Stock Value"
            value={formatINR(metrics.totalStockValue)}
            trend="+12%"
            subtext="Cost valuation across all SKUs"
            isPositive={true}
            onClick={() => navigate('/inventory')}
          />

          <StatCard
            icon={<PaymentCoin3DIcon size={24} />}
            tone="cream"
            label="Today's Sales"
            value={formatINR(metrics.todaySales)}
            trend="+8%"
            subtext="vs. previous day billing"
            isPositive={true}
            onClick={() => navigate('/pos')}
          />

          <StatCard
            icon={<Alert3DIcon size={24} />}
            tone="blue"
            label="Low Stock Items"
            value={metrics.lowStockCount}
            trend="Reorder"
            subtext="Below reorder threshold"
            isPositive={false}
            onClick={() => navigate('/inventory')}
          />

          <StatCard
            icon={<PurchaseOrder3DIcon size={24} />}
            tone="mint"
            label="Open Purchase Orders"
            value={metrics.openPOCount}
            trend="+25%"
            subtext="Awaiting vendor dispatch or GRN"
            isPositive={true}
            onClick={() => navigate('/purchase-orders')}
          />
        </div>
      )}

      {/* Row 2 & 3 — Bento Grid — 4 Core Cards in unified Bento layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 xl:col-span-8 h-full flex flex-col">
          {isTrendLoading ? <InventoryTrendSkeleton /> : <InventoryTrendChart />}
        </div>
        <div className="lg:col-span-5 xl:col-span-4 h-full flex flex-col">
          {isAlertsLoading ? <StockAlertsSkeleton /> : <StockAlertsCard />}
        </div>
        <div className="lg:col-span-7 xl:col-span-8 h-full flex flex-col">
          {isTransactionsLoading ? <RecentTransactionsSkeleton /> : <RecentTransactionsCard />}
        </div>
        <div className="lg:col-span-5 xl:col-span-4 h-full flex flex-col">
          {isTopStockLoading ? <TopStockSkeleton /> : <TopSellingProductsCard />}
        </div>
      </div>
    </div>
  );
};

export default OverviewPage;
