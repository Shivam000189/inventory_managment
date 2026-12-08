import React from 'react';
import { ChevronRight, ArrowRight, CheckCircle2 } from 'lucide-react';
import { ProductIcon } from '../common/ProductIcon';
import { useApp } from '../../context/AppContext';

export const StockAlertsCard: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { products, loadingStates, navigate } = useApp();

  const isProductsLoading = loadingStates?.products;

  // Find low stock items
  const lowStockItems = products
    .filter((p) => Number(p.stock ?? 0) <= Number(p.reorderLevel ?? 10))
    .slice(0, 4);

  return (
    <div className={`bg-white rounded-[16px] p-5 sm:p-6 border border-[#EAE9F2] h-full flex flex-col justify-between hover:border-[#CFC4F6] transition-colors min-h-[280px] ${className}`.trim()}>
      <div className="flex-1 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[16.5px] font-bold text-[#11131E]">Stock Alerts</h3>
          <button
            type="button"
            onClick={() => navigate('/inventory')}
            className="text-[12.5px] font-semibold text-[#5329D6] hover:text-[#451EB8] inline-flex items-center gap-1 min-h-[44px] lg:min-h-[32px] px-2 -mr-2 rounded-lg cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
          >
            <span>Open Ledger</span>
            <ArrowRight size={13} />
          </button>
        </div>

        {lowStockItems.length === 0 && !isProductsLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-[#666B7F] text-xs">
            <CheckCircle2 size={24} className="text-[#15803D] mb-2 opacity-80" />
            <span className="font-semibold text-[#11131E]">No low stock alerts</span>
            <span className="text-[12px] text-[#666B7F] mt-0.5">All products are adequately stocked.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#F2F1F8] flex-1 flex flex-col justify-start">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate('/inventory')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate('/inventory');
                  }
                }}
                className="py-3 flex items-center justify-between group cursor-pointer hover:bg-[#FAF9FF] -mx-2 px-2 rounded-xl transition-colors"
                aria-label={`${item.name}, SKU ${item.sku}. Only ${item.stock} left in stock.`}
              >
                <div className="flex items-center gap-3 min-w-0 pr-2">
                  <ProductIcon name={item.name} type={item.iconType} />
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-[#11131E] truncate flex items-center gap-1.5">
                      <span>{item.name}</span>
                      {item.sku && (
                        <span className="text-[11.5px] font-normal text-[#666B7F] truncate">
                          (SKU: {item.sku})
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-[7px] text-[11.5px] font-semibold ${
                          Number(item.stock ?? 0) <= 0
                            ? 'text-[#C53030] bg-[#FDECEC]'
                            : 'text-[#B45309] bg-[#FEF4E4]'
                        }`}
                      >
                        {Number(item.stock ?? 0) <= 0 ? 'Out of Stock' : `Only ${item.stock} left`}
                      </span>
                    </div>
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-[#666B7F] group-hover:text-[#5329D6] group-hover:translate-x-0.5 transition-all shrink-0"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
