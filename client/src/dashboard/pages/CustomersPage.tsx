import React, { useState } from 'react';
import {
  UserCheck,
  Plus,
  Phone,
  Mail,
  CreditCard,
  History,
  X,
  Share2,
  Clock,
  ArrowRight,
  Eye,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import { SearchInput } from '../components/common/SearchInput';
import {
  Customers3DIcon,
  Returns3DIcon,
  PaymentCoin3DIcon,
  Reports3DIcon,
} from '../components/common/Icons3D';
import { StatGridSkeleton, TableSkeleton } from '../../components/ui/Feedback';
import { Badge } from '../components/common/Badge';
import { useApp } from '../context/AppContext';
import { Customer } from '../types';
import { formatINR } from '../lib/formatters';
import { Portal } from '../components/common/Portal';

export const CustomersPage: React.FC = () => {
  const {
    customers,
    isLoadingBackend,
    addCustomer,
    updateCustomer,
    recordCustomerPayment,
    customersActiveTab,
    setCustomersActiveTab,
    bills,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [recordingPaymentCust, setRecordingPaymentCust] = useState<Customer | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState('UPI');

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    type: 'Retail' as 'Retail' | 'Wholesale',
    gstin: '',
    address: '',
    creditLimit: 10000,
  });

  const TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;
  const twoWeeksAgoTime = Date.now() - TWO_WEEKS_MS;

  // Only show customers from the last 2 weeks
  const activeRecentCustomers = customers.filter((c) => {
    if (!c.createdAt) return true;
    const t = new Date(c.createdAt).getTime();
    return isNaN(t) || t >= twoWeeksAgoTime;
  });

  const totalSpentAll = activeRecentCustomers.reduce((acc, c) => acc + c.totalSpent, 0);
  const totalOutstanding = activeRecentCustomers.reduce((acc, c) => acc + c.outstanding, 0);
  const creditCustomers = activeRecentCustomers.filter((c) => c.outstanding > 0);

  const filteredCustomers = (
    customersActiveTab === 'credit' ? creditCustomers : activeRecentCustomers
  ).filter((c) => {
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.email.toLowerCase().includes(q)
    );
  });

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    addCustomer(formData);
    setIsAddDrawerOpen(false);
    setFormData({
      name: '',
      phone: '',
      email: '',
      type: 'Retail',
      gstin: '',
      address: '',
      creditLimit: 10000,
    });
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordingPaymentCust || paymentAmount <= 0) return;
    recordCustomerPayment(recordingPaymentCust.id, paymentAmount, paymentMethod);
    setRecordingPaymentCust(null);
    setPaymentAmount(0);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            {customersActiveTab === 'credit' ? 'Credit & Dues Ledger' : 'Customers & Credit Ledger'}
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Track retail shoppers, wholesale buyers, clinic accounts, and credit dues recovery.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddDrawerOpen(true)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-[#5329D6] hover:bg-[#451EB8] rounded-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
        >
          <Plus size={16} aria-hidden="true" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* StatCards */}
      {isLoadingBackend && customers.length === 0 ? (
        <StatGridSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
          <StatCard
            icon={<Customers3DIcon size={24} />}
            tone="lavender"
            label="Total Customers"
            value={activeRecentCustomers.length}
            subtext="Active retail & B2B accounts"
          />
          <StatCard
            icon={<Returns3DIcon size={24} />}
            tone="mint"
            label="Repeat Purchase Rate"
            value="68%"
            subtext="Customers with 2+ orders"
          />
          <StatCard
            icon={<PaymentCoin3DIcon size={24} />}
            tone="cream"
            label="Credit Outstanding"
            value={formatINR(totalOutstanding)}
            subtext={`${creditCustomers.length} accounts with dues`}
            onClick={() => setCustomersActiveTab('credit')}
          />
          <StatCard
            icon={<Reports3DIcon size={24} />}
            tone="blue"
            label="Avg Lifetime Value"
            value={formatINR(Math.round(totalSpentAll / (customers.length || 1)))}
            subtext="Cumulative spend per account"
          />
        </div>
      )}

      {/* Segmented Pill Tabs + Right Search Bar (matching port 3000) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] w-full md:w-auto">
          <button
            type="button"
            onClick={() => setCustomersActiveTab('all')}
            className={`flex-1 md:flex-initial px-3 sm:px-3.5 py-1.5 text-[12px] sm:text-[13px] rounded-[8px] transition-all whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
              customersActiveTab === 'all'
                ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
            }`}
          >
            <span>All Customers</span>
            <span className={`text-[11px] sm:text-[11.5px] tabular-nums ${customersActiveTab === 'all' ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
              {customers.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCustomersActiveTab('credit')}
            className={`flex-1 md:flex-initial px-3 sm:px-3.5 py-1.5 text-[12px] sm:text-[13px] rounded-[8px] transition-all whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
              customersActiveTab === 'credit'
                ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
            }`}
          >
            <span>Credit & Dues</span>
            <span className={`text-[11px] sm:text-[11.5px] tabular-nums ${customersActiveTab === 'credit' ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
              {creditCustomers.length}
            </span>
          </button>
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search name, phone..."
          ariaLabel="Search customers"
          className="w-full md:w-[250px]"
        />
      </div>

      {/* Customers Table */}
      {isLoadingBackend && customers.length === 0 ? (
        <TableSkeleton
          columns={[
            { title: 'Customer Name', width: '22%' },
            { title: 'Contact Phone', width: '16%' },
            { title: 'Type', width: '10%', align: 'center' },
            { title: 'Total Spent', width: '14%', align: 'right' },
            { title: 'Last Purchase', width: '14%' },
            { title: 'Outstanding Due', width: '14%', align: 'right' },
            { title: 'Actions', width: '10%', align: 'right' },
          ]}
          rows={6}
        />
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-[16px] border border-[#EAE9F2] p-12 flex flex-col items-center justify-center text-center">
          <div className="w-11 h-11 rounded-full bg-[#F3F0FF] text-[#5329D6] flex items-center justify-center mb-3">
            <UserCheck size={20} className="stroke-[1.75]" />
          </div>
          <h3 className="text-[15.5px] font-semibold text-[#11131E] text-center">No Customers Found</h3>
          <p className="text-[13px] text-[#666B7F] mt-1 max-w-md text-center">
            {searchQuery
              ? 'No customers match your search criteria.'
              : 'No customers recorded in the last 2 weeks.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-[#FAF9FE] border-b border-[#EFEFF6] text-[12px] font-semibold text-[#666B7F]">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Contact Phone</th>
                  <th className="py-3 px-4">Segment</th>
                  <th className="py-3 px-4 text-right">Lifetime Value</th>
                  <th className="py-3 px-4">Last Purchase</th>
                  <th className="py-3 px-4 text-right">Dues Balance</th>
                  {customersActiveTab === 'credit' && (
                    <th className="py-3 px-4 text-center">Aging Bucket</th>
                  )}
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F1F8] text-[13.5px]">
                {filteredCustomers.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setViewingCustomer(c)}
                    className="hover:bg-[#FAF9FF] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#11131E]">{c.name}</p>
                      <p className="text-[12px] text-[#666B7F]">{c.email || 'No email'}</p>
                    </td>
                    <td className="py-3.5 px-4 text-[#4E5266] tabular-nums">{c.phone}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-[7px] text-[12px] font-semibold whitespace-nowrap ${
                          c.type === 'Wholesale'
                            ? 'text-[#5329D6] bg-[#EFEBFD]'
                            : 'text-[#4E5266] bg-[#F3F2F8]'
                        }`}
                      >
                        {c.type}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-[#11131E] tabular-nums">
                      {formatINR(c.totalSpent)}
                    </td>
                    <td className="py-3.5 px-4 text-[#666B7F] tabular-nums">{c.lastPurchase}</td>
                    <td className="py-3.5 px-4 text-right font-bold tabular-nums">
                      {c.outstanding > 0 ? (
                        <span className="text-[#C53030]">{formatINR(c.outstanding)}</span>
                      ) : (
                        <span className="text-[#15803D]">₹ 0</span>
                      )}
                    </td>
                    {customersActiveTab === 'credit' && (
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-[7px] text-[12px] font-semibold bg-[#FEF4E4] text-[#B45309]">
                          0–30 Days
                        </span>
                      </td>
                    )}
                    <td
                      className="py-3.5 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {c.outstanding > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setRecordingPaymentCust(c);
                              setPaymentAmount(c.outstanding);
                            }}
                            className="px-2.5 py-1 rounded-[8px] bg-[#E8F8EE] text-[#15803D] hover:bg-[#DCF5E6] font-semibold text-[12px] cursor-pointer whitespace-nowrap"
                          >
                            Record Payment
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewingCustomer(c)}
                          title="View Customer Profile"
                          aria-label={`View ${c.name}`}
                          className="p-1.5 rounded-lg text-[#5329D6] hover:bg-[#F3F0FF] transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Customer Drawer */}
      {isAddDrawerOpen && (
        <Portal>
          <div className="fixed inset-0 z-50 overflow-hidden">
            <div
              className="fixed inset-0 bg-black/30 backdrop-blur-xs"
              onClick={() => setIsAddDrawerOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
              <div className="w-screen max-w-md bg-white border-l border-[#EAE9F2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200">
                <div className="p-5 border-b border-[#EAE9F2] flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-[#11131E]">Add Customer</h3>
                    <p className="text-xs text-[#666B7F]">Create customer account and credit limits.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-[#666B7F] hover:bg-[#FAF9FF]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form id="cust-form" onSubmit={handleSaveCustomer} className="flex-1 overflow-y-auto p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Anand Kumar"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none focus:border-[#7FAE82]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#11131E] mb-1">Phone Number *</label>
                      <input
                        type="text"
                        required
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+91 98..."
                        className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none focus:border-[#7FAE82]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#11131E] mb-1">Customer Type</label>
                      <select
                        value={formData.type}
                        onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                        className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs bg-white outline-none"
                      >
                        <option value="Retail">Retail</option>
                        <option value="Wholesale">Wholesale</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">Email</label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="customer@email.com"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#11131E] mb-1">Credit Limit (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={formData.creditLimit}
                        onChange={(e) => setFormData({ ...formData, creditLimit: parseInt(e.target.value) || 0 })}
                        className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#11131E] mb-1">GSTIN (Optional)</label>
                      <input
                        type="text"
                        value={formData.gstin}
                        onChange={(e) => setFormData({ ...formData, gstin: e.target.value })}
                        placeholder="29ABC..."
                        className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">Billing Address</label>
                    <textarea
                      rows={2}
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="Street, City, Pincode"
                      className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs outline-none resize-none"
                    />
                  </div>
                </form>

                <div className="p-4 bg-[#FAF9FF] border-t border-[#EAE9F2] flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsAddDrawerOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-[#666B7F]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="cust-form"
                    className="px-5 py-2 rounded-xl bg-[#5329D6] hover:bg-[#451EB8] text-white text-xs font-semibold"
                  >
                    Save Customer
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* Record Payment Modal */}
      {recordingPaymentCust && (
        <Portal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
            <form
              onSubmit={handleRecordPayment}
              className="bg-white rounded-3xl max-w-sm w-full border border-[#EAE9F2] shadow-2xl p-6 animate-in zoom-in-95 duration-150 space-y-4"
            >
              <h3 className="text-base font-semibold text-[#11131E]">
                Record Payment: {recordingPaymentCust.name}
              </h3>
              <p className="text-xs text-[#666B7F]">
                Current outstanding due: <span className="font-bold text-[#D64545]">{formatINR(recordingPaymentCust.outstanding)}</span>
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#11131E] mb-1">Payment Amount (₹)</label>
                <input
                  type="number"
                  min={1}
                  max={recordingPaymentCust.outstanding}
                  required
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-base font-bold tabular-nums outline-none focus:border-[#7FAE82]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#11131E] mb-1">Payment Mode</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs bg-white outline-none"
                >
                  <option value="UPI">UPI Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">NEFT / RTGS</option>
                  <option value="Cheque">Bank Cheque</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRecordingPaymentCust(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#666B7F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#5329D6] text-white text-xs font-semibold rounded-xl hover:bg-[#451EB8]"
                >
                  Clear Dues
                </button>
              </div>
            </form>
          </div>
        </Portal>
      )}

      {/* Customer Detail & Purchase Ledger Drawer */}
      {viewingCustomer && (
        <Portal>
          <div className="fixed inset-0 z-50 overflow-hidden">
            <div
              className="fixed inset-0 bg-black/30 backdrop-blur-xs"
              onClick={() => setViewingCustomer(null)}
            />
            <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
              <div className="w-screen max-w-lg bg-white border-l border-[#EAE9F2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200 p-5">
                <div>
                  <div className="flex items-start justify-between border-b border-[#EAE9F2] pb-4 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#1C1B18] text-white flex items-center justify-center font-bold text-sm">
                        {viewingCustomer.name.slice(0, 2)}
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-[#11131E]">{viewingCustomer.name}</h3>
                        <div className="text-xs text-[#666B7F]">
                          {viewingCustomer.phone} · {viewingCustomer.type}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingCustomer(null)}
                      className="p-1 rounded-lg text-[#666B7F] hover:bg-[#FAF9FF]"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="p-3 rounded-2xl bg-[#FAF9FF] border border-[#EAE9F2]">
                      <div className="text-[11px] text-[#666B7F]">Total Lifetime Spend</div>
                      <div className="text-lg font-bold text-[#11131E] tabular-nums mt-0.5">
                        {formatINR(viewingCustomer.totalSpent)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#FAF9FF] border border-[#EAE9F2]">
                      <div className="text-[11px] text-[#666B7F]">Current Outstanding Due</div>
                      <div className="text-lg font-bold text-[#D64545] tabular-nums mt-0.5">
                        {formatINR(viewingCustomer.outstanding)}
                      </div>
                    </div>
                  </div>

                  {/* Purchase History */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#11131E]">Invoices & Bills</div>
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {bills
                        .filter((b) => b.customerId === viewingCustomer.id)
                        .map((b) => (
                          <div
                            key={b.id}
                            className="p-3 rounded-xl border border-[#EAE9F2] bg-[#FAF9FF]/40 flex justify-between text-xs"
                          >
                            <div>
                              <div className="font-semibold text-[#11131E]">{b.billNumber}</div>
                              <div className="text-[11px] text-[#666B7F]">{b.date}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-[#11131E] tabular-nums">
                                {formatINR(b.total)}
                              </div>
                              <Badge variant={b.status === 'Paid' ? 'success' : 'warning'}>
                                {b.status}
                              </Badge>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EAE9F2] flex justify-between">
                  <button
                    type="button"
                    onClick={() => alert(`Opening WhatsApp to ${viewingCustomer.phone}`)}
                    className="px-3.5 py-1.5 rounded-xl border border-[#EAE9F2] text-xs font-semibold text-[#2E8B57] hover:bg-[#E8F5EC] flex items-center gap-1.5"
                  >
                    <Share2 size={14} />
                    <span>WhatsApp Reminder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingCustomer(null)}
                    className="px-4 py-1.5 bg-[#5329D6] !text-white text-xs font-semibold rounded-xl hover:bg-[#451EB8]"
                    style={{ color: '#ffffff' }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </div>
  );
};
