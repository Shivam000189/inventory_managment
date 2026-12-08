import React, { useState } from 'react';
import { StatCard } from '../components/common/StatCard';
import {
  Box3DIcon,
  PaymentCoin3DIcon,
  Alert3DIcon,
  Layers3DIcon,
} from '../components/common/Icons3D';
import { Badge } from '../components/common/Badge';
import { ProductIcon } from '../components/common/ProductIcon';
import { FilterSelect } from '../components/common/FilterSelect';
import { SearchInput } from '../components/common/SearchInput';
import { TableSkeleton } from '../../components/ui/Feedback';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';

export const InventoryPage: React.FC = () => {
  const {
    products,
    isLoadingBackend,
    stockMovements,
    navigate,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'levels' | 'movements' | 'low_stock'>('levels');
  const [searchQuery, setSearchQuery] = useState('');
  const [movementTypeFilter, setMovementTypeFilter] = useState('All');

  // Computed
  const totalUnits = products.reduce((acc, p) => acc + p.stock, 0);
  const totalValue = products.reduce((acc, p) => acc + p.stock * p.purchasePrice, 0);
  const lowStockItems = products.filter((p) => p.stock > 0 && p.stock <= p.reorderLevel);
  const outOfStockItems = products.filter((p) => p.stock === 0);

  const filteredProducts = products.filter((p) => {
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  const filteredMovements = stockMovements.filter((m) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      m.productName.toLowerCase().includes(q) ||
      m.reference.toLowerCase().includes(q) ||
      m.user.toLowerCase().includes(q);
    const matchType = movementTypeFilter === 'All' || m.type === movementTypeFilter;
    return matchSearch && matchType;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Stock Ledger
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Monitor on-hand units, stock movements, and ledger audit history.
          </p>
        </div>
      </div>

      {/* 4 StatCards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<Layers3DIcon size={24} />}
          tone="lavender"
          label="Total Units on Hand"
          value={totalUnits.toLocaleString('en-IN')}
          subtext="Across all active SKUs"
        />
        <StatCard
          icon={<Box3DIcon size={24} />}
          tone="cream"
          label="Total Stock Value"
          value={formatINR(totalValue)}
          subtext="Cost valuation on hand"
        />
        <StatCard
          icon={<Alert3DIcon size={24} />}
          tone="blue"
          label="Low Stock Items"
          value={lowStockItems.length}
          subtext={`${lowStockItems.length} below threshold`}
          onClick={() => setActiveTab('low_stock')}
        />
        <StatCard
          icon={<PaymentCoin3DIcon size={24} />}
          tone="mint"
          label="Out of Stock"
          value={outOfStockItems.length}
          subtext={outOfStockItems.length === 0 ? 'All SKUs available' : 'Immediate restock needed'}
        />
      </div>

      {/* Segmented Pill Tabs + Right Search Bar (matching port 3000 Stock Ledger) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-0.5 sm:gap-1 bg-[#F6F5FB] p-1 rounded-[11px] border border-[#EAE8F4] overflow-x-auto overflow-y-hidden no-scrollbar w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('levels')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-0.5 min-[380px]:gap-1 sm:gap-1.5 px-0.5 min-[380px]:px-1.5 sm:px-3.5 py-1.5 rounded-[8px] text-[10px] min-[380px]:text-[11px] sm:text-[13px] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
              activeTab === 'levels'
                ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
            }`}
          >
            <span>Stock Levels</span>
            <span className={`text-[10px] min-[380px]:text-[11px] sm:text-[12px] font-semibold ${activeTab === 'levels' ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
              {products.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('movements')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-0.5 min-[380px]:gap-1 sm:gap-1.5 px-0.5 min-[380px]:px-1.5 sm:px-3.5 py-1.5 rounded-[8px] text-[10px] min-[380px]:text-[11px] sm:text-[13px] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
              activeTab === 'movements'
                ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
            }`}
          >
            <span>Movements</span>
            <span className={`text-[10px] min-[380px]:text-[11px] sm:text-[12px] font-semibold ${activeTab === 'movements' ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
              {stockMovements.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('low_stock')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-0.5 min-[380px]:gap-1 sm:gap-1.5 px-0.5 min-[380px]:px-1.5 sm:px-3.5 py-1.5 rounded-[8px] text-[10px] min-[380px]:text-[11px] sm:text-[13px] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
              activeTab === 'low_stock'
                ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
            }`}
          >
            <span>Low Stock</span>
            <span className={`text-[10px] min-[380px]:text-[11px] sm:text-[12px] font-semibold ${activeTab === 'low_stock' ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
              {lowStockItems.length + outOfStockItems.length}
            </span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
          {activeTab === 'movements' && (
            <FilterSelect
              value={movementTypeFilter}
              onChange={setMovementTypeFilter}
              options={(['All', 'Sale', 'Purchase', 'Stock In', 'Stock Out', 'Adjustment', 'Return'] as const).map((type) => ({
                value: type,
                label: type === 'All' ? 'All Movement Types' : `${type} Movements`,
              }))}
              ariaLabel="Filter by movement type"
              className="w-full sm:w-48"
            />
          )}
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search SKU, product..."
            ariaLabel="Filter stock ledger"
            className="w-full md:w-[240px]"
          />
        </div>
      </div>

      {/* Tab 1: Stock Levels */}
      {activeTab === 'levels' && (
        isLoadingBackend && products.length === 0 ? (
          <TableSkeleton
            columns={[
              { title: 'Product', width: '28%' },
              { title: 'Category', width: '15%' },
              { title: 'On Hand', width: '11%', align: 'center' },
              { title: 'Reorder Level', width: '12%', align: 'center' },
              { title: 'Stock Level', width: '12%', align: 'center' },
              { title: 'Stock Value', width: '12%', align: 'right' },
              { title: 'Status', width: '10%', align: 'center' },
            ]}
            rows={7}
          />
        ) : (
          <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#EFEFF6] bg-[#FAF9FE] text-[12px] font-semibold text-[#666B7F]">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-center">On Hand</th>
                    <th className="py-3 px-4 text-center">Reorder Level</th>
                    <th className="py-3 px-4 text-center">Stock Level</th>
                    <th className="py-3 px-4 text-right">Stock Value</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1F8] text-[13.5px] text-[#11131E]">
                  {filteredProducts.map((p) => {
                    const isOut = p.stock === 0;
                    const isLow = p.stock > 0 && p.stock <= p.reorderLevel;

                    return (
                      <tr key={p.id} className="hover:bg-[#FAF9FF] transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <ProductIcon category={p.category || 'General'} size="md" />
                            <div>
                              <div className="font-semibold text-[#11131E] text-[13.5px]">{p.name}</div>
                              <div className="text-[11.5px] text-[#666B7F]">SKU: {p.sku}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#4E5266]">{p.category}</td>
                        <td className="py-3 px-4 text-center font-bold text-[#11131E] tabular-nums">
                          {p.stock} <span className="text-xs font-normal text-[#666B7F]">{p.unit}</span>
                        </td>
                        <td className="py-3 px-4 text-center text-[#666B7F] tabular-nums">
                          {p.reorderLevel} {p.unit}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex flex-col items-center justify-center">
                            <span
                              className={`font-bold tabular-nums ${isOut
                                  ? 'text-[#C53030]'
                                  : isLow
                                    ? 'text-[#B45309]'
                                    : 'text-[#15803D]'
                                }`}
                            >
                              {p.stock} <span className="text-xs font-normal opacity-80">{p.unit}</span>
                            </span>
                            <span className="text-[11px] text-[#666B7F] tabular-nums">
                              Min {p.reorderLevel}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[#11131E] tabular-nums">
                          {formatINR(p.stock * p.purchasePrice)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <Badge variant={isOut ? 'danger' : isLow ? 'warning' : 'success'}>
                            {isOut ? 'Out of stock' : isLow ? 'Low stock' : 'In stock'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Tab 2: Movements Immutable Ledger */}
      {activeTab === 'movements' && (
        <div className="space-y-3">
          {isLoadingBackend && stockMovements.length === 0 ? (
            <TableSkeleton
              columns={[
                { title: 'Date & Time', width: '18%' },
                { title: 'Type', width: '12%' },
                { title: 'Product', width: '22%' },
                { title: 'Quantity Delta', width: '12%', align: 'right' },
                { title: 'Balance After', width: '12%', align: 'right' },
                { title: 'Reference', width: '12%' },
                { title: 'Recorded By', width: '12%', align: 'right' },
              ]}
              rows={6}
            />
          ) : (
            <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-[#EAE9F2] bg-[#FAF9FF] text-[11.5px] font-semibold tracking-wide text-[#666B7F]">
                      <th className="py-3 px-4">Date & Time</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4 text-right">Quantity Delta</th>
                      <th className="py-3 px-4 text-right">Balance After</th>
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4 text-right">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F1F8] text-[13.5px] text-[#11131E]">
                    {filteredMovements.map((m) => (
                      <tr key={m.id} className="hover:bg-[#FAF9FF] transition-colors">
                        <td className="py-3 px-4 text-[#666B7F] whitespace-nowrap">{m.date}</td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              m.type === 'Sale'
                                ? 'success'
                                : m.type === 'Purchase'
                                  ? 'primary'
                                  : m.type === 'Stock In'
                                    ? 'success'
                                    : m.type === 'Return'
                                      ? 'info'
                                      : 'warning'
                            }
                          >
                            {m.type}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#0B0F1A]">{m.productName}</td>
                        <td
                          className={`py-3 px-3 text-right font-bold tabular-nums text-sm ${m.qtyDelta > 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                            }`}
                        >
                          {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                        </td>
                        <td className="py-3 px-3 text-right text-[#0B0F1A] font-semibold tabular-nums">
                          {m.balanceAfter}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-mono bg-[#F8FAFC] px-2 py-0.5 rounded border border-[#E5EAF2] text-[11px] text-[#0B0F1A]">
                            {m.reference}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right text-[#4C5564] font-medium">{m.user}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Low Stock Alerts */}
      {activeTab === 'low_stock' && (
        <div className="bg-white rounded-[16px] border border-[#EAE9F2] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-[16.5px] font-bold text-[#11131E]">
                Critical Reorder Requirements
              </h3>
              <p className="text-[12.5px] text-[#666B7F]">
                Items currently at or below their designated threshold.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/purchase-orders')}
              className="w-full sm:w-auto px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
            >
              Create Master Purchase Order
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {[...lowStockItems, ...outOfStockItems].map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-[15px] border border-[#EAE9F2] bg-[#FAF9FF] flex flex-col justify-between hover:border-[#CFC4F6] transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <ProductIcon name={p.name} type={p.iconType} />
                    <Badge variant={p.stock === 0 ? 'danger' : 'warning'}>
                      {p.stock === 0 ? 'Out of Stock' : `Only ${p.stock} Left`}
                    </Badge>
                  </div>
                  <h4 className="font-semibold text-sm text-[#0B0F1A] mt-2">{p.name}</h4>
                  <div className="text-xs text-[#4C5564] mt-0.5">
                    SKU: {p.sku} · Reorder Level: {p.reorderLevel} {p.unit}
                  </div>
                  <div className="text-xs text-[#64748B] mt-1">
                    Supplier: {p.supplierName || 'Primary Supplier'}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#EAE9F2] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#11131E] tabular-nums">
                    Cost: {formatINR(p.purchasePrice)}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/purchase-orders')}
                    className="px-3.5 py-1.5 bg-white border border-[#EAE8F3] hover:border-[#C9BFF2] hover:bg-[#FAF9FF] hover:text-[#5329D6] rounded-[10px] text-xs font-semibold text-[#181A25] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
                  >
                    Create PO
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
