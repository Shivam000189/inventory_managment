import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FileText,
  Plus,
  UserCheck,
  Stethoscope,
  Printer,
  CheckCircle2,
  Clock,
  X,
  ShoppingCart,
  Pill,
  AlertTriangle,
} from 'lucide-react';
import { StatCard } from '../components/common/StatCard';
import { SearchInput } from '../components/common/SearchInput';
import {
  Prescription3DIcon,
  Check3DIcon,
  Clock3DIcon,
  Customers3DIcon,
} from '../components/common/Icons3D';
import { useApp } from '../context/AppContext';
import { prescriptionApi, Prescription, PrescriptionItem } from '../../api/prescriptionApi';

export const PrescriptionManagementPage: React.FC = () => {
  const { products, customers, navigate } = useApp();
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Dispensed'>('all');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [viewingRx, setViewingRx] = useState<Prescription | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const isAnyModalOpen = isAddModalOpen || Boolean(viewingRx);

  // Form
  const [formData, setFormData] = useState({
    doctorName: '',
    doctorRegNumber: '',
    hospitalName: '',
    patientName: '',
    patientPhone: '',
    patientAge: 32,
    patientGender: 'Male',
    prescriptionDate: new Date().toISOString().slice(0, 10),
    diagnosis: '',
    notes: '',
    items: [
      { medicineName: '', dosage: '1 tablet twice daily', frequency: 'Twice daily', duration: '5 days', quantity: 10 },
    ] as PrescriptionItem[],
  });

  const loadPrescriptions = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await prescriptionApi.list();
      setPrescriptions(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load prescriptions from server.');
      setPrescriptions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPrescriptions();
  }, []);

  useEffect(() => {
    if (isAnyModalOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      requestAnimationFrame(() => modalRef.current?.focus());
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isAnyModalOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isAddModalOpen) setIsAddModalOpen(false);
        if (viewingRx) setViewingRx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAddModalOpen, viewingRx]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Metrics
  const totalRx = prescriptions.length;
  const dispensedRx = prescriptions.filter((r) => r.status === 'Dispensed').length;
  const activeRx = prescriptions.filter((r) => r.status === 'Active').length;
  const uniqueDoctors = new Set(prescriptions.map((r) => r.doctorName)).size;

  const filteredRx = useMemo(() => {
    return prescriptions.filter((r) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        r.prescriptionNumber.toLowerCase().includes(q) ||
        r.doctorName.toLowerCase().includes(q) ||
        r.patientName.toLowerCase().includes(q) ||
        (r.patientPhone && r.patientPhone.includes(q)) ||
        (r.doctorRegNumber && r.doctorRegNumber.toLowerCase().includes(q));

      if (!matchSearch) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [prescriptions, searchQuery, statusFilter]);

  const handleAddItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { medicineName: '', dosage: '1 tablet daily', frequency: 'Daily', duration: '5 days', quantity: 10 },
      ],
    }));
  };

  const handleRemoveItem = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleItemChange = (index: number, field: keyof PrescriptionItem, value: any) => {
    setFormData((prev) => {
      const updated = [...prev.items];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, items: updated };
    });
  };

  const handleSaveRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!formData.doctorName.trim() || !formData.patientName.trim()) {
      setFormError('Please enter both the prescribing doctor name and the patient full name.');
      return;
    }
    if (formData.items.some((item) => !item.medicineName.trim())) {
      setFormError('Please enter a medicine name for every prescription line.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await prescriptionApi.create(formData);
      showToast('Prescription recorded successfully.');
      setIsAddModalOpen(false);
      setFormData({
        doctorName: '',
        doctorRegNumber: '',
        hospitalName: '',
        patientName: '',
        patientPhone: '',
        patientAge: 32,
        patientGender: 'Male',
        prescriptionDate: new Date().toISOString().slice(0, 10),
        diagnosis: '',
        notes: '',
        items: [
          { medicineName: '', dosage: '1 tablet twice daily', frequency: 'Twice daily', duration: '5 days', quantity: 10 },
        ],
      });
      loadPrescriptions();
    } catch (err: any) {
      setFormError(err?.message || 'Unable to record prescription. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Toast Notice */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 right-5 z-50 bg-[#11131E] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-medium animate-in slide-in-from-top-2"
        >
          <CheckCircle2 size={16} className="text-[#34D399]" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5329D6] bg-[#EFEBFD] px-2.5 py-0.5 rounded-full">
              Regulated Dispensing
            </span>
            <span className="text-xs text-[#5A5F75]">Doctor Rx & Patient Records</span>
          </div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight mt-1">
            Prescription Management
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Log medical prescriptions, record prescribing doctor credentials, and link prescriptions to counter sales.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/pos')}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-white hover:bg-[#FAF9FE] text-[#11131E] border border-[#EAE9F2] text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
          >
            <ShoppingCart size={15} className="text-[#5329D6]" aria-hidden="true" />
            <span>Open POS</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setIsAddModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <Plus size={16} aria-hidden="true" />
            <span>New Prescription</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard
          icon={<Prescription3DIcon size={24} />}
          tone="lavender"
          label="Total Registered Rx"
          value={totalRx}
          subtext="Cumulative files"
        />
        <StatCard
          icon={<Check3DIcon size={24} />}
          tone="mint"
          label="Dispensed Prescriptions"
          value={dispensedRx}
          subtext="Fulfilled via POS"
        />
        <StatCard
          icon={<Clock3DIcon size={24} />}
          tone="cream"
          label="Active / Pending Rx"
          value={activeRx}
          subtext="Ready to dispense"
        />
        <StatCard
          icon={<Customers3DIcon size={24} />}
          tone="blue"
          label="Prescribing Doctors"
          value={uniqueDoctors}
          subtext="Registered clinicians"
        />
      </div>

      {/* Error state banner */}
      {loadError && (
        <div
          role="alert"
          className="bg-[#FDECEC] border border-[#F8B4B4] rounded-[16px] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#C53030]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            <span className="font-medium">{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadPrescriptions}
            className="px-3 py-1.5 rounded-[10px] bg-white text-[#C53030] border border-[#F8B4B4] hover:bg-[#FDECEC] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[34px]"
          >
            Retry Loading
          </button>
        </div>
      )}

      {/* Segmented Pill Tabs & Search */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter prescriptions by status" className="inline-flex items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] overflow-x-auto no-scrollbar w-full xl:w-auto">
          {(['all', 'Active', 'Dispensed'] as const).map((tab) => {
            const isActive = statusFilter === tab;
            return (
              <button
                key={tab}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 sm:px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs sm:text-[13px] rounded-[8px] transition-all whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${
                  isActive
                    ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                    : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
                }`}
              >
                {tab === 'all' ? 'All Prescriptions' : tab}
              </button>
            );
          })}
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search doctor, patient, phone, Rx #..."
          ariaLabel="Search prescriptions"
          className="w-full xl:w-[280px]"
        />
      </div>

      {/* Mobile Cards (below md) & Desktop Table (md+) */}
      <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-3" aria-busy="true" aria-label="Loading prescription files">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-14 rounded-[12px] bg-[#F6F5FB] animate-pulse" />
            ))}
          </div>
        ) : filteredRx.length === 0 ? (
          <div className="py-12 px-4 text-center flex flex-col items-center justify-center">
            <h3 className="text-[15px] font-semibold text-[#11131E]">
              {searchQuery || statusFilter !== 'all' ? 'No prescriptions match your filters' : 'No prescription records yet'}
            </h3>
            <p className="text-[13px] text-[#666B7F] mt-1 max-w-md">
              {searchQuery || statusFilter !== 'all'
                ? 'Try clearing your search query or switching to All Prescriptions.'
                : 'Log your first doctor prescription to link patient Rx records with POS dispensing.'}
            </p>
            {searchQuery || statusFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="mt-4 px-4 py-2 rounded-[10px] border border-[#EAE9F2] text-[13px] font-semibold text-[#5329D6] hover:bg-[#FAF9FE] transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px]"
              >
                Reset Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setIsAddModalOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer min-h-[44px] sm:min-h-[36px]"
              >
                <Plus size={16} aria-hidden="true" />
                <span>New Prescription</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List (no horizontal scroll) */}
            <div className="md:hidden divide-y divide-[#F2F1F8]">
              {filteredRx.map((rx) => (
                <div key={rx.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-[#5329D6]">{rx.prescriptionNumber}</div>
                      <div className="font-semibold text-[14px] text-[#11131E] mt-0.5">{rx.patientName}</div>
                      <div className="text-xs text-[#666B7F] mt-0.5 flex items-center gap-1">
                        <Stethoscope size={12} className="text-[#5329D6]" aria-hidden="true" />
                        <span>{rx.doctorName}</span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${
                        rx.status === 'Dispensed'
                          ? 'bg-[#E8F8EE] text-[#15803D]'
                          : 'bg-[#FEF4E4] text-[#B45309]'
                      }`}
                    >
                      {rx.status === 'Dispensed' ? <CheckCircle2 size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
                      <span>{rx.status}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="text-xs text-[#5A5F75]">
                      {new Date(rx.prescriptionDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}{' '}
                      · {(rx.items || []).length} {(rx.items || []).length === 1 ? 'medicine' : 'medicines'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingRx(rx)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-[10px] border border-[#EAE9F2] hover:bg-[#FAF9FE] text-[#11131E] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <FileText size={13} className="text-[#5329D6]" aria-hidden="true" />
                      <span>View Rx</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px] min-w-[820px]">
                <thead>
                  <tr className="bg-[#FAF9FE] text-[#666B7F] border-b border-[#EFEFF6] text-xs font-semibold">
                    <th className="py-3 px-3 font-semibold">Rx Number & Date</th>
                    <th className="py-3 px-3 font-semibold">Prescribing Doctor</th>
                    <th className="py-3 px-3 font-semibold">Patient Profile</th>
                    <th className="py-3 px-3 font-semibold">Prescribed Medicines</th>
                    <th className="py-3 px-3 font-semibold">Status</th>
                    <th className="py-3 px-3 font-semibold">Linked Sale Order</th>
                    <th className="py-3 px-3 font-semibold text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F1F8]">
                  {filteredRx.map((rx) => (
                    <tr key={rx.id} className="hover:bg-[#FAF9FF] transition-colors">
                      <td className="py-3.5 px-3">
                        <div className="font-mono font-bold text-[#11131E]">{rx.prescriptionNumber}</div>
                        <div className="text-xs text-[#666B7F]">
                          {new Date(rx.prescriptionDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-[#11131E] flex items-center gap-1.5">
                          <Stethoscope size={13} className="text-[#5329D6]" aria-hidden="true" />
                          <span>{rx.doctorName}</span>
                        </div>
                        {rx.doctorRegNumber && (
                          <div className="text-xs text-[#5A5F75] font-mono">Reg: {rx.doctorRegNumber}</div>
                        )}
                        {rx.hospitalName && (
                          <div className="text-xs text-[#666B7F]">{rx.hospitalName}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-[#11131E]">{rx.patientName}</div>
                        <div className="text-xs text-[#666B7F] flex items-center gap-1">
                          {rx.patientAge && <span>{rx.patientAge}y • </span>}
                          {rx.patientGender && <span>{rx.patientGender} • </span>}
                          <span>{rx.patientPhone || 'Walk-in'}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {(rx.items || []).slice(0, 3).map((item, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 text-xs bg-[#F6F5FB] border border-[#EAE8F4] px-2 py-0.5 rounded-md text-[#11131E]"
                            >
                              <Pill size={11} className="text-[#5329D6]" aria-hidden="true" />
                              <span>{item.medicineName}</span>
                            </span>
                          ))}
                          {(rx.items || []).length > 3 && (
                            <span className="text-xs text-[#5A5F75] self-center">
                              +{rx.items.length - 3} more
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                            rx.status === 'Dispensed'
                              ? 'bg-[#E8F8EE] text-[#15803D]'
                              : 'bg-[#FEF4E4] text-[#B45309]'
                          }`}
                        >
                          {rx.status === 'Dispensed' ? <CheckCircle2 size={12} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
                          <span>{rx.status}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        {rx.salesOrderNumber ? (
                          <span className="font-mono text-xs text-[#5329D6] hover:underline cursor-pointer">
                            {rx.salesOrderNumber}
                          </span>
                        ) : (
                          <span className="text-[#5A5F75] text-xs">— Not billed —</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setViewingRx(rx)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#EAE9F2] hover:bg-[#FAF9FE] text-[#11131E] text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <FileText size={12} className="text-[#5329D6]" aria-hidden="true" />
                          <span>View Rx</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* New Prescription Modal */}
      {isAddModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-rx-modal-title"
          onClick={() => setIsAddModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] border border-[#EAE9F2] shadow-xl w-full max-w-2xl p-4 sm:p-6 space-y-4 animate-in zoom-in-95 my-auto max-h-[calc(100vh-1.5rem)] overflow-y-auto outline-none"
          >
            <div className="flex items-center justify-between border-b border-[#EAE9F2] pb-3">
              <div>
                <h3 id="add-rx-modal-title" className="text-base font-bold text-[#11131E]">
                  New Doctor Prescription
                </h3>
                <p className="text-xs text-[#666B7F]">Record prescribing clinician details, patient info, and prescribed medicines.</p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-lg text-[#666B7F] hover:bg-[#FAF9FE] hover:text-[#11131E] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {formError && (
              <div role="alert" className="bg-[#FDECEC] border border-[#F8B4B4] rounded-[10px] px-3 py-2 text-xs text-[#C53030] font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveRx} noValidate className="space-y-4">
              {/* Doctor Info */}
              <div className="bg-[#FAF9FE] p-3.5 rounded-[14px] border border-[#EAE9F2] space-y-3">
                <div className="text-xs font-bold text-[#11131E] uppercase tracking-wider flex items-center gap-1.5">
                  <Stethoscope size={13} className="text-[#5329D6]" aria-hidden="true" />
                  <span>Prescribing Doctor Credentials</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="rx-doctor-name" className="block text-xs font-semibold text-[#11131E] mb-1">
                      Doctor Name
                    </label>
                    <input
                      id="rx-doctor-name"
                      type="text"
                      placeholder="e.g. Dr. A. K. Sharma, MD"
                      value={formData.doctorName}
                      onChange={(e) => setFormData({ ...formData, doctorName: e.target.value })}
                      className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] bg-white text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-doctor-reg" className="block text-xs font-semibold text-[#11131E] mb-1">
                      Medical Reg # <span className="font-normal text-[#5A5F75]">(Optional)</span>
                    </label>
                    <input
                      id="rx-doctor-reg"
                      type="text"
                      placeholder="e.g. MCI-28491"
                      value={formData.doctorRegNumber}
                      onChange={(e) => setFormData({ ...formData, doctorRegNumber: e.target.value })}
                      className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] bg-white font-mono text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-hospital-name" className="block text-xs font-semibold text-[#11131E] mb-1">
                      Hospital / Clinic <span className="font-normal text-[#5A5F75]">(Optional)</span>
                    </label>
                    <input
                      id="rx-hospital-name"
                      type="text"
                      placeholder="e.g. City Care Hospital"
                      value={formData.hospitalName}
                      onChange={(e) => setFormData({ ...formData, hospitalName: e.target.value })}
                      className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] bg-white text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                    />
                  </div>
                </div>
              </div>

              {/* Patient Info */}
              <div className="bg-[#FAF9FE] p-3.5 rounded-[14px] border border-[#EAE9F2] space-y-3">
                <div className="text-xs font-bold text-[#11131E] uppercase tracking-wider flex items-center gap-1.5">
                  <UserCheck size={13} className="text-[#5329D6]" aria-hidden="true" />
                  <span>Patient Profile</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label htmlFor="rx-patient-name" className="block text-xs font-semibold text-[#11131E] mb-1">
                      Patient Full Name
                    </label>
                    <input
                      id="rx-patient-name"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Rahul Verma"
                      value={formData.patientName}
                      onChange={(e) => setFormData({ ...formData, patientName: e.target.value })}
                      className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] bg-white text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-patient-phone" className="block text-xs font-semibold text-[#11131E] mb-1">
                      Patient Phone
                    </label>
                    <input
                      id="rx-patient-phone"
                      type="tel"
                      autoComplete="tel"
                      placeholder="9876543210"
                      value={formData.patientPhone}
                      onChange={(e) => setFormData({ ...formData, patientPhone: e.target.value })}
                      className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] bg-white text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                    />
                  </div>
                  <div>
                    <label htmlFor="rx-date" className="block text-xs font-semibold text-[#11131E] mb-1">
                      Rx Date
                    </label>
                    <input
                      id="rx-date"
                      type="date"
                      value={formData.prescriptionDate}
                      onChange={(e) => setFormData({ ...formData, prescriptionDate: e.target.value })}
                      className="w-full px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] border border-[#EAE9F2] bg-white text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                    />
                  </div>
                </div>
              </div>

              {/* Prescribed Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#11131E] uppercase tracking-wider">
                    Prescribed Medicines & Instructions
                  </span>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="text-xs font-semibold text-[#5329D6] hover:underline flex items-center gap-1 cursor-pointer min-h-[36px] whitespace-nowrap shrink-0"
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>Add Medicine Line</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {formData.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 p-2.5 rounded-[10px] border border-[#EAE9F2] bg-white items-center text-xs"
                    >
                      <div className="col-span-12 sm:col-span-5">
                        <input
                          aria-label={`Medicine name ${idx + 1}`}
                          type="text"
                          placeholder="Medicine name (e.g. Augmentin 625)"
                          value={item.medicineName}
                          onChange={(e) => handleItemChange(idx, 'medicineName', e.target.value)}
                          className="w-full px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] rounded-[8px] border border-[#EAE9F2] text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                          required
                        />
                      </div>
                      <div className="col-span-7 sm:col-span-4">
                        <input
                          aria-label={`Dosage ${idx + 1}`}
                          type="text"
                          placeholder="Dosage (e.g. 1 tab bid)"
                          value={item.dosage}
                          onChange={(e) => handleItemChange(idx, 'dosage', e.target.value)}
                          className="w-full px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] rounded-[8px] border border-[#EAE9F2] text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-2">
                        <input
                          aria-label={`Quantity ${idx + 1}`}
                          type="number"
                          min="1"
                          placeholder="Qty"
                          value={item.quantity || 10}
                          onChange={(e) => handleItemChange(idx, 'quantity', Number(e.target.value))}
                          className="w-full px-2 py-1.5 min-h-[40px] sm:min-h-[34px] rounded-[8px] border border-[#EAE9F2] text-[#11131E] tabular-nums outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 text-center">
                        {formData.items.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove medicine line ${idx + 1}`}
                            onClick={() => handleRemoveItem(idx)}
                            className="text-[#C53030] hover:bg-[#FDECEC] p-1.5 rounded-md cursor-pointer"
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="rx-diagnosis-notes" className="block text-xs font-semibold text-[#11131E] mb-1">
                  Diagnosis / Clinical Notes <span className="font-normal text-[#5A5F75]">(Optional)</span>
                </label>
                <textarea
                  id="rx-diagnosis-notes"
                  rows={2}
                  placeholder="e.g. Acute upper respiratory tract infection. Advised 5-day course."
                  value={formData.diagnosis}
                  onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                  className="w-full px-3 py-2 rounded-[10px] border border-[#EAE9F2] text-xs text-[#11131E] outline-none focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EAE9F2]">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] border border-[#EAE9F2] text-xs font-semibold text-[#5A5F75] hover:bg-[#FAF9FE] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Prescription'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Prescription Slip Modal */}
      {viewingRx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-rx-modal-title"
          onClick={() => setViewingRx(null)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-[20px] border border-[#EAE9F2] shadow-xl w-full max-w-lg p-6 space-y-4 animate-in zoom-in-95 outline-none"
          >
            <div className="flex items-center justify-between border-b border-[#EAE9F2] pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-[#5329D6] bg-[#EFEBFD] px-2.5 py-0.5 rounded-full">
                  {viewingRx.prescriptionNumber}
                </span>
                <h3 id="view-rx-modal-title" className="text-base font-bold text-[#11131E] mt-1">
                  Medical Prescription Record
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="p-2 min-h-[44px] sm:min-h-0 rounded-[10px] border border-[#EAE9F2] text-[#5A5F75] hover:bg-[#FAF9FE] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Printer size={14} aria-hidden="true" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={() => setViewingRx(null)}
                  className="p-2 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-lg text-[#666B7F] hover:bg-[#FAF9FE] hover:text-[#11131E] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              {/* Doctor Details */}
              <div className="border border-[#EAE9F2] p-3 rounded-[14px] bg-[#FAF9FE] space-y-1">
                <div className="text-xs text-[#5A5F75] uppercase font-bold tracking-wider">Clinician</div>
                <div className="font-bold text-sm text-[#11131E]">{viewingRx.doctorName}</div>
                {viewingRx.doctorRegNumber && (
                  <div className="text-[#666B7F] font-mono">Reg No: {viewingRx.doctorRegNumber}</div>
                )}
                {viewingRx.hospitalName && <div className="text-[#666B7F]">{viewingRx.hospitalName}</div>}
              </div>

              {/* Patient Details */}
              <div className="border border-[#EAE9F2] p-3 rounded-[14px] bg-[#FAF9FE] space-y-1">
                <div className="text-xs text-[#5A5F75] uppercase font-bold tracking-wider">Patient</div>
                <div className="font-bold text-[#11131E]">{viewingRx.patientName}</div>
                <div className="text-[#666B7F]">
                  {viewingRx.patientAge && `${viewingRx.patientAge} Yrs • `}
                  {viewingRx.patientGender && `${viewingRx.patientGender} • `}
                  {viewingRx.patientPhone || 'Walk-in customer'}
                </div>
                {viewingRx.diagnosis && (
                  <div className="text-[#5329D6] font-medium pt-1">Diagnosis: {viewingRx.diagnosis}</div>
                )}
              </div>

              {/* Rx Items Table */}
              <div>
                <div className="font-bold text-[#11131E] mb-1.5">Prescribed Medicines (Rx):</div>
                <div className="rounded-[12px] border border-[#EAE9F2] overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF9FE] text-[#666B7F] border-b border-[#EFEFF6]">
                      <tr>
                        <th className="py-2 px-3">Medicine</th>
                        <th className="py-2 px-3">Dosage / Schedule</th>
                        <th className="py-2 px-3 text-right">Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F1F8]">
                      {(viewingRx.items || []).map((it, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-semibold text-[#11131E]">{it.medicineName}</td>
                          <td className="py-2 px-3 text-[#666B7F]">{it.dosage || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#11131E]">{it.quantity || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EAE9F2]">
              <button
                type="button"
                onClick={() => setViewingRx(null)}
                className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] border border-[#EAE9F2] text-xs font-semibold text-[#5A5F75] hover:bg-[#FAF9FE] transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewingRx(null);
                  navigate('/pos');
                }}
                className="px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ShoppingCart size={14} aria-hidden="true" />
                <span>Dispense at POS Counter</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PrescriptionManagementPage;

