import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  Receipt,
  CreditCard,
  Layers,
  User,
  Save,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  Check,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isPharmacyBusiness } from '../../shared/industryConfig';

export const SettingsPage: React.FC = () => {
  const { businessProfile, updateBusinessProfile, currentUser } = useApp();

  const isAdmin = currentUser.role === 'admin' || (currentUser.role as any) === 'owner';

  const [activeSubTab, setActiveSubTab] = useState<
    'profile' | 'billing' | 'payments' | 'inventory' | 'account'
  >('profile');
  const [tabMenuOpen, setTabMenuOpen] = useState(false);
  const tabMenuRef = useRef<HTMLDivElement>(null);

  const [savedNotice, setSavedNotice] = useState(false);

  const tabs = isAdmin
    ? ([
        { id: 'profile', label: 'Business Profile', icon: Building2 },
        { id: 'billing', label: 'Billing & POS', icon: Receipt },
        { id: 'payments', label: 'UPI & Payments', icon: CreditCard },
        { id: 'inventory', label: 'Inventory Rules', icon: Layers },
        { id: 'account', label: 'My Account', icon: User },
      ] as const)
    : ([{ id: 'profile', label: 'Business Profile', icon: Building2 }] as const);

  const currentTab = tabs.find((t) => t.id === activeSubTab) || tabs[0];
  const CurrentTabIcon = currentTab.icon;

  useEffect(() => {
    if (!tabMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (tabMenuRef.current && !tabMenuRef.current.contains(e.target as Node)) {
        setTabMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTabMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [tabMenuOpen]);

  // Local copy of profile state
  const [profileData, setProfileData] = useState(businessProfile);

  // Sync profile data when businessProfile updates from backend
  useEffect(() => {
    if (businessProfile) {
      setProfileData(businessProfile);
    }
  }, [businessProfile]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessProfile(profileData);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150 pb-10">
      {/* Header (matching Port 3000 Settings) */}
      <div>
        <h1 className="text-[24px] sm:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
          {isAdmin ? 'Settings' : 'Business Profile'}
        </h1>
        <p className="text-[13.5px] text-[#666B7F] mt-1">
          {isAdmin
            ? `Configure ${profileData.name || 'business'} profile, POS billing, UPI payments, and inventory rules`
            : 'View and update company and store identity.'}
        </p>
      </div>

      {/* Settings Section Dropdown + Form Content */}
      <div className="space-y-4">
        {tabs.length > 1 && (
          <div ref={tabMenuRef} className="relative inline-block w-full sm:w-[280px]">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={tabMenuOpen}
              aria-label="Select settings section"
              onClick={() => setTabMenuOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-[12px] bg-white border border-[#EAE9F2] text-[13.5px] font-semibold text-[#11131E] shadow-[0_1px_2px_rgba(17,19,30,0.04)] hover:border-[#D4D2E4] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-[8px] bg-[#EAE4FC] text-[#4B22CC] flex items-center justify-center shrink-0">
                  <CurrentTabIcon size={15} />
                </span>
                <span className="truncate">{currentTab.label}</span>
              </span>
              <ChevronDown
                size={16}
                className={`text-[#666B7F] shrink-0 transition-transform duration-150 ${tabMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {tabMenuOpen && (
              <div
                role="listbox"
                aria-label="Settings sections"
                className="absolute left-0 right-0 mt-1.5 z-30 bg-white rounded-[14px] border border-[#EAE9F2] p-1.5 shadow-[0_12px_32px_rgba(17,19,30,0.12)] space-y-0.5"
              >
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        setActiveSubTab(tab.id);
                        setTabMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[10px] text-[13.5px] transition-colors cursor-pointer text-left ${
                        isActive
                          ? 'bg-[#EAE4FC] text-[#4B22CC] font-semibold'
                          : 'text-[#3A3E52] font-medium hover:bg-[#F6F5FB]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon size={16} className="shrink-0" />
                        <span className="truncate">{tab.label}</span>
                      </span>
                      {isActive && <Check size={15} className="shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Form Container */}
        <div className="bg-white rounded-[16px] border border-[#EAE9F2] p-5 sm:p-6">
          <form onSubmit={handleSave} className="space-y-6">
            {savedNotice && (
              <div className="p-3 bg-[#E8F8EE] border border-[#C6EED3] text-[#15803D] text-xs font-semibold rounded-[10px] flex items-center gap-2">
                <CheckCircle2 size={16} />
                <span>Settings successfully saved and applied across the system!</span>
              </div>
            )}

            {/* Sub-tab 1: Business Profile */}
            {activeSubTab === 'profile' && (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-4 rounded-[14px] bg-[#FAF9FE] border border-[#EAE8F4]">
                  <div className="w-10 h-10 rounded-[12px] bg-[#ECE7FD] text-[#5329D6] flex items-center justify-center shrink-0">
                    <Building2 size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-[#11131E] truncate">
                      {profileData.name || 'Business Profile'}
                    </div>
                    <div className="text-[12.5px] text-[#666B7F] truncate">
                      {profileData.businessType || 'Retail & Inventory'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Business Name
                    </label>
                    <input
                      type="text"
                      aria-label="Business Name"
                      value={profileData.name ?? ''}
                      onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Business Category / Type
                    </label>
                    <input
                      type="text"
                      aria-label="Business Category or Type"
                      value={profileData.businessType ?? ''}
                      onChange={(e) =>
                        setProfileData({ ...profileData, businessType: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      GSTIN / Tax ID
                    </label>
                    <input
                      type="text"
                      aria-label="GSTIN or Tax ID"
                      value={profileData.taxNumber ?? ''}
                      onChange={(e) =>
                        setProfileData({ ...profileData, taxNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors font-mono focus:border-[#5329D6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Store Support Phone
                    </label>
                    <input
                      type="text"
                      aria-label="Store Support Phone"
                      value={profileData.phone ?? ''}
                      onChange={(e) =>
                        setProfileData({ ...profileData, phone: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#11131E] mb-1">
                    Store Physical Address (Printed on Invoices)
                  </label>
                  <textarea
                    rows={2}
                    aria-label="Store Physical Address"
                    value={profileData.address ?? ''}
                    onChange={(e) =>
                      setProfileData({ ...profileData, address: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors resize-none focus:border-[#5329D6]"
                  />
                </div>

                {/* Pharmacy Drug License Details */}
                {isPharmacyBusiness(profileData) && (
                  <div className="pt-3 border-t border-[#EAE9F2] space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#11131E] uppercase tracking-wider">
                        Pharmacy Regulatory & Drug License
                      </span>
                      <span className="text-[10px] text-[#2E8B57] bg-[#E6F1E6] font-semibold px-2 py-0.5 rounded-full">
                        Compliance
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#11131E] mb-1">
                          Drug License 20B (Retail)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 20B/UP/AGR/2024/9182"
                          value={profileData.drugLicense20B || ''}
                          onChange={(e) =>
                            setProfileData({ ...profileData, drugLicense20B: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs font-mono outline-none focus:border-[#5329D6]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#11131E] mb-1">
                          Drug License 21B (Wholesale / Schedule C)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. 21B/UP/AGR/2024/9183"
                          value={profileData.drugLicense21B || ''}
                          onChange={(e) =>
                            setProfileData({ ...profileData, drugLicense21B: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#EAE9F2] text-xs font-mono outline-none focus:border-[#5329D6]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#11131E] mb-1">
                          Pharmacist In-Charge
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Shivam (Reg # UP-PH-49102)"
                          value={profileData.pharmacistInCharge || ''}
                          onChange={(e) =>
                            setProfileData({ ...profileData, pharmacistInCharge: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Sub-tab 2: Billing & POS Defaults */}
            {activeSubTab === 'billing' && (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-[#11131E]">Billing & Invoicing Rules</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Invoice Prefix
                    </label>
                    <input
                      type="text"
                      value={profileData.invoicePrefix ?? ''}
                      onChange={(e) =>
                        setProfileData({ ...profileData, invoicePrefix: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Starting Number
                    </label>
                    <input
                      type="number"
                      value={profileData.startingInvoiceNumber ?? 1000}
                      onChange={(e) =>
                        setProfileData({
                          ...profileData,
                          startingInvoiceNumber: parseInt(e.target.value) || 1000,
                        })
                      }
                      className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#11131E] mb-1">
                      Receipt Paper Size
                    </label>
                    <select
                      value={profileData.receiptPaperSize ?? '80mm'}
                      onChange={(e) =>
                        setProfileData({
                          ...profileData,
                          receiptPaperSize: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] hover:border-[#C7C2DC] text-[13.5px] text-[#11131E] bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                    >
                      <option value="80mm">80mm Thermal (Standard)</option>
                      <option value="58mm">58mm Thermal (Compact)</option>
                      <option value="A4">A4 Full Invoice</option>
                    </select>
                  </div>
                </div>

                <div className="p-3.5 bg-[#FAF9FE] rounded-2xl border border-[#EAE9F2] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#11131E]">
                        Allow Negative Stock on POS
                      </div>
                      <div className="text-[11px] text-[#666B7F]">
                        Permit bill creation even if product on-hand quantity is 0
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(profileData.allowNegativeStock)}
                      onChange={(e) =>
                        setProfileData({
                          ...profileData,
                          allowNegativeStock: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded text-[#5329D6] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[#EAE9F2] pt-2">
                    <div>
                      <div className="text-xs font-bold text-[#11131E]">
                        Prices Inclusive of Taxes
                      </div>
                      <div className="text-[11px] text-[#666B7F]">
                        Display retail selling prices inclusive of GST
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(profileData.isTaxInclusive)}
                      onChange={(e) =>
                        setProfileData({
                          ...profileData,
                          isTaxInclusive: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded text-[#5329D6] cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#11131E] mb-1">
                    Receipt Footer Note
                  </label>
                  <input
                    type="text"
                    value={profileData.receiptFooterText ?? ''}
                    onChange={(e) =>
                      setProfileData({
                        ...profileData,
                        receiptFooterText: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                  />
                </div>
              </div>
            )}

            {/* Sub-tab 3: Payments & UPI */}
            {activeSubTab === 'payments' && (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-[#11131E]">Payment Gateways & UPI</h3>
                <div>
                  <label className="block text-xs font-semibold text-[#11131E] mb-1">
                    Merchant UPI ID for QR Code Display at Billing
                  </label>
                  <input
                    type="text"
                    value={profileData.upiId ?? ''}
                    onChange={(e) =>
                      setProfileData({ ...profileData, upiId: e.target.value })
                    }
                    placeholder="store@bankupi"
                    className="w-full px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors font-mono focus:border-[#5329D6]"
                  />
                  <p className="text-[11px] text-[#666B7F] mt-1">
                    Customers can scan this QR code directly at the checkout terminal for instant payment.
                  </p>
                </div>
              </div>
            )}

            {/* Sub-tab 4: Inventory Rules */}
            {activeSubTab === 'inventory' && (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-[#11131E]">Inventory Thresholds</h3>
                <div>
                  <label className="block text-xs font-semibold text-[#11131E] mb-1">
                    Default Low-Stock Warning Threshold (Units)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={profileData.lowStockThreshold ?? 5}
                    onChange={(e) =>
                      setProfileData({
                        ...profileData,
                        lowStockThreshold: parseInt(e.target.value) || 5,
                      })
                    }
                    className="w-full max-w-xs px-3 py-2 rounded-[10px] border border-[#E2E1EC] text-[13.5px] text-[#11131E] bg-white focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors tabular-nums"
                  />
                  <p className="text-[11px] text-[#666B7F] mt-1">
                    Items with quantities below this count trigger notification alerts on the Overview dashboard.
                  </p>
                </div>
              </div>
            )}

            {/* Sub-tab 5: My Account */}
            {activeSubTab === 'account' && (
              <div className="space-y-4">
                <h3 className="text-[16px] font-bold text-[#11131E]">My Account</h3>
                <div className="flex items-center gap-4 p-4 rounded-[14px] bg-[#F7F5FF] border border-[#EAE4FA]">
                  <div className="w-11 h-11 rounded-full bg-[#6B628A] text-white flex items-center justify-center font-bold text-base shrink-0">
                    {currentUser.avatarInitials}
                  </div>
                  <div>
                    <div className="font-bold text-sm text-[#11131E]">{currentUser.name}</div>
                    <div className="text-xs text-[#666B7F]">{currentUser.email}</div>
                    <div className="text-[11px] text-[#5329D6] font-semibold capitalize mt-0.5">
                      Role: {currentUser.role === 'admin' ? 'Owner / Super Admin' : 'Salesperson'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Save Button */}
            <div className="pt-4 border-t border-[#EFEFF6] flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer"
              >
                <Save size={15} />
                <span>Save Settings</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
