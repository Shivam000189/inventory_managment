import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { ProductIcon } from '../common/ProductIcon';
import { productsApi, salesOrdersApi } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { Skeleton } from '../../../components/ui/Feedback';

export interface RankedProduct {
  id: string;
  name: string;
  sku: string;
  stock: number;
  reorderLevel: number;
  unit: string;
  sold: number;
  iconType?: string;
}

/**
 * Pure aggregation function for top selling products.
 *
 * Rules:
 * - Canonical product ID is the primary key.
 * - Product name is used ONLY when product ID is genuinely unavailable (legacy records).
 * - Never add ID and name totals together for the same sale item.
 * - Excludes cancelled orders.
 * - Safely handles missing, null, NaN, or non-positive quantities.
 * - Keeps products with identical names but different IDs strictly separate.
 */
export function aggregateTopSellingProducts(rawProducts: any[], rawSales: any[]): RankedProduct[] {
  // Count how many products share each normalized product name
  const nameProductCounts = new Map<string, number>();
  (rawProducts || []).forEach((p) => {
    const nameKey = String(p?.name || 'Unnamed Product').trim().toLowerCase();
    nameProductCounts.set(nameKey, (nameProductCounts.get(nameKey) || 0) + 1);
  });

  const idSalesMap = new Map<string, number>();
  const legacyNameSalesMap = new Map<string, number>();

  (rawSales || []).forEach((order) => {
    if (order?.status === 'Cancelled') return;

    (order?.items || []).forEach((item: any) => {
      const qty = Number(item?.quantity ?? item?.qty ?? 0);
      if (isNaN(qty) || qty <= 0) return;

      const rawId = item?.productId ?? item?.product_id;
      const hasId = rawId !== undefined && rawId !== null && String(rawId).trim() !== '';

      if (hasId) {
        const idKey = String(rawId).trim();
        idSalesMap.set(idKey, (idSalesMap.get(idKey) || 0) + qty);
      } else {
        // Genuine legacy item with no product ID
        const rawName = item?.productName ?? item?.name;
        if (rawName !== undefined && rawName !== null && String(rawName).trim() !== '') {
          const nameKey = String(rawName).trim().toLowerCase();
          legacyNameSalesMap.set(nameKey, (legacyNameSalesMap.get(nameKey) || 0) + qty);
        }
      }
    });
  });

  return (rawProducts || []).map((p: any) => {
    const id = String(p?.productId || p?.id || p?._id || '').trim();
    const name = p?.name || 'Unnamed Product';
    const nameKey = name.trim().toLowerCase();
    const stock = Number(p?.currentStock ?? p?.current_stock ?? p?.stock ?? 0);
    const reorderLevel = Number(p?.minimumStock ?? p?.minimum_stock ?? p?.reorderLevel ?? 10);

    let sold = 0;
    // Primary: use canonical product ID
    if (id && idSalesMap.has(id)) {
      sold += idSalesMap.get(id)!;
    }

    // Secondary: attribute legacy name-only sales ONLY if the product name uniquely matches one product
    if (nameProductCounts.get(nameKey) === 1 && legacyNameSalesMap.has(nameKey)) {
      sold += legacyNameSalesMap.get(nameKey)!;
    }

    return {
      id,
      name,
      sku: p?.sku || '',
      stock: isNaN(stock) ? 0 : stock,
      reorderLevel: isNaN(reorderLevel) ? 10 : reorderLevel,
      unit: p?.unit || 'pcs',
      sold,
      iconType: p?.iconType,
    };
  });
}

export const TopSellingProductsCard: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { navigate, products: contextProducts } = useApp();
  const [viewMode, setViewMode] = useState<'stock' | 'selling'>('stock');
  const [dbProducts, setDbProducts] = useState<RankedProduct[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchDatabaseProducts = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);

    try {
      const [prodsRes, salesRes] = await Promise.allSettled([
        productsApi.list(),
        salesOrdersApi.list(),
      ]);

      const rawProducts: any[] =
        prodsRes.status === 'fulfilled'
          ? Array.isArray(prodsRes.value)
            ? prodsRes.value
            : Array.isArray((prodsRes.value as any)?.items)
            ? (prodsRes.value as any).items
            : Array.isArray((prodsRes.value as any)?.products)
            ? (prodsRes.value as any).products
            : []
          : [];

      const rawSales: any[] =
        salesRes.status === 'fulfilled'
          ? Array.isArray(salesRes.value)
            ? salesRes.value
            : Array.isArray((salesRes.value as any)?.items)
            ? (salesRes.value as any).items
            : Array.isArray((salesRes.value as any)?.orders)
            ? (salesRes.value as any).orders
            : []
          : [];

      const mapped = aggregateTopSellingProducts(rawProducts, rawSales);
      setDbProducts(mapped);
    } catch (err) {
      console.warn('Failed to fetch top products from database API:', err);
      setDbProducts([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch from database on component mount
  useEffect(() => {
    fetchDatabaseProducts();
  }, [fetchDatabaseProducts]);

  // Keep synced silently if contextProducts changes (e.g. user added or edited a product in UI)
  useEffect(() => {
    if (contextProducts && contextProducts.length > 0) {
      fetchDatabaseProducts(true);
    }
  }, [contextProducts, fetchDatabaseProducts]);

  // Sort and pick top 4 products
  const displayProducts = useMemo(() => {
    if (dbProducts.length === 0) return [];

    const copy = [...dbProducts];
    if (viewMode === 'selling') {
      return copy
        .sort((a, b) => {
          if (b.sold !== a.sold) return b.sold - a.sold;
          return b.stock - a.stock;
        })
        .slice(0, 4);
    }

    // Default 'stock': sort by highest on-hand stock
    return copy
      .sort((a, b) => {
        if (b.stock !== a.stock) return b.stock - a.stock;
        return b.sold - a.sold;
      })
      .slice(0, 4);
  }, [dbProducts, viewMode]);

  return (
    <div
      className={`bg-white rounded-[16px] p-5 sm:p-6 border border-[#EAE9F2] h-full flex flex-col justify-between hover:border-[#CFC4F6] transition-colors min-h-[300px] ${className}`.trim()}
    >
      <div className="flex-1 flex flex-col">
        {/* Header & Controls */}
        <div className="flex items-center justify-between gap-2.5 mb-4">
          <h3 className="text-[16.5px] font-bold text-[#11131E]">
            {viewMode === 'stock' ? 'Top Stock' : 'Top Selling'}
          </h3>
          <div
            className="flex items-center bg-[#F6F4FF] p-0.5 rounded-full border border-[#EAE4FA]"
            role="tablist"
            aria-label="Inventory ranking criteria"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'stock'}
              onClick={() => setViewMode('stock')}
              className={`px-3 min-h-[44px] lg:min-h-[28px] text-xs font-semibold rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
                viewMode === 'stock'
                  ? 'bg-[#5329D6] text-white font-bold'
                  : 'text-[#4E5266] hover:text-[#11131E]'
              }`}
            >
              Stock
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'selling'}
              onClick={() => setViewMode('selling')}
              className={`px-3 min-h-[44px] lg:min-h-[28px] text-xs font-semibold rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
                viewMode === 'selling'
                  ? 'bg-[#5329D6] text-white font-bold'
                  : 'text-[#4E5266] hover:text-[#11131E]'
              }`}
            >
              Sales
            </button>
          </div>
        </div>

        {/* Content State: Loading, Empty, or List */}
        {isLoading ? (
          <div className="divide-y divide-[#F2F1F8] flex-1 flex flex-col justify-start">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1 min-w-0 pr-3">
                  <Skeleton width={36} height={36} borderRadius={12} />
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <Skeleton width="75%" height={14} borderRadius={4} />
                    <Skeleton width="45%" height={12} borderRadius={4} />
                  </div>
                </div>
                <Skeleton width={60} height={16} borderRadius={4} />
              </div>
            ))}
          </div>
        ) : displayProducts.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
            <p className="text-xs text-[#6B7686]">No products recorded in database.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#F2F1F8] flex-1 flex flex-col justify-start">
            {displayProducts.map((p) => {
              const isOutOfStock = p.stock <= 0;
              const isLowStock = !isOutOfStock && p.stock <= p.reorderLevel;

              return (
                <div
                  key={p.id || p.name}
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate('/products')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate('/products');
                    }
                  }}
                  className="py-2.5 flex items-center justify-between group cursor-pointer hover:bg-[#FAF9FF] -mx-2 px-2 rounded-xl transition-colors"
                  aria-label={`${p.name}, SKU ${p.sku || 'N/A'}. ${p.stock} in stock, ${p.sold} sold.`}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <ProductIcon name={p.name} type={p.iconType} />
                    <div className="min-w-0">
                      <span className="text-[13.5px] font-semibold text-[#11131E] truncate block">
                        {p.name}
                      </span>
                      {p.sku && (
                        <span className="text-[12px] font-normal text-[#666B7F] truncate block">
                          SKU: {p.sku}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-3">
                    <span className="text-xs font-semibold text-[#11131E] tabular-nums block">
                      {p.stock.toLocaleString('en-IN')} {p.unit}
                    </span>
                    {viewMode === 'stock' ? (
                      isOutOfStock ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[7px] text-[11px] font-semibold text-[#C53030] bg-[#FDECEC] mt-0.5">
                          Out of Stock
                        </span>
                      ) : isLowStock ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[7px] text-[11px] font-semibold text-[#B45309] bg-[#FEF4E4] mt-0.5">
                          Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-[7px] text-[11px] font-semibold text-[#15803D] bg-[#DCF5E6] mt-0.5">
                          In Stock
                        </span>
                      )
                    ) : p.sold > 0 ? (
                      <span className="text-[11px] font-semibold text-[#15803D] tabular-nums block">
                        {p.sold} sold
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#666B7F] block">
                        0 sold
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
