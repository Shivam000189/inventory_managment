import React from 'react';
import { ArrowRight, Inbox } from 'lucide-react';
import { formatINR } from '../../lib/formatters';
import { useApp } from '../../context/AppContext';

export const RecentTransactionsCard: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { stockMovements, loadingStates, navigate } = useApp();

  const isInventoryLoading = loadingStates?.inventory;
  const transactions = (stockMovements || []).slice(0, 4);

  return (
    <div className={`bg-white rounded-[16px] p-5 sm:p-6 border border-[#EAE9F2] h-full flex flex-col justify-start hover:border-[#CFC4F6] transition-colors min-h-[300px] ${className}`.trim()}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-[16.5px] font-bold text-[#11131E]">Recent Transactions</h3>
        <button
          type="button"
          onClick={() => navigate('/inventory')}
          className="text-[12.5px] font-semibold text-[#5329D6] hover:text-[#451EB8] inline-flex items-center gap-1 min-h-[44px] lg:min-h-[32px] px-2 -mr-2 rounded-lg cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
        >
          <span>View all</span>
          <ArrowRight size={13} />
        </button>
      </div>

      {transactions.length === 0 && !isInventoryLoading ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[#666B7F] text-xs">
          <Inbox size={24} className="text-[#666B7F] mb-2 opacity-60" />
          <span className="font-semibold text-[#11131E]">No transactions recorded yet</span>
          <span className="text-[12px] text-[#666B7F] mt-0.5">Inventory activity and sales will appear here.</span>
        </div>
      ) : (
        <div className="overflow-x-auto min-w-0">
          <table className="w-full text-left text-xs min-w-[320px]">
            <thead>
              <tr className="text-[#666B7F] border-b border-[#EAE9F2] pb-2">
                <th className="font-medium py-2 text-left">Date</th>
                <th className="font-medium py-2 text-left">Type</th>
                <th className="font-medium py-2 text-left">Item</th>
                <th className="font-medium py-2 text-center">Qty</th>
                <th className="font-medium py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F1F8]">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-[#FAF9FF] transition-colors">
                  <td className="py-2.5 text-[#666B7F] whitespace-nowrap text-[12px] tabular-nums">
                    {tx.date}
                  </td>
                  <td className="py-2.5 whitespace-nowrap text-[12px]">
                    <span
                      className={`font-semibold ${
                        tx.type === 'Sale'
                          ? 'text-[#15803D]'
                          : tx.type === 'Purchase'
                          ? 'text-[#5329D6]'
                          : tx.type === 'Stock In'
                          ? 'text-[#15803D]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {tx.type}
                    </span>
                  </td>
                  <td className="py-2.5 font-semibold text-[#11131E] text-[13px] whitespace-nowrap max-w-[160px] truncate" title={tx.productName}>
                    {tx.productName}
                  </td>
                  <td className="py-2.5 text-center text-[#11131E] font-medium tabular-nums text-[12.5px]">
                    {Math.abs(tx.qtyDelta)}
                  </td>
                  <td className="py-2.5 text-right font-bold text-[#11131E] tabular-nums text-[13px]">
                    {formatINR(tx.amount || 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
