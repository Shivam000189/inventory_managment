import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Printer,
  Share2,
  CreditCard,
  Banknote,
  QrCode,
  UserCheck,
  ShoppingBag,
  RotateCcw,
  X,
  FileText,
  Clock,
  ChevronRight,
  User,
  Phone,
} from 'lucide-react';
import { ProductIcon } from '../components/common/ProductIcon';
import { Badge } from '../components/common/Badge';
import { useApp } from '../context/AppContext';
import { Product, PaymentMethod, Bill, BillItem } from '../types';
import { formatINR } from '../lib/formatters';
import { batchApi, ProductBatch } from '../../api/batchApi';
import { prescriptionApi } from '../../api/prescriptionApi';
import {
  isPharmacyBusiness,
  isClothingBusiness,
  isForeignCategoryForBusiness,
  getIndustryCategoryPresets,
} from '../../shared/industryConfig';
import { Stethoscope, Pill, AlertTriangle } from 'lucide-react';

interface CartItem {
  product: Product;
  quantity: number;
  discount: number;
}

export const PosSalesPage: React.FC = () => {
  const {
    products,
    customers,
    addCustomer,
    createBill,
    bills,
    cancelBill,
    currentUser,
    businessProfile,
    posActiveTab,
    setPosActiveTab,
  } = useApp();

  // Search & Categories for POS
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [cashTendered, setCashTendered] = useState<number>(0);
  const [billNotes, setBillNotes] = useState('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);

  const isPharmacy = isPharmacyBusiness(businessProfile);
  const [availableBatches, setAvailableBatches] = useState<ProductBatch[]>([]);
  const [rxDoctorName, setRxDoctorName] = useState('');
  const [rxDoctorReg, setRxDoctorReg] = useState('');
  const [rxNumber, setRxNumber] = useState('');
  const [isRxOpen, setIsRxOpen] = useState(false);

  useEffect(() => {
    if (isPharmacy) {
      batchApi.list().then(setAvailableBatches).catch(() => { });
    }
  }, [isPharmacy]);

  // Modals & Drawers
  const [receiptBill, setReceiptBill] = useState<Bill | null>(null);
  const [selectedBillDetail, setSelectedBillDetail] = useState<Bill | null>(null);
  const [isSubmittingBill, setIsSubmittingBill] = useState(false);
  const [hasRestoredPendingRetry, setHasRestoredPendingRetry] = useState(false);
  const checkoutIdempotencyKeyRef = useRef<string | null>(null);

  const POS_RETRY_STORAGE_KEY = 'stockroom_pos_pending_checkout';

  // Helper to safely read from sessionStorage
  const getStoredPendingCheckout = () => {
    try {
      if (typeof window === 'undefined' || !window.sessionStorage) return null;
      const raw = window.sessionStorage.getItem(POS_RETRY_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  // Helper to safely write to sessionStorage
  const savePendingCheckout = (data: any) => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(POS_RETRY_STORAGE_KEY, JSON.stringify(data));
      }
    } catch {
      // Storage unavailable or quota exceeded; failsafe
    }
  };

  // Helper to safely remove from sessionStorage
  const clearStoredPendingCheckout = () => {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(POS_RETRY_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  };

  // Restore retry state on initial mount if available and products are loaded
  useEffect(() => {
    if (products.length === 0) return;
    const stored = getStoredPendingCheckout();
    if (stored && stored.idempotencyKey && Array.isArray(stored.items) && stored.items.length > 0) {
      checkoutIdempotencyKeyRef.current = stored.idempotencyKey;
      // Reconstitute cart items from current products list
      const restoredCart: CartItem[] = [];
      let canFullyRestore = true;

      for (const item of stored.items) {
        const prod = products.find((p) => p.id === item.productId);
        if (prod) {
          restoredCart.push({
            product: prod,
            quantity: Number(item.quantity) || 1,
            discount: Number(item.discount) || 0,
          });
        } else {
          canFullyRestore = false;
        }
      }

      if (canFullyRestore && restoredCart.length > 0) {
        setCart(restoredCart);
        if (stored.custName) setCustName(stored.custName);
        if (stored.custPhone) setCustPhone(stored.custPhone);
        if (stored.paymentMethod) setPaymentMethod(stored.paymentMethod);
        if (stored.billNotes) setBillNotes(stored.billNotes);
        if (stored.discountPercent) setDiscountPercent(stored.discountPercent);
        if (stored.cashTendered) setCashTendered(stored.cashTendered);
        setHasRestoredPendingRetry(true);
      } else {
        // Cannot safely restore original items (e.g. product removed). Clear old key to prevent reuse.
        checkoutIdempotencyKeyRef.current = null;
        clearStoredPendingCheckout();
      }
    }
  }, [products]);

  // Matching customer suggestion if cashier types a phone or name
  const suggestedCustomer = React.useMemo(() => {
    const qPhone = custPhone.trim().replace(/\D/g, '');
    const qName = custName.trim().toLowerCase();
    if (!qPhone && (!qName || qName.length < 2)) return null;

    return (
      customers.find((c) => {
        const cPhone = (c.phone || '').replace(/\D/g, '');
        if (qPhone && qPhone.length >= 4 && cPhone.includes(qPhone)) return true;
        if (qName && qName.length >= 2 && c.name.toLowerCase().includes(qName)) return true;
        return false;
      }) || null
    );
  }, [custName, custPhone, customers]);

  // Bills filter
  const [billSearch, setBillSearch] = useState('');
  const [billPaymentFilter, setBillPaymentFilter] = useState('All');

  const industryPresets = useMemo(() => getIndustryCategoryPresets(businessProfile), [businessProfile]);

  const categories = useMemo(() => {
    // If business is clothing, exclude foreign industry seed categories
    const existing = products
      .map((p) => p.category)
      .filter((cat): cat is string => Boolean(cat) && !isForeignCategoryForBusiness(cat, businessProfile));
    const set = new Set<string>(['All', ...industryPresets, ...existing]);
    return Array.from(set);
  }, [industryPresets, products, businessProfile]);

  // Autofocus POS search on mount
  useEffect(() => {
    if (posActiveTab === 'new_bill') {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    }
  }, [posActiveTab]);

  // Product filtering for POS
  const filteredProducts = products.filter((p) => {
    // Exclude foreign industry items in clothing store view
    if (isForeignCategoryForBusiness(p.category, businessProfile)) {
      return false;
    }
    const q = productSearch.toLowerCase().trim();
    const matchesSearch =
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.includes(q);
    const matchesCategory =
      selectedCategory === 'All' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // Keyboard shortcut: Press Enter in search bar to add first match!
  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && filteredProducts.length > 0) {
      e.preventDefault();
      const firstAvailable = filteredProducts.find((p) => p.stock > 0) || filteredProducts[0];
      if (firstAvailable && firstAvailable.stock > 0) {
        addToCart(firstAvailable);
        setProductSearch('');
      }
    }
  };

  const addToCart = (product: Product) => {
    if (product.stock <= 0 && !businessProfile.allowNegativeStock) return;

    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock && !businessProfile.allowNegativeStock) {
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1, discount: 0 }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.id === productId) {
            const nextQty = item.quantity + delta;
            if (nextQty > item.product.stock && !businessProfile.allowNegativeStock) {
              return item;
            }
            return { ...item, quantity: nextQty };
          }
          return item;
        })
        .filter((item) => item.quantity > 0);
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  // Cart totals calculations
  const rawSubtotal = cart.reduce((acc, it) => acc + it.product.sellingPrice * it.quantity, 0);
  const totalDiscount = Math.round((rawSubtotal * discountPercent) / 100);
  const discountedSubtotal = rawSubtotal - totalDiscount;

  // Compute GST taxes
  const totalTax = Math.round(
    cart.reduce((acc, it) => {
      const itemTotal = it.product.sellingPrice * it.quantity * (1 - discountPercent / 100);
      const taxPart = (itemTotal * it.product.taxRate) / (100 + it.product.taxRate);
      return acc + taxPart;
    }, 0)
  );

  const cartTotal = discountedSubtotal;
  const changeDue = Math.max(0, (cashTendered || 0) - cartTotal);

  const handleCreateBill = async () => {
    if (cart.length === 0 || isSubmittingBill) return;

    // 1. Maintain stable idempotency key across retries; generate one UUID if not yet set
    if (!checkoutIdempotencyKeyRef.current) {
      checkoutIdempotencyKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `pos_ik_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    }
    const currentKey = checkoutIdempotencyKeyRef.current;

    // 2. Persist retry context into sessionStorage before dispatching network request
    savePendingCheckout({
      idempotencyKey: currentKey,
      items: cart.map((it) => ({
        productId: it.product.id,
        quantity: it.quantity,
        discount: it.discount,
      })),
      custName,
      custPhone,
      paymentMethod,
      discountPercent,
      cashTendered,
      billNotes,
    });

    setIsSubmittingBill(true);

    const trimmedName = custName.trim();
    const trimmedPhone = custPhone.trim();
    const finalCustomerName = trimmedName || 'Walk-in Customer';

    // Check if an existing customer matches by phone or exact name
    const existing = customers.find(
      (c) =>
        (trimmedPhone && c.phone && c.phone.replace(/\D/g, '') === trimmedPhone.replace(/\D/g, '')) ||
        (trimmedName && c.name.toLowerCase() === trimmedName.toLowerCase())
    );

    let customerId = existing?.id;

    // Automatically persist customer in database if a custom name is entered and not yet registered
    if (!customerId && trimmedName && trimmedName.toLowerCase() !== 'walk-in customer') {
      const added = addCustomer({
        name: trimmedName,
        phone: trimmedPhone || '—',
        email: `${trimmedName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'cust'}@customer.local`,
        type: 'Retail',
        creditLimit: 5000,
      });
      customerId = added.id;
    }

    const billItems: BillItem[] = cart.map((it) => ({
      productId: it.product.id,
      productName: it.product.name,
      sku: it.product.sku,
      quantity: it.quantity,
      unitPrice: it.product.sellingPrice,
      discountAmount: Math.round((it.product.sellingPrice * it.quantity * discountPercent) / 100),
      taxRate: it.product.taxRate,
      total: Math.round(it.product.sellingPrice * it.quantity * (1 - discountPercent / 100)),
    }));

    try {
      const newBill = await createBill({
        customerId: customerId || 'cust-01',
        customerName: finalCustomerName,
        customerPhone: trimmedPhone || (existing?.phone !== '—' ? existing?.phone : undefined),
        items: billItems,
        subtotal: rawSubtotal - totalTax - totalDiscount,
        discount: totalDiscount,
        tax: totalTax,
        total: cartTotal,
        paymentMethod,
        status: paymentMethod === 'Credit' ? 'Credit' : 'Paid',
        cashTendered: paymentMethod === 'Cash' ? cashTendered : undefined,
        changeDue: paymentMethod === 'Cash' ? changeDue : undefined,
        notes: billNotes,
      }, currentKey);

      // On successful confirmation, clear the idempotency key, retry storage, and reset cart
      checkoutIdempotencyKeyRef.current = null;
      clearStoredPendingCheckout();
      setHasRestoredPendingRetry(false);
      setCart([]);
      setBillNotes('');
      setCashTendered(0);
      setCustName('');
      setCustPhone('');
      setReceiptBill(newBill);
    } catch (err: any) {
      console.error('POS Checkout failed:', err);
      // NOTE: checkoutIdempotencyKeyRef.current is intentionally PRESERVED for retry
    } finally {
      setIsSubmittingBill(false);
    }
  };

  // Bills filtering: Salesperson only sees own bills; Admin sees all!
  const userFilteredBills = bills.filter((b) => {
    if (currentUser.role === 'salesperson') {
      return b.salespersonId === currentUser.id || b.createdBy === currentUser.name;
    }
    return true;
  });

  const displayBills = userFilteredBills.filter((b) => {
    const matchesSearch =
      b.billNumber.toLowerCase().includes(billSearch.toLowerCase()) ||
      b.customerName.toLowerCase().includes(billSearch.toLowerCase());
    const matchesPayment =
      billPaymentFilter === 'All' || b.paymentMethod === billPaymentFilter;
    return matchesSearch && matchesPayment;
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-150 pb-10">
      {/* Sub-nav Tabs: New Bill | Bills */}
      <div className="flex items-center justify-between border-b border-[#EEE6DA] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPosActiveTab('new_bill')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${posActiveTab === 'new_bill'
                ? 'bg-[#381e12] !text-white shadow-xs'
                : 'bg-white border border-[#EEE6DA] text-[#6B665E] hover:text-[#1C1B18]'
              }`}
            style={{
              backgroundColor: posActiveTab === 'new_bill' ? '#381e12' : '#ffffff',
              color: posActiveTab === 'new_bill' ? '#ffffff' : '#6B665E',
              WebkitTextFillColor: posActiveTab === 'new_bill' ? '#ffffff' : '#6B665E',
            }}
          >
            <span
              className={posActiveTab === 'new_bill' ? '!text-white' : 'text-[#6B665E]'}
              style={{
                color: posActiveTab === 'new_bill' ? '#ffffff' : '#6B665E',
                WebkitTextFillColor: posActiveTab === 'new_bill' ? '#ffffff' : '#6B665E',
              }}
            >
              New Bill (POS Terminal)
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPosActiveTab('bills')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${posActiveTab === 'bills'
                ? 'bg-[#381e12] !text-white shadow-xs'
                : 'bg-white border border-[#EEE6DA] text-[#6B665E] hover:text-[#1C1B18]'
              }`}
            style={{
              backgroundColor: posActiveTab === 'bills' ? '#381e12' : '#ffffff',
              color: posActiveTab === 'bills' ? '#ffffff' : '#6B665E',
              WebkitTextFillColor: posActiveTab === 'bills' ? '#ffffff' : '#6B665E',
            }}
          >
            <span
              className={posActiveTab === 'bills' ? '!text-white' : 'text-[#6B665E]'}
              style={{
                color: posActiveTab === 'bills' ? '#ffffff' : '#6B665E',
                WebkitTextFillColor: posActiveTab === 'bills' ? '#ffffff' : '#6B665E',
              }}
            >
              {currentUser.role === 'salesperson' ? 'My Bills' : 'All Bills'} ({userFilteredBills.length})
            </span>
          </button>
        </div>

        {posActiveTab === 'new_bill' && (
          <div className="text-xs text-[#6B665E] hidden sm:block">
            Press <kbd className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#EEE6DA]">Enter</kbd> to add first searched item
          </div>
        )}
      </div>

      {/* POS New Bill Two-Pane Layout */}
      {posActiveTab === 'new_bill' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Pane (≈62% / 7 cols on lg, 8 on xl): Product Search + Category Chips + Grid */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            {/* Search Input Bar */}
            <div className="relative">
              <Search
                size={17}
                className="absolute left-3.5 top-3 text-[#9A948A] pointer-events-none"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Scan barcode or type product name, SKU (e.g. TS001, PM002)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-[#EEE6DA] bg-white text-xs focus:border-[#381e12] outline-none shadow-2xs text-[#1C1B18]"
              />
              {productSearch && (
                <button
                  type="button"
                  onClick={() => setProductSearch('')}
                  className="absolute right-3.5 top-2.5 text-[#9A948A] hover:text-[#1C1B18] p-0.5"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* Category Chips (Horizontally Scrollable) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${selectedCategory === cat
                      ? 'bg-[#381e12] !text-white'
                      : 'bg-white border border-[#EEE6DA] text-[#6B665E] hover:bg-[#FAF6EF]'
                    }`}
                  style={{ color: selectedCategory === cat ? '#ffffff' : '#6B665E' }}
                >
                  <span style={{ color: selectedCategory === cat ? '#ffffff' : 'inherit' }}>{cat}</span>
                </button>
              ))}
            </div>

            {/* Product Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProducts.map((p) => {
                const isOutOfStock = p.stock <= 0 && !businessProfile.allowNegativeStock;
                const isLow = p.stock > 0 && p.stock <= p.reorderLevel;
                const cartQty = cart.find((i) => i.product.id === p.id)?.quantity || 0;

                return (
                  <div
                    key={p.id}
                    onClick={() => !isOutOfStock && addToCart(p)}
                    className={`bg-white rounded-2xl p-3 border transition-all flex flex-col justify-between text-left relative ${isOutOfStock
                        ? 'opacity-40 cursor-not-allowed border-[#EEE6DA] bg-[#FAF6EF]/50'
                        : 'border-[#EEE6DA] hover:border-[#381e12] hover:shadow-xs cursor-pointer active:scale-98'
                      }`}
                  >
                    {/* Cart counter badge if already in cart */}
                    {cartQty > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#381e12] text-white font-bold text-[10px] flex items-center justify-center shadow-xs">
                        {cartQty}
                      </span>
                    )}

                    <div>
                      <div className="flex items-start justify-between mb-2">
                        <ProductIcon name={p.name} type={p.iconType} size={16} className="w-8 h-8 rounded-xl bg-[#FAF6EF] text-[#6B665E] flex items-center justify-center border border-[#EEE6DA]" />
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${isOutOfStock
                              ? 'bg-[#FDECEC] text-[#D64545]'
                              : isLow
                                ? 'bg-[#FFF4DC] text-[#D98E0B]'
                                : 'bg-[#E8F5EC] text-[#2E8B57]'
                            }`}
                        >
                          {isOutOfStock ? '0 stock' : `${p.stock} left`}
                        </span>
                      </div>

                      <h4 className="font-semibold text-xs text-[#1C1B18] line-clamp-1 leading-snug">
                        {p.name}
                      </h4>
                      <p className="text-[10.5px] text-[#9A948A] mt-0.5">
                        {p.sku}
                      </p>
                    </div>

                    <div className="mt-3 pt-2 border-t border-[#EEE6DA] flex items-center justify-between">
                      <span className="font-bold text-[13px] text-[#1C1B18] tabular-nums">
                        {formatINR(p.sellingPrice)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#381e12] text-white text-[10px] font-semibold">
                        + Add
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Pane (≈38% / 5 cols on lg, 4 on xl): Sticky Billing Cart Panel */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-3xl border border-[#EEE6DA] p-3.5 sm:p-4 shadow-sm lg:sticky lg:top-2 lg:h-[calc(100vh-5.5rem)] flex flex-col justify-between overflow-hidden">
            {/* Top Fixed Zone: Cart Header & Customer Fields */}
            <div className="shrink-0 space-y-2 pb-2.5 border-b border-[#EEE6DA]/80">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBag size={16} className="text-[#1C1B18]" />
                  <h3 className="font-bold text-sm text-[#1C1B18]">Current Bill</h3>
                  {cart.length > 0 && (
                    <span className="text-[11px] font-semibold text-[#6B665E] bg-[#FAF6EF] px-2 py-0.5 rounded-full border border-[#EEE6DA]">
                      {cart.reduce((sum, i) => sum + i.quantity, 0)} items
                    </span>
                  )}
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      checkoutIdempotencyKeyRef.current = null;
                      clearStoredPendingCheckout();
                      setHasRestoredPendingRetry(false);
                      setCart([]);
                      setCustName('');
                      setCustPhone('');
                      setBillNotes('');
                      setCashTendered(0);
                    }}
                    className="text-[11px] font-medium text-[#D64545] hover:underline cursor-pointer"
                  >
                    Clear cart
                  </button>
                )}
              </div>

              {hasRestoredPendingRetry && (
                <div className="flex items-center justify-between p-2 rounded-xl bg-[#FFF4DC] border border-[#f0d499] text-[#945800] text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <RotateCcw size={12} className="shrink-0" />
                    <span>Restored previous checkout retry state</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      checkoutIdempotencyKeyRef.current = null;
                      clearStoredPendingCheckout();
                      setHasRestoredPendingRetry(false);
                      setCart([]);
                      setCustName('');
                      setCustPhone('');
                      setBillNotes('');
                      setCashTendered(0);
                    }}
                    className="text-[10px] font-semibold underline ml-2 cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              )}

              {/* Customer Name & Phone Number Fields (Replaced dropdown selector) */}
              <div className="space-y-1.5">
                <div className="relative">
                  <User size={13} className="absolute left-3 top-2.5 text-[#9A948A] pointer-events-none" />
                  <input
                    type="text"
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="Customer Name (optional / Walk-in)"
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#EEE6DA] text-xs bg-white text-[#1C1B18] placeholder:text-[#9A948A] outline-none focus:border-[#381e12] transition-colors"
                  />
                </div>
                <div className="relative">
                  <Phone size={13} className="absolute left-3 top-2.5 text-[#9A948A] pointer-events-none" />
                  <input
                    type="tel"
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    placeholder="Mobile / Phone Number"
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#EEE6DA] text-xs bg-white text-[#1C1B18] placeholder:text-[#9A948A] outline-none focus:border-[#381e12] transition-colors"
                  />
                </div>

                {suggestedCustomer && (
                  <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[#FAF6EF] border border-[#EEE6DA] text-[11px]">
                    <span className="text-[#6B665E] truncate">
                      Found: <strong className="text-[#1C1B18]">{suggestedCustomer.name}</strong> {suggestedCustomer.phone !== '—' ? `(${suggestedCustomer.phone})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCustName(suggestedCustomer.name);
                        setCustPhone(suggestedCustomer.phone !== '—' ? suggestedCustomer.phone : '');
                      }}
                      className="ml-2 px-2 py-0.5 rounded-md bg-[#381e12] hover:bg-[#26140c] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Fill
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Middle Flexible Zone: Line Items List (Internally scrollable, never stretches outer card) */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#EEE6DA] py-1 pr-1 my-1">
              {cart.length === 0 ? (
                <div className="h-full min-h-[90px] flex flex-col items-center justify-center text-center text-[#9A948A] text-xs space-y-1 py-4">
                  <ShoppingBag size={22} className="text-[#DDD3C4]" />
                  <p className="font-medium text-[#6B665E]">Cart is currently empty</p>
                  <p className="text-[11px] text-[#9A948A]">
                    Click items on the left to add to bill
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.product.id} className="py-2 flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[#1C1B18] truncate leading-tight">
                        {item.product.name}
                      </div>
                      <div className="text-[10.5px] text-[#6B665E] tabular-nums mt-0.5">
                        {formatINR(item.product.sellingPrice)} × {item.quantity}
                      </div>
                    </div>

                    {/* Stepper */}
                    <div className="flex items-center border border-[#EEE6DA] rounded-lg bg-[#FAF6EF] shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.product.id, -1)}
                        className="p-1 text-[#6B665E] hover:text-[#1C1B18] cursor-pointer"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="px-1.5 font-bold text-[#1C1B18] tabular-nums text-xs min-w-[20px] text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.product.id, 1)}
                        className="p-1 text-[#6B665E] hover:text-[#1C1B18] cursor-pointer"
                      >
                        <Plus size={12} />
                      </button>
                    </div>

                    <div className="text-right shrink-0 w-16">
                      <div className="font-bold text-[#1C1B18] tabular-nums text-xs">
                        {formatINR(item.product.sellingPrice * item.quantity)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id)}
                      className="text-[#9A948A] hover:text-[#D64545] p-1 cursor-pointer"
                      title="Remove item"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Bottom Fixed Zone: Payment, Summary & Pinned Create Bill Button */}
            <div className="shrink-0 pt-2 border-t border-[#EEE6DA] space-y-2 mt-auto bg-white">
              {/* Payment Method Segmented Control */}
              <div className="space-y-1">
                <label className="block text-[10.5px] font-semibold text-[#6B665E]">
                  Payment Method
                </label>
                <div className="grid grid-cols-4 gap-1 p-0.5 bg-[#FAF6EF] rounded-xl border border-[#EEE6DA]">
                  {(['UPI', 'Cash', 'Card', 'Credit'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer text-center ${paymentMethod === method
                          ? 'bg-white text-[#1C1B18] shadow-2xs'
                          : 'text-[#6B665E] hover:text-[#1C1B18]'
                        }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cash Tendered & Change if Cash */}
              {paymentMethod === 'Cash' && (
                <div className="grid grid-cols-2 gap-2 bg-[#FAF6EF] p-2 rounded-xl border border-[#EEE6DA] text-xs">
                  <div>
                    <label className="text-[10px] text-[#6B665E] block mb-0.5">Cash Tendered</label>
                    <input
                      type="number"
                      value={cashTendered || ''}
                      onChange={(e) => setCashTendered(parseFloat(e.target.value) || 0)}
                      placeholder="₹ 0"
                      className="w-full px-2 py-1 rounded-lg border border-[#DDD3C4] bg-white font-bold tabular-nums text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#6B665E] block mb-0.5">Change Due</label>
                    <div className="px-2 py-1 font-bold text-[#2E8B57] text-xs tabular-nums">
                      {formatINR(changeDue)}
                    </div>
                  </div>
                </div>
              )}

              {/* UPI QR preview notice if UPI */}
              {paymentMethod === 'UPI' && (
                <div className="p-1.5 px-2.5 rounded-xl bg-[#E8F5EC]/60 border border-[#b8dec0] flex items-center gap-2 text-xs text-[#2E8B57]">
                  <QrCode size={15} className="shrink-0" />
                  <span className="text-[10.5px] leading-tight truncate">
                    UPI ID: <span className="font-mono font-bold">{businessProfile.upiId}</span>
                  </span>
                </div>
              )}

              {/* Bill Summary */}
              <div className="bg-[#FAF6EF] rounded-xl p-2.5 border border-[#EEE6DA] space-y-1 text-xs">
                <div className="flex justify-between text-[#6B665E] text-[11px]">
                  <span>Items Subtotal</span>
                  <span className="font-semibold text-[#1C1B18] tabular-nums">{formatINR(rawSubtotal)}</span>
                </div>
                <div className="flex justify-between text-[#6B665E] text-[11px]">
                  <span>GST Taxes (Included)</span>
                  <span className="font-semibold text-[#1C1B18] tabular-nums">{formatINR(totalTax)}</span>
                </div>
                {totalDiscount > 0 && (
                  <div className="flex justify-between text-[#2E8B57] text-[11px]">
                    <span>Discount</span>
                    <span className="font-semibold tabular-nums">-{formatINR(totalDiscount)}</span>
                  </div>
                )}
                <div className="border-t border-[#EEE6DA] pt-1.5 flex justify-between items-baseline">
                  <span className="text-xs font-bold text-[#1C1B18]">Grand Total</span>
                  <span className="text-lg font-extrabold text-[#1C1B18] tabular-nums">
                    {formatINR(cartTotal)}
                  </span>
                </div>
              </div>

              {/* Always Pinned Create Bill Button */}
              <button
                type="button"
                disabled={cart.length === 0 || isSubmittingBill}
                onClick={handleCreateBill}
                className={`w-full py-2.5 sm:py-3 rounded-2xl font-bold text-sm transition-all duration-150 cursor-pointer shadow-md ${cart.length === 0 || isSubmittingBill
                    ? 'bg-[#DDD3C4] text-[#9A948A] cursor-not-allowed shadow-none'
                    : 'bg-[#381e12] hover:bg-[#26140c] text-white active:scale-99'
                  }`}
              >
                {isSubmittingBill ? 'Processing Bill...' : `Create bill ${cartTotal > 0 ? formatINR(cartTotal) : ''}`}
              </button>
            </div>
          </div>

          {/* Mobile Floating Checkout Bar (< lg screens when cart has items) */}
          {cart.length > 0 && (
            <div className="lg:hidden fixed bottom-16 left-0 right-0 z-30 px-4 py-2.5 bg-white/95 backdrop-blur-md border-t border-[#EEE6DA] shadow-lg flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] text-[#6B665E] block font-medium">
                  Total ({cart.reduce((sum, i) => sum + i.quantity, 0)} items)
                </span>
                <span className="text-base font-extrabold text-[#1C1B18] tabular-nums">
                  {formatINR(cartTotal)}
                </span>
              </div>
              <button
                type="button"
                disabled={isSubmittingBill}
                onClick={handleCreateBill}
                className={`px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all whitespace-nowrap ${
                  isSubmittingBill
                    ? 'bg-[#DDD3C4] text-[#9A948A] cursor-not-allowed'
                    : 'bg-[#381e12] hover:bg-[#26140c] text-white active:scale-95 cursor-pointer'
                }`}
              >
                {isSubmittingBill ? 'Processing...' : 'Create Bill'}
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Bills List Tab */
        <div className="space-y-4">
          {/* Bills Toolbar */}
          <div className="bg-white rounded-2xl p-3 border border-[#EEE6DA] flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="relative max-w-sm w-full">
              <Search size={15} className="absolute left-3 top-2.5 text-[#9A948A]" />
              <input
                type="text"
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                placeholder="Search bills by number or customer..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#EEE6DA] text-xs outline-none focus:border-[#381e12]"
              />
            </div>

            <div className="flex items-center gap-1 bg-[#FAF6EF] p-1 rounded-xl border border-[#EEE6DA]">
              {(['All', 'UPI', 'Cash', 'Card', 'Credit'] as const).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setBillPaymentFilter(method)}
                  className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${billPaymentFilter === method
                      ? 'bg-white text-[#1C1B18] shadow-2xs'
                      : 'text-[#6B665E] hover:text-[#1C1B18]'
                    }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          {/* Bills Table */}
          <div className="bg-white rounded-2xl border border-[#EEE6DA] overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead className="sticky top-0 z-10 bg-[#FAF6EF] border-b border-[#EEE6DA] text-[#8C867A] text-[11px] font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 font-medium">Bill #</th>
                    <th className="py-3 px-3 font-medium">Date & Time</th>
                    <th className="py-3 px-3 font-medium">Customer</th>
                    <th className="py-3 px-3 font-medium">Items</th>
                    <th className="py-3 px-3 font-medium text-right">Total Amount</th>
                    <th className="py-3 px-3 font-medium text-center">Payment</th>
                    <th className="py-3 px-3 font-medium text-center">Status</th>
                    <th className="py-3 px-3 font-medium">Created By</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEE6DA]/80">
                  {displayBills.map((b) => (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedBillDetail(b)}
                      className="hover:bg-[#FAF6EF]/60 transition-colors cursor-pointer group"
                    >
                      <td className="py-3 px-4 font-bold text-[#1C1B18] text-[13px] group-hover:text-[#6C9C70]">
                        {b.billNumber}
                      </td>
                      <td className="py-3 px-3 text-[#6B665E] whitespace-nowrap">{b.date}</td>
                      <td className="py-3 px-3 font-semibold text-[#1C1B18]">{b.customerName}</td>
                      <td className="py-3 px-3 text-[#6B665E]">
                        {b.items.map((i) => `${i.productName} (${i.quantity})`).join(', ')}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-[#1C1B18] tabular-nums text-sm">
                        {formatINR(b.total)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className="bg-[#FAF6EF] px-2 py-0.5 rounded border border-[#EEE6DA] text-[11px] font-semibold text-[#1C1B18]">
                          {b.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <Badge
                          variant={
                            b.status === 'Paid'
                              ? 'success'
                              : b.status === 'Credit'
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          {b.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-[#6B665E]">{b.createdBy}</td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedBillDetail(b)}
                          className="px-2.5 py-1 rounded-lg bg-[#381e12] hover:bg-[#26140c] text-xs font-semibold text-white"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Success Receipt Modal */}
      {receiptBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full border border-[#EEE6DA] shadow-2xl p-5 animate-in zoom-in-95 duration-150">
            {/* Printable Receipt Slip */}
            <div className="text-center border-b border-dashed border-[#DDD3C4] pb-3 mb-3">
              <div className="w-9 h-9 rounded-full bg-[#E8F5EC] text-[#2E8B57] flex items-center justify-center mx-auto mb-1.5">
                <CheckCircle2 size={20} />
              </div>
              <h3 className="font-bold text-base text-[#1C1B18]">{businessProfile.name}</h3>
              <p className="text-[11px] text-[#6B665E]">{businessProfile.address}</p>
              <p className="text-[10px] text-[#9A948A] mt-0.5">GSTIN: {businessProfile.taxNumber}</p>
              {(businessProfile.drugLicense20B || businessProfile.drugLicenseNumber) && (
                <p className="text-[10px] text-[#2E8B57] font-mono mt-0.5">
                  DL: {businessProfile.drugLicense20B || businessProfile.drugLicenseNumber}
                </p>
              )}
              {receiptBill.doctorName && (
                <div className="mt-1 text-[10.5px] text-[#1C1B18] bg-[#FAF6EF] px-2 py-1 rounded border border-[#EEE6DA]">
                  <div>Dr. {receiptBill.doctorName} {receiptBill.doctorRegNumber ? `(${receiptBill.doctorRegNumber})` : ''}</div>
                  {receiptBill.prescriptionNumber && (
                    <div className="text-[9.5px] text-[#6B665E] font-mono">Rx: {receiptBill.prescriptionNumber}</div>
                  )}
                </div>
              )}
              <div className="mt-2 text-xs font-bold text-[#1C1B18] bg-[#FAF6EF] py-1 rounded-lg">
                Bill #{(bills.find((b) => b.id === receiptBill.id)?.billNumber) || receiptBill.billNumber} · {receiptBill.date}
              </div>
            </div>

            {/* Receipt Items */}
            <div className="space-y-1.5 text-xs border-b border-dashed border-[#DDD3C4] pb-3 mb-3">
              {receiptBill.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span className="text-[#1C1B18] truncate pr-2">
                    {it.productName} × {it.quantity}
                  </span>
                  <span className="font-semibold text-[#1C1B18] tabular-nums shrink-0">
                    {formatINR(it.total)}
                  </span>
                </div>
              ))}
            </div>

            {/* Receipt Totals */}
            <div className="space-y-1 text-xs border-b border-dashed border-[#DDD3C4] pb-3 mb-3">
              <div className="flex justify-between text-[#6B665E]">
                <span>Taxes & GST</span>
                <span className="tabular-nums">{formatINR(receiptBill.tax)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-[#1C1B18]">
                <span>Total Paid ({receiptBill.paymentMethod})</span>
                <span className="text-base text-[#2E8B57] tabular-nums">{formatINR(receiptBill.total)}</span>
              </div>
              {receiptBill.cashTendered && (
                <div className="flex justify-between text-[11px] text-[#6B665E]">
                  <span>Change Given</span>
                  <span className="tabular-nums">{formatINR(receiptBill.changeDue || 0)}</span>
                </div>
              )}
            </div>

            <p className="text-center text-[10.5px] text-[#9A948A] italic mb-4">
              {businessProfile.receiptFooterText}
            </p>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2 bg-[#381e12] hover:bg-[#26140c] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer size={14} />
                <span>Print Slip</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  alert(`WhatsApp receipt link created for ${receiptBill.customerPhone || 'customer'}!`);
                }}
                className="py-2 bg-[#381e12] hover:bg-[#26140c] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Share2 size={14} />
                <span>WhatsApp</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setReceiptBill(null)}
              className="w-full py-2.5 bg-[#381e12] text-white rounded-xl text-xs font-bold hover:bg-[#26140c] cursor-pointer shadow-xs"
            >
              Start Next Bill
            </button>
          </div>
        </div>
      )}

      {/* Bill Detail Drawer */}
      {selectedBillDetail && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs"
            onClick={() => setSelectedBillDetail(null)}
          />
          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-white border-l border-[#EEE6DA] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200 p-5">
              <div>
                <div className="flex items-center justify-between border-b border-[#EEE6DA] pb-3 mb-4">
                  <div>
                    <h3 className="font-bold text-base text-[#1C1B18]">
                      Invoice: {selectedBillDetail.billNumber}
                    </h3>
                    <p className="text-xs text-[#6B665E]">{selectedBillDetail.date}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedBillDetail(null)}
                    className="p-1 rounded-lg text-[#6B665E] hover:bg-[#FAF6EF]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FAF6EF] border border-[#EEE6DA] mb-4 space-y-1 text-xs">
                  <div className="font-semibold text-[#1C1B18]">
                    Customer: {selectedBillDetail.customerName}
                  </div>
                  <div className="text-[#6B665E]">
                    Billed By: {selectedBillDetail.createdBy}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Badge variant={selectedBillDetail.status === 'Paid' ? 'success' : 'warning'}>
                      {selectedBillDetail.status}
                    </Badge>
                    <span className="text-[#6B665E] font-medium">
                      via {selectedBillDetail.paymentMethod}
                    </span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2 mb-4">
                  <div className="text-xs font-semibold text-[#1C1B18]">Purchased Items</div>
                  {selectedBillDetail.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl border border-[#EEE6DA] flex justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#1C1B18]">{it.productName}</div>
                        <div className="text-[#9A948A]">
                          Qty: {it.quantity} × {formatINR(it.unitPrice)}
                        </div>
                      </div>
                      <div className="font-bold text-[#1C1B18] tabular-nums">
                        {formatINR(it.total)}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="bg-[#FAF6EF] p-3 rounded-xl border border-[#EEE6DA] flex justify-between font-bold text-sm text-[#1C1B18]">
                  <span>Total Amount</span>
                  <span className="text-[#2E8B57] tabular-nums">
                    {formatINR(selectedBillDetail.total)}
                  </span>
                </div>
              </div>

              {/* Actions Footer */}
              <div className="pt-4 border-t border-[#EEE6DA] flex items-center justify-between">
                {currentUser.role === 'admin' && selectedBillDetail.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Cancel bill ${selectedBillDetail.billNumber}? Stock will be restored.`)) {
                        cancelBill(selectedBillDetail.id);
                        setSelectedBillDetail(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#FDECEC] text-[#D64545] text-xs font-semibold hover:bg-[#fad5d5] cursor-pointer flex items-center gap-1"
                  >
                    <RotateCcw size={13} />
                    <span>Cancel / Return</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-[#381e12] !text-white text-xs font-semibold rounded-xl hover:bg-[#26140c] cursor-pointer ml-auto"
                  style={{ color: '#ffffff' }}
                >
                  Print Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
