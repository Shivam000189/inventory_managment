import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, X, Package, Users, Building2, UserCheck, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatINR } from '../lib/formatters';
import { isPharmacyBusiness } from '../../shared/industryConfig';

export const CommandPalette: React.FC = () => {
  const {
    isCommandPaletteOpen,
    setCommandPaletteOpen,
    businessProfile,
    products,
    suppliers,
    purchaseOrders,
    customers,
    navigate,
  } = useApp();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isCommandPaletteOpen) {
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setActiveIndex(0);
    }
  }, [isCommandPaletteOpen]);

  const isPharmacy = isPharmacyBusiness(businessProfile);
  const q = query.trim().toLowerCase();

  const filteredProducts = useMemo(
    () =>
      q
        ? products
            .filter(
              (p) =>
                p.name.toLowerCase().includes(q) ||
                p.sku.toLowerCase().includes(q) ||
                p.category.toLowerCase().includes(q) ||
                p.barcode.includes(q),
            )
            .slice(0, 4)
        : products.slice(0, 3),
    [products, q],
  );

  const filteredSuppliers = useMemo(
    () =>
      q
        ? suppliers
            .filter(
              (s) =>
                s.name.toLowerCase().includes(q) ||
                s.contactPerson.toLowerCase().includes(q) ||
                s.phone.includes(q),
            )
            .slice(0, 3)
        : suppliers.slice(0, 2),
    [suppliers, q],
  );

  const filteredPOs = useMemo(
    () =>
      q
        ? purchaseOrders
            .filter(
              (po) =>
                po.poNumber.toLowerCase().includes(q) ||
                po.supplierName.toLowerCase().includes(q),
            )
            .slice(0, 3)
        : purchaseOrders.slice(0, 2),
    [purchaseOrders, q],
  );

  const filteredCustomers = useMemo(
    () =>
      q
        ? customers
            .filter(
              (c) =>
                c.name.toLowerCase().includes(q) ||
                c.phone.includes(q) ||
                c.email.toLowerCase().includes(q),
            )
            .slice(0, 3)
        : customers.slice(0, 2),
    [customers, q],
  );

  const navShortcuts = useMemo(() => {
    const base = [
      { label: 'Dashboard Overview', path: '/overview', keywords: 'home dashboard overview metrics' },
      { label: isPharmacy ? 'Medicines Catalog' : 'Products Catalog', path: '/products', keywords: 'medicine product catalog sku' },
      { label: 'POS Billing Counter', path: '/pos', keywords: 'pos billing counter sale bill' },
      { label: 'Inventory & Stock Ledger', path: '/inventory', keywords: 'inventory stock ledger' },
      { label: 'Purchase Orders', path: '/purchase-orders', keywords: 'purchase order po supplier' },
      { label: 'Suppliers', path: '/suppliers', keywords: 'supplier vendor' },
      { label: 'Customers', path: '/customers', keywords: 'customer client' },
      { label: 'Business Settings', path: '/settings', keywords: 'settings profile business' },
    ];
    if (isPharmacy) {
      base.splice(
        4,
        0,
        { label: 'Batch Management (Lot-wise)', path: '/batches', keywords: 'batch lot mfg' },
        { label: 'Expiry Tracking Radar', path: '/expiry', keywords: 'expiry expire shelf life radar' },
        { label: 'Prescription Management (Doctor Rx)', path: '/prescriptions', keywords: 'prescription doctor rx patient' },
      );
    }
    return base;
  }, [isPharmacy]);

  const matchedShortcuts = useMemo(
    () =>
      q
        ? navShortcuts.filter((n) => n.label.toLowerCase().includes(q) || n.keywords.includes(q)).slice(0, 5)
        : navShortcuts.slice(0, 5),
    [navShortcuts, q],
  );

  const flatRoutes = useMemo(() => {
    const routes: string[] = [];
    matchedShortcuts.forEach((n) => routes.push(n.path));
    filteredProducts.forEach(() => routes.push('/products'));
    filteredSuppliers.forEach(() => routes.push('/suppliers'));
    filteredPOs.forEach(() => routes.push('/purchase-orders'));
    filteredCustomers.forEach(() => routes.push('/customers'));
    return routes;
  }, [matchedShortcuts, filteredProducts, filteredSuppliers, filteredPOs, filteredCustomers]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isCommandPaletteOpen) return null;

  const handleSelect = (route: string) => {
    navigate(route);
    setCommandPaletteOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (flatRoutes.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatRoutes.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatRoutes.length) % flatRoutes.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const targetRoute = flatRoutes[activeIndex];
      if (targetRoute) handleSelect(targetRoute);
    }
  };

  let runningIndex = 0;
  const hasAnyResults = flatRoutes.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 px-4 bg-[#0B0F1A]/40 backdrop-blur-xs animate-in fade-in duration-150"
      onKeyDown={handleKeyDown}
    >
      <div
        className="fixed inset-0"
        onClick={() => setCommandPaletteOpen(false)}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global Search"
        className="relative w-full max-w-2xl bg-white border border-[#E5EAF2] rounded-2xl shadow-[0_24px_60px_rgba(11,15,26,0.18)] overflow-hidden z-10 animate-in zoom-in-95 duration-150"
      >
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3.5 border-b border-[#E5EAF2] gap-3">
          <Search size={18} className="text-[#3B82F6] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, suppliers, orders, or pages..."
            className="w-full text-sm text-[#0B0F1A] placeholder-[#64748B] caret-[#3B82F6] outline-none bg-transparent border-0 focus:outline-none focus:ring-0"
            style={{ border: 0, boxShadow: 'none', color: '#0B0F1A' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="text-[#64748B] hover:text-[#0B0F1A] hover:bg-[#F3F6FB] p-1.5 rounded-lg cursor-pointer transition-colors"
            >
              <X size={16} />
            </button>
          )}
          <kbd className="text-xs font-medium text-[#64748B] bg-[#F8FAFC] px-2 py-0.5 rounded-md border border-[#E5EAF2]">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-96 overflow-y-auto p-2.5 space-y-3">
          {!hasAnyResults ? (
            <div className="py-10 px-4 text-center flex flex-col items-center gap-2.5">
              <p className="text-sm font-medium text-[#0B0F1A]">
                No matching results for &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-[#64748B]">
                Try searching by product name, SKU, supplier, or page title.
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#EFF6FF] text-[#3B82F6] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            <>
              {/* Navigation Shortcuts */}
              {matchedShortcuts.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-xs font-bold text-[#3B82F6] uppercase tracking-wider flex items-center gap-1.5">
                    <ArrowRight size={13} aria-hidden="true" />
                    <span>{q ? 'Jump To Page' : 'Quick Navigation'}</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {matchedShortcuts.map((nav) => {
                      const idx = runningIndex++;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={nav.path}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect(nav.path)}
                          className={`w-full text-left px-3 py-2.5 min-h-[44px] lg:min-h-0 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer group ${
                            isActive ? 'bg-[#EFF6FF] text-[#3B82F6]' : 'hover:bg-[#F3F6FB] text-[#0B0F1A]'
                          }`}
                        >
                          <span className="font-semibold">{nav.label}</span>
                          <span className={`text-xs ${isActive ? 'text-[#3B82F6]' : 'text-[#64748B] group-hover:text-[#3B82F6]'}`}>
                            {nav.path} →
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Products Group */}
              {filteredProducts.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-xs font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                    <Package size={13} aria-hidden="true" />
                    <span>Products</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {filteredProducts.map((p) => {
                      const idx = runningIndex++;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect('/products')}
                          className={`w-full text-left px-3 py-2.5 min-h-[44px] lg:min-h-0 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer group ${
                            isActive ? 'bg-[#EFF6FF]' : 'hover:bg-[#F3F6FB]'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-[#0B0F1A] flex items-center gap-2">
                              <span>{p.name}</span>
                              <span className="text-xs font-normal text-[#64748B]">
                                SKU: {p.sku}
                              </span>
                            </div>
                            <div className="text-xs text-[#4C5564]">
                              {p.category} · Stock: {p.stock} {p.unit}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-[#0B0F1A] tabular-nums">
                              {formatINR(p.sellingPrice)}
                            </div>
                            <span className="text-xs text-[#3B82F6] group-hover:underline inline-flex items-center gap-0.5">
                              View <ArrowRight size={11} />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Suppliers Group */}
              {filteredSuppliers.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-xs font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                    <Users size={13} aria-hidden="true" />
                    <span>Suppliers</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {filteredSuppliers.map((s) => {
                      const idx = runningIndex++;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect('/suppliers')}
                          className={`w-full text-left px-3 py-2.5 min-h-[44px] lg:min-h-0 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer group ${
                            isActive ? 'bg-[#EFF6FF]' : 'hover:bg-[#F3F6FB]'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-[#0B0F1A]">{s.name}</div>
                            <div className="text-xs text-[#4C5564]">
                              {s.contactPerson} · {s.phone}
                            </div>
                          </div>
                          <span className="text-xs text-[#3B82F6] group-hover:underline inline-flex items-center gap-0.5">
                            Open <ArrowRight size={11} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Purchase Orders Group */}
              {filteredPOs.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-xs font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 size={13} aria-hidden="true" />
                    <span>Purchase Orders</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {filteredPOs.map((po) => {
                      const idx = runningIndex++;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={po.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect('/purchase-orders')}
                          className={`w-full text-left px-3 py-2.5 min-h-[44px] lg:min-h-0 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer group ${
                            isActive ? 'bg-[#EFF6FF]' : 'hover:bg-[#F3F6FB]'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-[#0B0F1A]">{po.poNumber}</div>
                            <div className="text-xs text-[#4C5564]">
                              Supplier: {po.supplierName} · Status: {po.status}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-[#0B0F1A] tabular-nums">
                              {formatINR(po.total)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Customers Group */}
              {filteredCustomers.length > 0 && (
                <div>
                  <div className="px-3 py-1 text-xs font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                    <UserCheck size={13} aria-hidden="true" />
                    <span>Customers</span>
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {filteredCustomers.map((c) => {
                      const idx = runningIndex++;
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect('/customers')}
                          className={`w-full text-left px-3 py-2.5 min-h-[44px] lg:min-h-0 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer group ${
                            isActive ? 'bg-[#EFF6FF]' : 'hover:bg-[#F3F6FB]'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-[#0B0F1A]">{c.name}</div>
                            <div className="text-xs text-[#4C5564]">
                              {c.phone} · {c.type}
                            </div>
                          </div>
                          <div className="text-right">
                            {c.outstanding > 0 ? (
                              <div className="text-[#DC2626] font-semibold tabular-nums text-xs">
                                Due: {formatINR(c.outstanding)}
                              </div>
                            ) : (
                              <div className="text-[#4C5564] tabular-nums text-xs">
                                Spent: {formatINR(c.totalSpent)}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E5EAF2] text-xs text-[#64748B] flex items-center justify-between gap-2">
          <span>
            Press <kbd className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#E5EAF2]">↑</kbd>{' '}
            <kbd className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#E5EAF2]">↓</kbd> to navigate,{' '}
            <kbd className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#E5EAF2]">Enter</kbd> to open
          </span>
          <span className="hidden sm:inline">Click any item to jump directly</span>
        </div>
      </div>
    </div>
  );
};
