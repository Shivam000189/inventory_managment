import React, { useState } from 'react';
import {
  Plus,
  Phone,
  Mail,
  Building,
  CreditCard,
  Calendar,
  X,
  ArrowRight,
  Receipt,
  Package,
  Eye,
  Pencil,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import { Badge } from '../components/common/Badge';
import { SearchInput } from '../components/common/SearchInput';
import {
  Suppliers3DIcon,
  PaymentCoin3DIcon,
  PurchaseOrder3DIcon,
} from '../components/common/Icons3D';
import { useApp } from '../context/AppContext';
import { Supplier } from '../types';
import { formatINR } from '../lib/formatters';

export const SuppliersPage: React.FC = () => {
  const { suppliers, addSupplier, updateSupplier, purchaseOrders, products, navigate } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [supplierTab, setSupplierTab] = useState<'all' | 'active' | 'payables' | 'inactive'>('all');
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [viewingSupplier, setViewingSupplier] = useState<Supplier | null>(null);
  const [detailTab, setDetailTab] = useState<'pos' | 'products' | 'ledger'>('pos');

  const [formData, setFormData] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstin: '',
    address: '',
    paymentTerms: 'Net 30' as 'COD' | 'Net 15' | 'Net 30' | 'Net 60',
    outstandingBalance: 0,
    status: 'active' as 'active' | 'inactive',
    notes: '',
  });

  const activeCount = suppliers.filter((s) => s.status === 'active').length;
  const withPayablesCount = suppliers.filter((s) => Number(s.outstandingBalance || 0) > 0).length;
  const inactiveCount = suppliers.filter((s) => s.status !== 'active').length;
  const totalPayable = suppliers.reduce((acc, s) => acc + s.outstandingBalance, 0);
  const openPOCount = purchaseOrders.filter(
    (p) => p.status === 'Ordered' || p.status === 'Partially received'
  ).length;

  const filteredSuppliers = suppliers.filter((s) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      s.name.toLowerCase().includes(q) ||
      s.contactPerson.toLowerCase().includes(q) ||
      s.phone.includes(q);
    if (!matchesSearch) return false;
    if (supplierTab === 'active') return s.status === 'active';
    if (supplierTab === 'payables') return Number(s.outstandingBalance || 0) > 0;
    if (supplierTab === 'inactive') return s.status !== 'active';
    return true;
  });

  const handleOpenAdd = () => {
    setEditingSupplier(null);
    setFormData({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      gstin: '',
      address: '',
      paymentTerms: 'Net 30',
      outstandingBalance: 0,
      status: 'active',
      notes: '',
    });
    setIsAddDrawerOpen(true);
  };

  const handleOpenEdit = (s: Supplier) => {
    setEditingSupplier(s);
    setFormData({
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      gstin: s.gstin,
      address: s.address,
      paymentTerms: s.paymentTerms,
      outstandingBalance: s.outstandingBalance,
      status: s.status,
      notes: s.notes || '',
    });
    setIsAddDrawerOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingSupplier) {
      updateSupplier(editingSupplier.id, formData);
    } else {
      addSupplier({
        ...formData,
        lastOrderDate: 'Never',
      });
    }
    setIsAddDrawerOpen(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            Suppliers
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Manage distributor contacts, GSTIN records, credit terms, and outstanding payables.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-[#5329D6] hover:bg-[#451EB8] rounded-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
        >
          <Plus size={16} aria-hidden="true" />
          <span>Add Supplier</span>
        </button>
      </div>

      {/* 3 StatCards (matching port 3000) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <StatCard
          icon={<Suppliers3DIcon size={24} />}
          tone="lavender"
          label="Active Suppliers"
          value={activeCount}
          subtext={`${suppliers.length} total registered vendors`}
        />
        <StatCard
          icon={<PaymentCoin3DIcon size={24} />}
          tone="cream"
          label="Outstanding Payable"
          value={formatINR(totalPayable)}
          subtext="Pending vendor invoice settlements"
        />
        <StatCard
          icon={<PurchaseOrder3DIcon size={24} />}
          tone="blue"
          label="Open Purchase Orders"
          value={openPOCount}
          subtext="Draft, sent & partial shipments"
          onClick={() => navigate('/purchase-orders')}
        />
      </div>

      {/* Segmented Pill Tabs + Right Search Bar (matching port 3000) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:inline-flex sm:items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] w-full xl:w-auto">
          {(
            [
              { id: 'all', label: 'All Suppliers', count: suppliers.length },
              { id: 'active', label: 'Active', count: activeCount },
              { id: 'payables', label: 'With Payables', count: withPayablesCount },
              { id: 'inactive', label: 'On Hold', count: inactiveCount },
            ] as const
          ).map((t) => {
            const isActive = supplierTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSupplierTab(t.id)}
                className={`px-2.5 sm:px-3.5 py-1.5 text-[12px] sm:text-[13px] rounded-[8px] transition-all whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
                  isActive
                    ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                    : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
                }`}
              >
                <span>{t.label}</span>
                <span className={`text-[11px] sm:text-[11.5px] tabular-nums ${isActive ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search supplier, contact..."
          ariaLabel="Search suppliers"
          className="w-full xl:w-[260px]"
        />
      </div>

      {/* Suppliers Table */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
        {filteredSuppliers.length === 0 ? (
          <div className="py-14 px-4 text-center flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-full bg-[#F3F0FF] text-[#5329D6] flex items-center justify-center mb-3">
              <Building size={20} aria-hidden="true" />
            </div>
            <h3 className="text-[15.5px] font-semibold text-[#11131E]">
              No Suppliers Found
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1 max-w-md leading-relaxed">
              {searchQuery || supplierTab !== 'all'
                ? 'Try adjusting your search query or selected tab.'
                : 'No suppliers added yet. Click "Add Supplier" to register your first vendor.'}
            </p>
          </div>
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-[#FAF9FE] border-b border-[#EFEFF6] text-[12px] font-semibold text-[#666B7F]">
                <th className="py-3 px-4">Supplier Business</th>
                <th className="py-3 px-4">Contact & Phone</th>
                <th className="py-3 px-4">Terms</th>
                <th className="py-3 px-4 text-right">Payable</th>
                <th className="py-3 px-4">Last Order</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F1F8] text-[13.5px]">
              {filteredSuppliers.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => setViewingSupplier(s)}
                  className="hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                >
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[#11131E]">{s.name}</p>
                    <p className="text-[12px] text-[#666B7F] tabular-nums">
                      {s.address ? `${s.address} · ` : ''}GSTIN: {s.gstin || 'N/A'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-[#11131E]">{s.contactPerson}</p>
                    <p className="text-[12px] text-[#666B7F] tabular-nums">
                      {s.phone}{s.email ? ` · ${s.email}` : ''}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-[#4E5266] whitespace-nowrap">
                    {s.paymentTerms}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold tabular-nums">
                    {s.outstandingBalance > 0 ? (
                      <span className="text-[#11131E]">{formatINR(s.outstandingBalance)}</span>
                    ) : (
                      <span className="text-[#15803D]">₹ 0</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[#666B7F] tabular-nums whitespace-nowrap">{s.lastOrderDate}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-[7px] text-[12px] font-semibold whitespace-nowrap ${
                        s.status === 'active'
                          ? 'text-[#15803D] bg-[#E8F8EE]'
                          : 'text-[#666B7F] bg-[#F3F2F8]'
                      }`}
                    >
                      {s.status === 'active' ? 'Active' : 'On Hold'}
                    </span>
                  </td>
                  <td
                    className="py-3.5 px-4 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingSupplier(s)}
                        title="View Supplier Details"
                        aria-label={`View ${s.name}`}
                        className="p-1.5 rounded-lg text-[#5329D6] hover:bg-[#F3F0FF] transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(s)}
                        title="Edit Supplier"
                        aria-label={`Edit ${s.name}`}
                        className="p-1.5 rounded-lg text-[#4E5266] hover:bg-[#F3F2F8] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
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

      {/* Add / Edit Drawer */}
      {isAddDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs transition-opacity"
            onClick={() => setIsAddDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-lg bg-white border-l border-[#EAE9F2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200">
              <div className="p-5 border-b border-[#EAE9F2] flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-[#11131E]">
                    {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
                  </h3>
                  <p className="text-xs text-[#666B7F]">
                    Save vendor profile and credit terms.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-[#666B7F] hover:bg-[#FAF9FF]"
                >
                  <X size={18} />
                </button>
              </div>

              <form id="supplier-form" onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#11131E] mb-1">
                    Company / Vendor Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Apex Garments Pvt Ltd"
                    className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs focus:border-[#5329D6] outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Contact Person *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.contactPerson}
                      onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                      placeholder="e.g. Harish Mehta"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none focus:border-[#5329D6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+91 98201 54321"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none focus:border-[#5329D6]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="orders@vendor.com"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      GSTIN / Tax ID
                    </label>
                    <input
                      type="text"
                      value={formData.gstin}
                      onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                      placeholder="27AAACA1234A1Z1"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Payment Terms
                    </label>
                    <select
                      value={formData.paymentTerms}
                      onChange={(e) => setFormData({ ...formData, paymentTerms: e.target.value as any })}
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs bg-white outline-none"
                    >
                      <option value="COD">Cash On Delivery (COD)</option>
                      <option value="Net 15">Net 15 Days</option>
                      <option value="Net 30">Net 30 Days</option>
                      <option value="Net 60">Net 60 Days</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Status
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs bg-white outline-none"
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#11131E] mb-1">
                    Warehouse / Office Address
                  </label>
                  <textarea
                    rows={2}
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Plot / Street / City / State"
                    className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none resize-none"
                  />
                </div>
              </form>

              <div className="p-4 bg-[#FAF9FF] border-t border-[#EAE9F2] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddDrawerOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#666B7F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="supplier-form"
                  className="px-5 py-2 rounded-xl bg-[#5329D6] hover:bg-[#451EB8] text-white text-xs font-semibold cursor-pointer"
                >
                  {editingSupplier ? 'Update Supplier' : 'Save Supplier'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Supplier Detail Drawer */}
      {viewingSupplier && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs"
            onClick={() => setViewingSupplier(null)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-xl bg-white border-l border-[#EAE9F2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200">
              <div className="p-5 border-b border-[#EAE9F2]">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#FAF9FF] text-[#666B7F] border border-[#EAE9F2] flex items-center justify-center font-bold text-sm">
                      {viewingSupplier.name.slice(0, 2)}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#11131E]">{viewingSupplier.name}</h3>
                      <div className="text-xs text-[#666B7F]">
                        Contact: {viewingSupplier.contactPerson} · {viewingSupplier.phone}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingSupplier(null)}
                    className="p-1 rounded-lg text-[#666B7F] hover:bg-[#FAF9FF]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="p-3 rounded-xl bg-[#FAF9FF] border border-[#EAE9F2]">
                    <div className="text-[11px] text-[#666B7F]">Outstanding Payable</div>
                    <div className="text-lg font-bold text-[#D64545] tabular-nums mt-0.5">
                      {formatINR(viewingSupplier.outstandingBalance)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FAF9FF] border border-[#EAE9F2]">
                    <div className="text-[11px] text-[#666B7F]">Payment Terms</div>
                    <div className="text-base font-bold text-[#11131E] mt-0.5">
                      {viewingSupplier.paymentTerms}
                    </div>
                  </div>
                </div>

                {/* Sub-tabs */}
                <div className="flex gap-4 border-b border-[#EAE9F2] mt-4 pt-1">
                  <button
                    type="button"
                    onClick={() => setDetailTab('pos')}
                    className={`pb-2 text-xs font-semibold border-b-2 -mb-px ${
                      detailTab === 'pos'
                        ? 'border-[#5329D6] text-[#11131E]'
                        : 'border-transparent text-[#666B7F]'
                    }`}
                  >
                    Purchase Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('products')}
                    className={`pb-2 text-xs font-semibold border-b-2 -mb-px ${
                      detailTab === 'products'
                        ? 'border-[#5329D6] text-[#11131E]'
                        : 'border-transparent text-[#666B7F]'
                    }`}
                  >
                    Catalog Products
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5">
                {detailTab === 'pos' ? (
                  <div className="space-y-3">
                    {purchaseOrders
                      .filter((p) => p.supplierId === viewingSupplier.id)
                      .map((po) => (
                        <div
                          key={po.id}
                          className="p-3.5 rounded-xl border border-[#EAE9F2] bg-[#FAF9FF]/40 flex items-center justify-between"
                        >
                          <div>
                            <div className="font-semibold text-xs text-[#11131E]">{po.poNumber}</div>
                            <div className="text-[11px] text-[#666B7F]">
                              Order Date: {po.orderDate} · {po.items.length} items
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-xs text-[#11131E] tabular-nums">
                              {formatINR(po.total)}
                            </div>
                            <Badge variant={po.status === 'Received' ? 'success' : 'warning'}>
                              {po.status}
                            </Badge>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {products
                      .filter((p) => p.supplierId === viewingSupplier.id)
                      .map((prod) => (
                        <div
                          key={prod.id}
                          className="p-3 rounded-xl border border-[#EAE9F2] flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#11131E]">{prod.name}</div>
                            <div className="text-[#9A948A]">SKU: {prod.sku}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-[#11131E] tabular-nums">
                              Cost: {formatINR(prod.purchasePrice)}
                            </div>
                            <span className="text-[#666B7F]">Stock: {prod.stock}</span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="p-4 bg-[#FAF9FF] border-t border-[#EAE9F2] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setViewingSupplier(null);
                    navigate('/purchase-orders');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#5329D6] text-white text-xs font-semibold hover:bg-[#451EB8]"
                >
                  Create Purchase Order
                </button>
                <button
                  type="button"
                  onClick={() => setViewingSupplier(null)}
                  className="text-xs text-[#666B7F] hover:text-[#11131E]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
