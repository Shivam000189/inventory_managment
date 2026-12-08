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
  ScanBarcode,
  Receipt,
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
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [cashTendered, setCashTendered] = useState<number>(0);
  const [billNotes, setBillNotes] = useState('');
  const [discountAmount, setDiscountAmount] = useState<number>(0);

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
        if (stored.discountAmount) setDiscountAmount(stored.discountAmount);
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
  const totalDiscount = Math.min(rawSubtotal, Math.max(0, discountAmount || 0));
  const discountedSubtotal = Math.max(0, rawSubtotal - totalDiscount);

  // Compute GST taxes
  const totalTax = Math.round(
    cart.reduce((acc, it) => {
      const lineSub = it.product.sellingPrice * it.quantity;
      const taxPart = (lineSub * (it.product.taxRate || 0)) / 100;
      return acc + taxPart;
    }, 0)
  );

  const cartTotal = Math.round(discountedSubtotal + totalTax);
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
      discountAmount,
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

    const billItems: BillItem[] = cart.map((it) => {
      const ratio = rawSubtotal > 0 ? (it.product.sellingPrice * it.quantity) / rawSubtotal : 0;
      const lineDisc = Math.round(totalDiscount * ratio);
      return {
        productId: it.product.id,
        productName: it.product.name,
        sku: it.product.sku,
        quantity: it.quantity,
        unitPrice: it.product.sellingPrice,
        discountAmount: lineDisc,
        taxRate: it.product.taxRate,
        total: Math.round(it.product.sellingPrice * it.quantity - lineDisc),
      };
    });

    try {
      const newBill = await createBill({
        customerId: selectedCustomerId || customerId || 'cust-01',
        customerName: finalCustomerName,
        customerPhone: trimmedPhone || (existing?.phone !== '—' ? existing?.phone : undefined),
        items: billItems,
        subtotal: rawSubtotal,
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
    <div className="space-y-5 animate-in fade-in duration-150 pb-10">
      {/* Header + Segmented Pill Tabs (matching port 3000 POS & Billing) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            POS & Billing Terminal
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            Fast counter checkout with live barcode lookup, GST computation, and receipt history.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F6F5FB] border border-[#EAE8F4] rounded-[11px] w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => setPosActiveTab('new_bill')}
            className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-[8px] text-[12.5px] sm:text-[13px] transition-all cursor-pointer whitespace-nowrap ${
              posActiveTab === 'new_bill'
                ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
            }`}
          >
            New Bill
          </button>
          <button
            type="button"
            onClick={() => setPosActiveTab('bills')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12.5px] sm:text-[13px] transition-all cursor-pointer whitespace-nowrap ${
              posActiveTab === 'bills'
                ? 'bg-white text-[#5329D6] font-semibold shadow-[0_1px_2px_rgba(20,16,52,0.06)]'
                : 'text-[#5A5F75] font-medium hover:text-[#181A25]'
            }`}
          >
            <span>{currentUser.role === 'salesperson' ? 'My Bills' : 'All Bills'}</span>
            <span className={`text-[11.5px] tabular-nums ${posActiveTab === 'bills' ? 'text-[#5329D6]' : 'text-[#878CA1]'}`}>
              {userFilteredBills.length}
            </span>
          </button>
        </div>
      </div>

      {/* POS New Bill Two-Pane Layout (exact match to Port 3000) */}
      {posActiveTab === 'new_bill' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Pane (7 cols on xl): Barcode/Search + Category Dropdown + Product Grid */}
          <div className="xl:col-span-7 bg-white border border-[#EAE9F2] rounded-[16px] p-4 sm:p-5 space-y-4">
            {/* Toolbar Row */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <ScanBarcode
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5329D6] pointer-events-none"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Scan barcode, type SKU, or search product name..."
                  className="w-full bg-white border border-[#E2E1EC] rounded-[10px] pl-10 pr-8 py-2 text-[13.5px] text-[#11131E] placeholder:text-[#969BB0] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#666B7F] hover:text-[#11131E] p-0.5 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full sm:w-48 whitespace-nowrap bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors cursor-pointer shrink-0"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Product Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3 gap-3 max-h-[600px] overflow-y-auto pr-1">
              {filteredProducts.map((p) => {
                const isOutOfStock = p.stock <= 0 && !businessProfile.allowNegativeStock;
                const isLow = p.stock > 0 && p.stock <= p.reorderLevel;

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => !isOutOfStock && addToCart(p)}
                    className={`text-left p-3.5 rounded-[13px] border transition-all flex flex-col justify-between gap-2 ${
                      isOutOfStock
                        ? 'bg-[#FAFAFC] border-[#EFEFF6] opacity-55 cursor-not-allowed'
                        : 'bg-white border-[#EAE9F2] hover:border-[#5329D6] hover:bg-[#FAF9FF] cursor-pointer'
                    }`}
                  >
                    <div className="w-full">
                      <div className="flex items-center justify-between gap-1 text-[11px] text-[#666B7F] tabular-nums mb-1">
                        <span className="truncate">{p.sku}</span>
                        <span
                          className={`font-semibold shrink-0 ${
                            isOutOfStock
                              ? 'text-[#C53030]'
                              : isLow
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                          }`}
                        >
                          {p.stock} {p.unit || 'Piece'}
                        </span>
                      </div>
                      <p className="text-[13px] font-semibold text-[#11131E] line-clamp-2 leading-snug">
                        {p.name}
                      </p>
                    </div>

                    <div className="w-full flex items-center justify-between pt-1.5 border-t border-[#F4F3F9]">
                      <span className="text-[14.5px] font-bold text-[#5329D6] tabular-nums">
                        {formatINR(p.sellingPrice)}
                      </span>
                      <span className="text-[11px] text-[#858AA0] tabular-nums">
                        +{p.taxRate ?? 12}% GST
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Pane (5 cols on xl): Current Bill Checkout Panel (exact match to Port 3000) */}
          <div className="xl:col-span-5 bg-white border border-[#EAE9F2] rounded-[16px] p-5 space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEFF6]">
              <h2 className="text-[16px] font-bold text-[#11131E]">Current Bill</h2>
              <span className="text-[12.5px] font-semibold text-[#5329D6] tabular-nums">
                {cart.reduce((sum, i) => sum + i.quantity, 0)} items
              </span>
            </div>

            {hasRestoredPendingRetry && (
              <div className="flex items-center justify-between p-2 rounded-[10px] bg-[#FFF4DC] border border-[#f0d499] text-[#945800] text-[11px]">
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
                    setSelectedCustomerId('');
                    setCustName('');
                    setCustPhone('');
                    setDiscountAmount(0);
                    setCashTendered(0);
                  }}
                  className="text-[10px] font-semibold underline ml-2 cursor-pointer"
                >
                  Discard
                </button>
              </div>
            )}

            {/* Customer Select + Customer Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#3B3F52] mb-1.5">
                  Customer
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedCustomerId(id);
                    if (!id) {
                      setCustName('');
                      setCustPhone('');
                    } else {
                      const found = customers.find((c) => c.id === id);
                      if (found) {
                        setCustName(found.name);
                        setCustPhone(found.phone && found.phone !== '—' ? found.phone : '');
                      }
                    }
                  }}
                  className="w-full bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#3B3F52] mb-1.5">
                  Customer Phone
                </label>
                <input
                  type="tel"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="w-full bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] placeholder:text-[#969BB0] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
                />
              </div>
            </div>

            {/* Cart Line Items Box */}
            <div className="divide-y divide-[#F2F1F8] max-h-[250px] overflow-y-auto border border-[#EFEFF6] rounded-[12px] px-3">
              {cart.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#858AA0]">
                  Click any item on the left to start billing
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-[#11131E] truncate">
                        {item.product.name}
                      </p>
                      <p className="text-[11.5px] text-[#666B7F] tabular-nums">
                        {formatINR(item.product.sellingPrice)} × {item.quantity} · GST {item.product.taxRate ?? 12}%
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.product.id, -1)}
                        className="p-1 rounded-md border border-[#E2E1EC] hover:bg-[#F5F4FA] text-[#11131E] cursor-pointer"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="w-6 text-center text-[13px] font-bold tabular-nums text-[#11131E]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.product.id, 1)}
                        className="p-1 rounded-md border border-[#E2E1EC] hover:bg-[#F5F4FA] text-[#11131E] cursor-pointer"
                      >
                        <Plus size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product.id)}
                        className="p-1 text-[#C53030] hover:bg-[#FDECEC] rounded-md ml-1 cursor-pointer"
                        title="Remove item"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Bottom Checkout Controls */}
            <div className="space-y-2.5 pt-2">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#3B3F52] mb-1.5">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={discountAmount || ''}
                    onChange={(e) => setDiscountAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                    placeholder="0"
                    className="w-full bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] placeholder:text-[#969BB0] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#3B3F52] mb-1.5">
                    Amount Paid (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={cashTendered || ''}
                    onChange={(e) => setCashTendered(Math.max(0, parseFloat(e.target.value) || 0))}
                    placeholder={cart.length > 0 ? cartTotal.toFixed(2) : '0.00'}
                    className="w-full bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] placeholder:text-[#969BB0] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-semibold text-[#3B3F52] mb-1.5">
                  Payment Mode
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['UPI', 'Cash', 'Card', 'Credit'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2 text-[12.5px] font-semibold rounded-[9px] border transition-colors cursor-pointer ${
                        paymentMethod === method
                          ? 'bg-[#F3F0FF] border-[#5329D6] text-[#5329D6]'
                          : 'bg-white border-[#E2E1EC] text-[#4E5266] hover:bg-[#FAF9FE]'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bill Summary */}
              <div className="p-4 rounded-[13px] bg-[#F7F5FF] border border-[#EAE4FA] space-y-1.5 text-[13px] tabular-nums">
                <div className="flex justify-between text-[#5A5F75]">
                  <span>Subtotal</span>
                  <span>{formatINR(rawSubtotal)}</span>
                </div>
                <div className="flex justify-between text-[#5A5F75]">
                  <span>GST Tax</span>
                  <span>{formatINR(totalTax)}</span>
                </div>
                {totalDiscount > 0 && (
                  <div className="flex justify-between text-[#15803D]">
                    <span>Discount</span>
                    <span>-{formatINR(totalDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[17px] font-bold text-[#11131E] pt-1.5 border-t border-[#E3DAF9]">
                  <span>Grand Total</span>
                  <span className="text-[#5329D6]">{formatINR(cartTotal)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={cart.length === 0 || isSubmittingBill}
                onClick={handleCreateBill}
                className="inline-flex items-center justify-center gap-2 px-4 text-[14px] font-semibold text-white bg-[#5329D6] hover:bg-[#451EB8] disabled:opacity-50 rounded-[10px] transition-colors whitespace-nowrap shrink-0 w-full py-2.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCircle2 size={16} />
                <span>{isSubmittingBill ? 'Processing...' : 'Complete Bill & Generate Receipt'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Bills List Tab (exact match to Port 3000) */
        <div className="space-y-4">
          {/* Bills Toolbar */}
          <div className="bg-white border border-[#EAE9F2] rounded-[15px] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A8FA6] pointer-events-none" />
              <input
                type="text"
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                placeholder="Search invoice #, customer name, or phone..."
                className="w-full bg-white border border-[#E2E1EC] rounded-[10px] pl-10 pr-3.5 py-2 text-[13.5px] text-[#11131E] placeholder:text-[#969BB0] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors"
              />
            </div>

            <select
              value={billPaymentFilter}
              onChange={(e) => setBillPaymentFilter(e.target.value as 'All' | PaymentMethod)}
              className="w-full sm:w-48 whitespace-nowrap bg-white border border-[#E2E1EC] rounded-[10px] px-3.5 py-2 text-[13.5px] text-[#11131E] focus:outline-none focus:ring-2 focus:ring-[#5329D6]/20 focus:border-[#5329D6] transition-colors cursor-pointer shrink-0"
            >
              <option value="All">All Payment Modes</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Credit">Credit</option>
            </select>
          </div>

          {/* Bills Table or Empty State */}
          {displayBills.length === 0 ? (
            <div className="bg-white rounded-[16px] border border-[#EAE9F2] py-14 px-6 flex flex-col items-center justify-center text-center">
              <div className="w-11 h-11 rounded-full bg-[#F3F0FF] text-[#5329D6] flex items-center justify-center mb-3">
                <Receipt size={20} className="stroke-[1.75]" />
              </div>
              <h3 className="text-[15.5px] font-semibold text-[#11131E]">No Bills Found</h3>
              <p className="text-[13px] text-[#666B7F] mt-1 max-w-md">
                {userFilteredBills.length === 0
                  ? 'No POS bills recorded yet. Create a bill from the New Bill tab.'
                  : 'No bills match your current search or payment filter.'}
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#EAE9F2] rounded-[16px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="bg-[#FAF9FE] border-b border-[#EFEFF6] text-[12px] font-semibold text-[#666B7F]">
                      <th className="py-3 px-4">Invoice # &amp; Time</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Payment</th>
                      <th className="py-3 px-4">Billed By</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2F1F8] text-[13.5px]">
                    {displayBills.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() => setSelectedBillDetail(b)}
                        className="hover:bg-[#FAF9FE] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#5329D6] tabular-nums">{b.billNumber}</div>
                          <div className="text-[12px] text-[#666B7F] tabular-nums">{b.date}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#11131E]">{b.customerName}</div>
                          {b.customerPhone && b.customerPhone !== '—' && (
                            <div className="text-[12px] text-[#666B7F] tabular-nums">{b.customerPhone}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#4E5266]">{b.paymentMethod}</td>
                        <td className="py-3 px-4 text-[#4E5266]">{b.createdBy}</td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums text-[#11131E]">
                          {formatINR(b.total)}
                        </td>
                        <td className="py-3 px-4">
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
                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedBillDetail(b)}
                            title="View & Print Receipt"
                            className="p-1.5 rounded-lg text-[#5329D6] hover:bg-[#F3F0FF] transition-colors cursor-pointer inline-flex items-center justify-center"
                          >
                            <Receipt size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Success Receipt Modal */}
      {receiptBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full border border-[#EAE9F2] shadow-2xl p-5 animate-in zoom-in-95 duration-150">
            {/* Printable Receipt Slip */}
            <div className="text-center border-b border-dashed border-[#EAE9F2] pb-3 mb-3">
              <div className="w-9 h-9 rounded-full bg-[#E8F5EC] text-[#2E8B57] flex items-center justify-center mx-auto mb-1.5">
                <CheckCircle2 size={20} />
              </div>
              <h3 className="font-bold text-base text-[#11131E]">{businessProfile.name}</h3>
              <p className="text-[11px] text-[#666B7F]">{businessProfile.address}</p>
              <p className="text-[10px] text-[#8A8E9E] mt-0.5">GSTIN: {businessProfile.taxNumber}</p>
              {(businessProfile.drugLicense20B || businessProfile.drugLicenseNumber) && (
                <p className="text-[10px] text-[#2E8B57] font-mono mt-0.5">
                  DL: {businessProfile.drugLicense20B || businessProfile.drugLicenseNumber}
                </p>
              )}
              {receiptBill.doctorName && (
                <div className="mt-1 text-[10.5px] text-[#11131E] bg-[#FAF9FF] px-2 py-1 rounded border border-[#EAE9F2]">
                  <div>Dr. {receiptBill.doctorName} {receiptBill.doctorRegNumber ? `(${receiptBill.doctorRegNumber})` : ''}</div>
                  {receiptBill.prescriptionNumber && (
                    <div className="text-[9.5px] text-[#666B7F] font-mono">Rx: {receiptBill.prescriptionNumber}</div>
                  )}
                </div>
              )}
              <div className="mt-2 text-xs font-bold text-[#11131E] bg-[#FAF9FF] py-1 rounded-lg">
                Bill #{(bills.find((b) => b.id === receiptBill.id)?.billNumber) || receiptBill.billNumber} · {receiptBill.date}
              </div>
            </div>

            {/* Receipt Items */}
            <div className="space-y-1.5 text-xs border-b border-dashed border-[#EAE9F2] pb-3 mb-3">
              {receiptBill.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span className="text-[#11131E] truncate pr-2">
                    {it.productName} × {it.quantity}
                  </span>
                  <span className="font-semibold text-[#11131E] tabular-nums shrink-0">
                    {formatINR(it.total)}
                  </span>
                </div>
              ))}
            </div>

            {/* Receipt Totals */}
            <div className="space-y-1 text-xs border-b border-dashed border-[#EAE9F2] pb-3 mb-3">
              <div className="flex justify-between text-[#666B7F]">
                <span>Taxes & GST</span>
                <span className="tabular-nums">{formatINR(receiptBill.tax)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-[#11131E]">
                <span>Total Paid ({receiptBill.paymentMethod})</span>
                <span className="text-base text-[#2E8B57] tabular-nums">{formatINR(receiptBill.total)}</span>
              </div>
              {receiptBill.cashTendered && (
                <div className="flex justify-between text-[11px] text-[#666B7F]">
                  <span>Change Given</span>
                  <span className="tabular-nums">{formatINR(receiptBill.changeDue || 0)}</span>
                </div>
              )}
            </div>

            <p className="text-center text-[10.5px] text-[#8A8E9E] italic mb-4">
              {businessProfile.receiptFooterText}
            </p>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2 bg-[#5329D6] hover:bg-[#451EB8] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer size={14} />
                <span>Print Slip</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  alert(`WhatsApp receipt link created for ${receiptBill.customerPhone || 'customer'}!`);
                }}
                className="py-2 bg-[#5329D6] hover:bg-[#451EB8] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Share2 size={14} />
                <span>WhatsApp</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setReceiptBill(null)}
              className="w-full py-2.5 bg-[#5329D6] text-white rounded-xl text-xs font-bold hover:bg-[#451EB8] cursor-pointer shadow-xs"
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
            <div className="w-screen max-w-md bg-white border-l border-[#EAE9F2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200 p-5">
              <div>
                <div className="flex items-center justify-between border-b border-[#EAE9F2] pb-3 mb-4">
                  <div>
                    <h3 className="font-bold text-base text-[#11131E]">
                      Invoice: {selectedBillDetail.billNumber}
                    </h3>
                    <p className="text-xs text-[#666B7F]">{selectedBillDetail.date}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedBillDetail(null)}
                    className="p-1 rounded-lg text-[#666B7F] hover:bg-[#FAF9FF]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#FAF9FF] border border-[#EAE9F2] mb-4 space-y-1 text-xs">
                  <div className="font-semibold text-[#11131E]">
                    Customer: {selectedBillDetail.customerName}
                  </div>
                  <div className="text-[#666B7F]">
                    Billed By: {selectedBillDetail.createdBy}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Badge variant={selectedBillDetail.status === 'Paid' ? 'success' : 'warning'}>
                      {selectedBillDetail.status}
                    </Badge>
                    <span className="text-[#666B7F] font-medium">
                      via {selectedBillDetail.paymentMethod}
                    </span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2 mb-4">
                  <div className="text-xs font-semibold text-[#11131E]">Purchased Items</div>
                  {selectedBillDetail.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl border border-[#EAE9F2] flex justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#11131E]">{it.productName}</div>
                        <div className="text-[#8A8E9E]">
                          Qty: {it.quantity} × {formatINR(it.unitPrice)}
                        </div>
                      </div>
                      <div className="font-bold text-[#11131E] tabular-nums">
                        {formatINR(it.total)}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="bg-[#FAF9FF] p-3 rounded-xl border border-[#EAE9F2] flex justify-between font-bold text-sm text-[#11131E]">
                  <span>Total Amount</span>
                  <span className="text-[#2E8B57] tabular-nums">
                    {formatINR(selectedBillDetail.total)}
                  </span>
                </div>
              </div>

              {/* Actions Footer */}
              <div className="pt-4 border-t border-[#EAE9F2] flex items-center justify-between">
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
                  className="px-4 py-1.5 bg-[#5329D6] !text-white text-xs font-semibold rounded-xl hover:bg-[#451EB8] cursor-pointer ml-auto"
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
