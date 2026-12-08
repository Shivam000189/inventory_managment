import React, { useState, useEffect } from 'react';
import {
  Plus,
  CheckCircle2,
  Clock,
  Printer,
  X,
  Trash2,
  PackageCheck,
  AlertCircle,
  Phone,
  Mail,
  MapPin,
  CreditCard,
} from 'lucide-react';
import { SearchInput } from '../components/common/SearchInput';
import { useApp } from '../context/AppContext';
import { PurchaseOrder, POItem, POStatus } from '../types';
import { formatINR } from '../lib/formatters';

export const PurchaseOrdersPage: React.FC = () => {
  const {
    purchaseOrders,
    createPurchaseOrder,
    updatePOStatus,
    receivePOItems,
    suppliers,
    products,
    businessProfile,
  } = useApp();

  const [activeTab, setActiveTab] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [viewingPO, setViewingPO] = useState<PurchaseOrder | null>(null);
  const [receivingPO, setReceivingPO] = useState<PurchaseOrder | null>(null);
  const [receivingMap, setReceivingMap] = useState<Record<string, number>>({});

  // New PO Form State
  const [selectedSupplierId, setSelectedSupplierId] = useState(suppliers[0]?.id || '');
  const [expectedDate, setExpectedDate] = useState('05 Nov 2026');
  const [poError, setPoError] = useState('');
  const [isSubmittingPO, setIsSubmittingPO] = useState(false);

  useEffect(() => {
    if (!selectedSupplierId && suppliers.length > 0) {
      setSelectedSupplierId(suppliers[0].id);
    }
  }, [suppliers, selectedSupplierId]);

  const selectedSupplier = suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0];

  const [poLines, setPoLines] = useState<
    { productId: string; quantity: number; unitCost: number; taxRate: number }[]
  >([
    {
      productId: products[0]?.id || '',
      quantity: 50,
      unitCost: products[0]?.purchasePrice || 100,
      taxRate: products[0]?.taxRate || 18,
    },
  ]);
  const [shippingFee, setShippingFee] = useState(300);
  const [discountAmount, setDiscountAmount] = useState(0);

  const statuses: (string | POStatus)[] = [
    'All',
    'Ordered',
    'Partially received',
    'Received',
    'Draft',
    'Cancelled',
  ];

  const getStatusCount = (st: string) => {
    if (st === 'All') return purchaseOrders.length;
    return purchaseOrders.filter((po) => po.status === st).length;
  };

  const getStatusBadgeClasses = (st: string) => {
    switch (st) {
      case 'Ordered':
        return 'text-[#5329D6] bg-[#EFEBFD]';
      case 'Partially received':
        return 'text-[#B45309] bg-[#FEF4E4]';
      case 'Received':
        return 'text-[#15803D] bg-[#E8F8EE]';
      case 'Draft':
        return 'text-[#666B7F] bg-[#F3F2F8]';
      case 'Cancelled':
        return 'text-[#C53030] bg-[#FDECEC]';
      default:
        return 'text-[#666B7F] bg-[#F3F2F8]';
    }
  };

  const filteredPOs = purchaseOrders.filter((po) => {
    const matchesSearch =
      po.poNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      po.supplierName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTab = activeTab === 'All' || po.status === activeTab;
    return matchesSearch && matchesTab;
  });

  const handleAddLine = () => {
    const nextProd = products.length > 0 ? (products[poLines.length % products.length] || products[0]) : null;
    setPoLines([
      ...poLines,
      {
        productId: nextProd?.id || '',
        quantity: 20,
        unitCost: nextProd?.purchasePrice || 0,
        taxRate: nextProd?.taxRate || 18,
      },
    ]);
  };

  const handleRemoveLine = (index: number) => {
    setPoLines(poLines.filter((_, i) => i !== index));
  };

  // Calculations for new PO
  const calculatedItems: POItem[] = poLines
    .map((line) => {
      const prod = products.find((p) => p.id === line.productId) || (products.length > 0 ? products[0] : null);
      const itemSubtotal = line.quantity * line.unitCost;
      const tax = (itemSubtotal * line.taxRate) / 100;
      return {
        productId: prod?.id || line.productId || '',
        productName: prod?.name || 'Product',
        sku: prod?.sku || '',
        orderedQty: line.quantity,
        receivedQty: 0,
        unitCost: line.unitCost,
        taxRate: line.taxRate,
        lineTotal: Math.round(itemSubtotal + tax),
      };
    });

  const subtotal = calculatedItems.reduce(
    (acc, it) => acc + it.orderedQty * it.unitCost,
    0
  );
  const totalTax = calculatedItems.reduce(
    (acc, it) => acc + (it.orderedQty * it.unitCost * it.taxRate) / 100,
    0
  );
  const grandTotal = Math.round(subtotal + totalTax + shippingFee - discountAmount);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sup = suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0];
    if (!sup) {
      setPoError('Please select or add a supplier before creating a purchase order.');
      return;
    }
    if (calculatedItems.length === 0) {
      setPoError('Please add at least one line item to the purchase order.');
      return;
    }
    setPoError('');
    setIsSubmittingPO(true);
    try {
      await createPurchaseOrder({
        supplierId: sup.id,
        supplierName: sup.name,
        orderDate: '26 Oct 2026',
        expectedDate,
        items: calculatedItems,
        subtotal,
        discount: discountAmount,
        tax: totalTax,
        shipping: shippingFee,
        total: grandTotal,
        paymentStatus: 'Unpaid',
        status: 'Ordered',
      });
      setIsCreateOpen(false);
    } catch (err: any) {
      setPoError(err?.message || 'Failed to create purchase order.');
    } finally {
      setIsSubmittingPO(false);
    }
  };

  const handleReceiveConfirm = () => {
    if (!receivingPO) return;
    receivePOItems(receivingPO.id, receivingMap);
    setReceivingPO(null);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Purchase Orders
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Create supplier purchase orders, track delivery statuses, and receive incoming stock.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setPoError('');
            setIsCreateOpen(true);
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-[#5329D6] hover:bg-[#451EB8] rounded-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
        >
          <Plus size={16} aria-hidden="true" />
          <span>New Purchase Order</span>
        </button>
      </div>

      {/* Segmented Pill Tabs + Right Search Bar (matching port 3000) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="grid grid-cols-3 sm:inline-flex sm:items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] w-full xl:w-auto">
          {statuses.map((st) => {
            const count = getStatusCount(st);
            const isActive = activeTab === st;
            const label = st === 'Partially received' ? 'Partial' : st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setActiveTab(st)}
                className={`px-2 sm:px-3.5 py-1.5 text-[12px] sm:text-[13px] rounded-[8px] transition-all whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
                  isActive
                    ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                    : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
                }`}
                title={st}
              >
                <span>{label}</span>
                <span className={`text-[11px] sm:text-[11.5px] tabular-nums ${isActive ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search PO # or supplier..."
          ariaLabel="Search purchase orders"
          className="w-full xl:w-[250px]"
        />
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
        {filteredPOs.length === 0 ? (
          <div className="py-14 px-4 text-center flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-full bg-[#F3F0FF] text-[#5329D6] flex items-center justify-center mb-3">
              <PackageCheck size={20} aria-hidden="true" />
            </div>
            <h3 className="text-[15.5px] font-semibold text-[#11131E]">
              No Purchase Orders Found
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1 max-w-md leading-relaxed">
              {searchQuery || activeTab !== 'All'
                ? 'Try adjusting your search query or selected status tab.'
                : 'No purchase orders created yet. Click "New Purchase Order" to place an order.'}
            </p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-[#FAF9FE] border-b border-[#EFEFF6] text-[12px] font-semibold text-[#666B7F]">
                <th className="py-3 px-4">PO Number</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Dates</th>
                <th className="py-3 px-4 text-right">Items</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F1F8] text-[13.5px]">
              {filteredPOs.map((po) => (
                <tr
                  key={po.id}
                  onClick={() => setViewingPO(po)}
                  className="hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                >
                  <td className="py-3.5 px-4 font-bold text-[#5329D6] tabular-nums whitespace-nowrap">
                    {po.poNumber}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#11131E]">{po.supplierName}</td>
                  <td className="py-3.5 px-4 text-[12.5px] text-[#666B7F] tabular-nums whitespace-nowrap">
                    <div>Ordered: {po.orderDate}</div>
                    <div>ETA: {po.expectedDate}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-[#4E5266]">
                    {po.items.length} {po.items.length === 1 ? 'SKU' : 'SKUs'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold text-[#11131E] tabular-nums">
                    {formatINR(po.total)}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-[7px] text-[12px] font-semibold whitespace-nowrap ${getStatusBadgeClasses(po.status)}`}
                    >
                      {po.status}
                    </span>
                  </td>
                  <td
                    className="py-3.5 px-4 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      {po.status !== 'Received' && po.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReceivingPO(po);
                            const initialMap: Record<string, number> = {};
                            po.items.forEach((item) => {
                              initialMap[item.productId] = Math.max(
                                0,
                                item.orderedQty - item.receivedQty
                              );
                            });
                            setReceivingMap(initialMap);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 py-1 px-2.5 text-[12px] font-medium text-[#1E2030] bg-white border border-[#E2E1EC] hover:bg-[#F8F7FC] hover:border-[#CFC9E2] rounded-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <PackageCheck className="w-3.5 h-3.5 text-[#15803D]" />
                          <span>Receive</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewingPO(po)}
                        className="p-1.5 rounded-lg text-[#4E5266] hover:bg-[#F3F2F8] transition-colors cursor-pointer"
                        title="View PO Details"
                        aria-label={`View ${po.poNumber}`}
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Create Purchase Order Modal / Drawer */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-3xl w-full border border-[#EAE9F2] shadow-2xl p-6 animate-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between border-b border-[#EAE9F2] pb-3 mb-4">
                <div>
                  <h3 className="text-base font-semibold text-[#11131E]">New Purchase Order</h3>
                  <p className="text-xs text-[#666B7F]">Draft order items and generate purchase order.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="p-1.5 rounded-lg text-[#666B7F] hover:bg-[#FAF9FF]"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#11131E]">
                      Select Supplier *
                    </label>
                  </div>
                  <select
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#EAE9F2] text-xs bg-white text-[#11131E] font-medium outline-none focus:border-[#5329D6] transition-colors"
                  >
                    {suppliers.length === 0 ? (
                      <option value="">No suppliers found</option>
                    ) : (
                      suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} {s.contactPerson ? `(${s.contactPerson})` : ''} {s.phone ? `— ${s.phone}` : ''}
                        </option>
                      ))
                    )}
                  </select>

                  {/* Selected Supplier Preview Card */}
                  {selectedSupplier && (
                    <div className="mt-2.5 p-3 rounded-xl bg-[#FAF9FF] border border-[#EAE9F2] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#11131E]">{selectedSupplier.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EBF3EB] text-[#4A784E] font-semibold">
                          Active Supplier
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[#666B7F] text-[11px] pt-1 border-t border-[#EAE9F2]/70">
                        {selectedSupplier.contactPerson && (
                          <div>Contact: <span className="text-[#11131E] font-medium">{selectedSupplier.contactPerson}</span></div>
                        )}
                        {selectedSupplier.phone && (
                          <div>Phone: <span className="text-[#11131E] font-medium">{selectedSupplier.phone}</span></div>
                        )}
                        {selectedSupplier.gstin && (
                          <div>GSTIN: <span className="text-[#11131E] font-medium">{selectedSupplier.gstin}</span></div>
                        )}
                        {selectedSupplier.paymentTerms && (
                          <div>Terms: <span className="text-[#11131E] font-medium">{selectedSupplier.paymentTerms}</span></div>
                        )}
                        {selectedSupplier.address && (
                          <div className="col-span-2 truncate">Address: <span className="text-[#11131E] font-medium">{selectedSupplier.address}</span></div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#11131E] mb-1.5">
                    Expected Delivery Date *
                  </label>
                  <input
                    type="text"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#EAE9F2] text-xs outline-none focus:border-[#5329D6]"
                    placeholder="e.g. 05 Nov 2026"
                  />
                </div>
              </div>

              {/* Line Items Table */}
              <div className="border border-[#EAE9F2] rounded-2xl p-3 bg-[#FAF9FF]/30 mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#11131E]">Order Line Items</span>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="text-xs font-semibold bg-[#5329D6] hover:bg-[#451EB8] text-white px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {poLines.map((line, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-[#EAE9F2] text-xs"
                    >
                      <div className="col-span-5">
                        <select
                          value={line.productId}
                          onChange={(e) => {
                            const prod = products.find((p) => p.id === e.target.value);
                            const updated = [...poLines];
                            updated[idx].productId = e.target.value;
                            if (prod) {
                              updated[idx].unitCost = prod.purchasePrice;
                              updated[idx].taxRate = prod.taxRate;
                            }
                            setPoLines(updated);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-[#EAE9F2] outline-none text-xs"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.sku})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-2">
                        <input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(e) => {
                            const updated = [...poLines];
                            updated[idx].quantity = parseInt(e.target.value) || 1;
                            setPoLines(updated);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-[#EAE9F2] outline-none text-center font-bold tabular-nums"
                          placeholder="Qty"
                        />
                      </div>

                      <div className="col-span-2">
                        <input
                          type="number"
                          min={0}
                          value={line.unitCost}
                          onChange={(e) => {
                            const updated = [...poLines];
                            updated[idx].unitCost = parseFloat(e.target.value) || 0;
                            setPoLines(updated);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-[#EAE9F2] outline-none text-right font-semibold tabular-nums"
                          placeholder="Cost"
                        />
                      </div>

                      <div className="col-span-2 text-right font-bold text-[#11131E] tabular-nums">
                        {formatINR(line.quantity * line.unitCost)}
                      </div>

                      <div className="col-span-1 text-right">
                        {poLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            className="text-[#D64545] p-1 hover:bg-[#FDECEC] rounded"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Summary Breakdown */}
              <div className="bg-[#FAF9FF] rounded-2xl p-4 border border-[#EAE9F2] space-y-2 text-xs">
                <div className="flex justify-between text-[#666B7F]">
                  <span>Subtotal</span>
                  <span className="font-semibold text-[#11131E] tabular-nums">{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#666B7F]">
                  <span>Estimated GST Taxes</span>
                  <span className="font-semibold text-[#11131E] tabular-nums">{formatINR(totalTax)}</span>
                </div>
                <div className="flex justify-between text-[#666B7F] items-center">
                  <span>Shipping & Freight</span>
                  <input
                    type="number"
                    min={0}
                    value={shippingFee}
                    onChange={(e) => setShippingFee(parseFloat(e.target.value) || 0)}
                    className="w-20 px-2 py-0.5 rounded border border-[#EAE9F2] bg-white text-right text-xs font-semibold tabular-nums"
                  />
                </div>
                <div className="border-t border-[#EAE9F2] pt-2 flex justify-between text-sm font-bold text-[#11131E]">
                  <span>Grand Total</span>
                  <span className="text-base text-[#2E8B57] tabular-nums">{formatINR(grandTotal)}</span>
                </div>
              </div>
            </div>

            {poError && (
              <div className="mt-3 p-3 rounded-xl bg-[#FDECEC] border border-[#FAC7C7] text-xs text-[#D64545] flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{poError}</span>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3 pt-3 border-t border-[#EAE9F2]">
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="px-4 py-2 text-xs font-semibold bg-[#5329D6] hover:bg-[#451EB8] text-white rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateSubmit}
                disabled={isSubmittingPO}
                className="px-5 py-2 rounded-xl bg-[#5329D6] hover:bg-[#451EB8] !text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                style={{ color: '#ffffff' }}
              >
                {isSubmittingPO ? 'Sending PO...' : 'Send Purchase Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receive Goods Modal */}
      {receivingPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-xl w-full border border-[#EAE9F2] shadow-2xl p-6 animate-in zoom-in-95 duration-150">
            <h3 className="text-base font-semibold text-[#11131E] mb-1">
              Receive Goods: {receivingPO.poNumber}
            </h3>
            <p className="text-xs text-[#666B7F] mb-4">
              Confirm verified items delivered from {receivingPO.supplierName}. Stock counts will immediately increment.
            </p>

            <div className="space-y-3 mb-5 max-h-72 overflow-y-auto">
              {receivingPO.items.map((item) => {
                const remaining = item.orderedQty - item.receivedQty;
                return (
                  <div
                    key={item.productId}
                    className="p-3 rounded-xl border border-[#EAE9F2] bg-[#FAF9FF]/40 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#11131E]">{item.productName}</div>
                      <div className="text-[11px] text-[#666B7F]">
                        Ordered: {item.orderedQty} · Received so far: {item.receivedQty} · Remaining: {remaining}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#666B7F]">Receiving:</span>
                      <input
                        type="number"
                        min={0}
                        max={remaining}
                        value={receivingMap[item.productId] ?? remaining}
                        onChange={(e) =>
                          setReceivingMap({
                            ...receivingMap,
                            [item.productId]: Math.min(
                              remaining,
                              parseInt(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-16 px-2 py-1 rounded-lg border border-[#DDD3C4] bg-white text-center font-bold tabular-nums"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAE9F2]">
              <button
                type="button"
                onClick={() => setReceivingPO(null)}
                className="px-3.5 py-1.5 text-xs font-semibold bg-white border border-[#E2E1EC] hover:bg-[#F8F7FC] text-[#181A25] rounded-[10px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReceiveConfirm}
                className="px-4 py-1.5 bg-[#5329D6] text-white text-xs font-semibold rounded-[10px] hover:bg-[#451EB8] cursor-pointer"
              >
                Confirm Goods Inward
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PO Printable Detail View Modal */}
      {viewingPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-2xl w-full border border-[#EAE9F2] shadow-2xl p-6 max-h-[92vh] overflow-y-auto">
            {/* Printable Sheet */}
            <div className="border border-[#EAE9F2] rounded-2xl p-6 bg-white space-y-5">
              <div className="flex items-start justify-between border-b border-[#EAE9F2] pb-4">
                <div>
                  <h2 className="text-xl font-bold text-[#11131E] tracking-tight">PURCHASE ORDER</h2>
                  <div className="text-xs font-mono text-[#666B7F] mt-1">{viewingPO.poNumber}</div>
                  <div className="text-xs text-[#666B7F]">Date: {viewingPO.orderDate}</div>
                </div>
                <div className="text-right text-xs text-[#666B7F]">
                  <div className="font-bold text-sm text-[#11131E]">{businessProfile.name}</div>
                  <div>GSTIN: {businessProfile.taxNumber}</div>
                  <div>{businessProfile.phone}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="font-bold text-[#11131E]">Supplier:</span>
                  <div className="text-[#666B7F] mt-1">
                    <div className="font-semibold text-[#11131E]">{viewingPO.supplierName}</div>
                    <div>Expected Delivery: {viewingPO.expectedDate}</div>
                    <div>Status: {viewingPO.status}</div>
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-bold text-[#11131E]">Ship To:</span>
                  <div className="text-[#666B7F] mt-1">
                    <div>{businessProfile.address}</div>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-[#FAF9FF] border-b border-[#EAE9F2] text-[#8C867A] text-[11px] font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="py-2 px-2">Item Description</th>
                      <th className="py-2 px-2 text-center">Ordered</th>
                      <th className="py-2 px-2 text-center">Received</th>
                      <th className="py-2 px-2 text-right">Unit Cost</th>
                      <th className="py-2 px-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F1F8]">
                    {viewingPO.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-2 font-medium text-[#11131E]">{it.productName}</td>
                        <td className="py-2 px-2 text-center tabular-nums">{it.orderedQty}</td>
                        <td className="py-2 px-2 text-center tabular-nums text-[#2E8B57] font-semibold">{it.receivedQty}</td>
                        <td className="py-2 px-2 text-right tabular-nums whitespace-nowrap">{formatINR(it.unitCost)}</td>
                        <td className="py-2 px-2 text-right font-bold tabular-nums whitespace-nowrap">{formatINR(it.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-[#EAE9F2] pt-3 flex justify-between font-bold text-sm text-[#11131E]">
                <span>Total Amount</span>
                <span className="text-base text-[#2E8B57] tabular-nums">{formatINR(viewingPO.total)}</span>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-1.5 bg-[#5329D6] hover:bg-[#451EB8] rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={15} />
                <span>Print PO</span>
              </button>

              <button
                type="button"
                onClick={() => setViewingPO(null)}
                className="px-4 py-1.5 bg-white border border-[#E2E1EC] text-[#181A25] text-xs font-semibold rounded-[10px] hover:bg-[#F8F7FC] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
