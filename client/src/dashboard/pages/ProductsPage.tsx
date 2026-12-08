import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Upload,
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  MoreVertical,
  Check,
  Edit2,
  Trash2,
  Copy,
  Layers,
  ArrowUpDown,
  X,
  Sparkles,
  Calendar,
  Tag,
  Clock,
  AlertTriangle,
  MapPin,
  Package,
  RefreshCw,
} from 'lucide-react';
import { ProductIcon } from '../components/common/ProductIcon';
import { Badge } from '../components/common/Badge';
import { FilterSelect } from '../components/common/FilterSelect';
import { SearchInput } from '../components/common/SearchInput';
import { BulkImportModal } from '../components/modals/BulkImportModal';
import { Portal } from '../components/common/Portal';
import { TableSkeleton, Skeleton } from '../../components/ui/Feedback';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { formatINR } from '../lib/formatters';
import {
  isPharmacyBusiness,
  isClothingBusiness,
  isForeignCategoryForBusiness,
  getIndustryCategoryPresets,
  getIndustryProductNamePlaceholder,
} from '../../shared/industryConfig';

export const ProductsPage: React.FC = () => {
  const {
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    adjustStock,
    suppliers,
    isLoadingBackend,
    businessProfile,
    syncErrors,
    refreshBackendData,
  } = useApp();

  const isPharmacy = isPharmacyBusiness(businessProfile);
  const industryStr = String((businessProfile as any)?.industry || businessProfile?.businessType || '').toLowerCase();
  const isClothing =
    industryStr.includes('cloth') ||
    industryStr.includes('apparel') ||
    industryStr.includes('fashion') ||
    industryStr.includes('garment') ||
    industryStr.includes('textile');
  const isElectronics =
    industryStr.includes('electron') ||
    industryStr.includes('mobile') ||
    industryStr.includes('gadget') ||
    industryStr.includes('computer');
  const isHardware =
    industryStr.includes('hardw') ||
    industryStr.includes('build') ||
    industryStr.includes('construct') ||
    industryStr.includes('sanitary') ||
    industryStr.includes('paint') ||
    industryStr.includes('pipe') ||
    industryStr.includes('tool');
  const isWholesale =
    industryStr.includes('whole') ||
    industryStr.includes('b2b') ||
    industryStr.includes('distribut');
  const isGrocery =
    industryStr.includes('groc') ||
    industryStr.includes('kirana') ||
    industryStr.includes('supermarket') ||
    industryStr.includes('fmcg') ||
    industryStr.includes('food');

  const getExpiryStatus = (expiryDate?: string) => {
    if (!expiryDate) return null;
    const exp = new Date(expiryDate);
    if (isNaN(exp.getTime())) return null;
    const now = new Date();
    const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return {
        label: `Expired (${Math.abs(diffDays)}d ago)`,
        shortLabel: 'Expired',
        days: diffDays,
        tone: 'danger' as const,
        badgeVariant: 'danger' as const,
      };
    }
    if (diffDays <= 30) {
      return {
        label: `Exp in ${diffDays} days`,
        shortLabel: `${diffDays}d left`,
        days: diffDays,
        tone: 'danger' as const,
        badgeVariant: 'danger' as const,
      };
    }
    if (diffDays <= 90) {
      return {
        label: `Exp in ${diffDays} days`,
        shortLabel: `${diffDays}d left`,
        days: diffDays,
        tone: 'warning' as const,
        badgeVariant: 'warning' as const,
      };
    }
    return {
      label: `Exp: ${exp.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`,
      shortLabel: exp.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }),
      days: diffDays,
      tone: 'neutral' as const,
      badgeVariant: 'neutral' as const,
    };
  };
  const pageTitle = isPharmacy ? 'Medicines' : 'Products';
  const itemNoun = isPharmacy ? 'Medicine' : 'Product';
  const pageSubtitle = isPharmacy
    ? 'Manage your pharmaceutical catalog, stock levels, and batches.'
    : 'Manage your master catalog, stock levels, and pricing.';

  // Filters & State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'In stock' | 'Low' | 'Out'>('All');
  const [sortBy, setSortBy] = useState<'name' | 'price' | 'stock'>('name');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Drawer & Modals
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [adjustStockValue, setAdjustStockValue] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState('Correction');

  const industryPresets = useMemo(() => getIndustryCategoryPresets(businessProfile), [businessProfile]);
  const namePlaceholder = useMemo(() => getIndustryProductNamePlaceholder(businessProfile), [businessProfile]);

  const categories = useMemo(() => {
    // If business is clothing, exclude foreign industry seed categories
    const existing = products
      .map((p) => p.category)
      .filter((cat): cat is string => Boolean(cat) && !isForeignCategoryForBusiness(cat, businessProfile));
    const set = new Set<string>(['All', ...industryPresets, ...existing]);
    return Array.from(set);
  }, [industryPresets, products, businessProfile]);

  const [isCustomCategory, setIsCustomCategory] = useState(false);

  // Form State for Add/Edit
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: industryPresets[0] || (isPharmacy ? 'Medicines' : isClothing ? 'Apparel' : isGrocery ? 'Groceries' : 'General'),
    unit: isPharmacy ? 'strip' : isClothing ? 'pcs' : isGrocery ? 'packet' : 'pcs',
    purchasePrice: 0,
    sellingPrice: 0,
    mrp: 0,
    taxRate: isPharmacy ? 12 : (businessProfile?.defaultGstRate ?? businessProfile?.defaultTaxRate ?? 18),
    stock: 0,
    reorderLevel: businessProfile?.lowStockThreshold ?? 10,
    supplierId: suppliers[0]?.id || '',
    description: '',
    active: true,
    // Industry attributes
    batchNumber: '',
    genericName: '',
    manufacturer: '',
    manufacturingDate: '',
    expiryDate: '',
    brand: '',
    model: '',
    serialNumber: '',
    imei: '',
    warrantyMonths: 12,
    size: '',
    color: '',
    dimensions: '',
    material: '',
    weight: 0,
    wholesalePrice: 0,
    wholesaleMinQuantity: 10,
    dealerPrice: 0,
    warehouse: '',
    rackLocation: '',
  });

  // Filtering
  const filteredProducts = products
    .filter((p) => {
      // Exclude foreign industry items in clothing store view
      if (isForeignCategoryForBusiness(p.category, businessProfile)) {
        return false;
      }
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.includes(q);
      const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
      let matchesStatus = true;
      if (statusFilter === 'In stock') matchesStatus = p.stock > p.reorderLevel;
      if (statusFilter === 'Low') matchesStatus = p.stock > 0 && p.stock <= p.reorderLevel;
      if (statusFilter === 'Out') matchesStatus = p.stock === 0;

      return matchesSearch && matchesCategory && matchesStatus;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'price') return b.sellingPrice - a.sellingPrice;
      if (sortBy === 'stock') return b.stock - a.stock;
      return 0;
    });

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, statusFilter, sortBy, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, currentPage, pageSize]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setIsCustomCategory(false);
    setFormData({
      name: '',
      sku: '',
      barcode: '',
      category: industryPresets[0] || (isPharmacy ? 'Medicines' : isClothing ? 'Apparel' : isGrocery ? 'Groceries' : 'General'),
      unit: isPharmacy ? 'strip' : isClothing ? 'pcs' : isGrocery ? 'packet' : 'pcs',
      purchasePrice: 0,
      sellingPrice: 0,
      mrp: 0,
      taxRate: isPharmacy ? 12 : (businessProfile?.defaultGstRate ?? businessProfile?.defaultTaxRate ?? 18),
      stock: 0,
      reorderLevel: businessProfile?.lowStockThreshold ?? 10,
      supplierId: suppliers[0]?.id || '',
      description: '',
      active: true,
      batchNumber: isPharmacy ? `B${new Date().getFullYear()}${String(Math.floor(100 + Math.random() * 900))}` : '',
      genericName: '',
      manufacturer: '',
      manufacturingDate: '',
      expiryDate: '',
      brand: '',
      model: '',
      serialNumber: '',
      imei: '',
      warrantyMonths: 12,
      size: '',
      color: '',
      dimensions: '',
      material: '',
      weight: 0,
      wholesalePrice: 0,
      wholesaleMinQuantity: 10,
      dealerPrice: 0,
      warehouse: '',
      rackLocation: '',
    });
    setIsAddDrawerOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    const isStandard = categories.filter((c) => c !== 'All').includes(p.category);
    setIsCustomCategory(!isStandard && Boolean(p.category));
    setFormData({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      unit: p.unit,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      mrp: p.mrp ?? p.sellingPrice,
      taxRate: p.taxRate,
      stock: p.stock,
      reorderLevel: p.reorderLevel,
      supplierId: p.supplierId,
      description: p.description || '',
      active: p.active,
      batchNumber: p.batchNumber || '',
      genericName: p.genericName || '',
      manufacturer: p.manufacturer || '',
      manufacturingDate: p.manufacturingDate ? p.manufacturingDate.slice(0, 10) : '',
      expiryDate: p.expiryDate ? p.expiryDate.slice(0, 10) : '',
      brand: p.brand || '',
      model: p.model || '',
      serialNumber: p.serialNumber || '',
      imei: p.imei || '',
      warrantyMonths: p.warrantyMonths ?? 12,
      size: p.size || '',
      color: p.color || '',
      dimensions: p.dimensions || '',
      material: p.material || '',
      weight: p.weight ?? 0,
      wholesalePrice: p.wholesalePrice ?? 0,
      wholesaleMinQuantity: p.wholesaleMinQuantity ?? 10,
      dealerPrice: p.dealerPrice ?? 0,
      warehouse: p.warehouse || '',
      rackLocation: p.rackLocation || '',
    });
    setIsAddDrawerOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const sup = suppliers.find((s) => s.id === formData.supplierId);
    if (editingProduct) {
      updateProduct(editingProduct.id, {
        ...formData,
        supplierName: sup?.name,
      });
    } else {
      addProduct({
        ...formData,
        supplierName: sup?.name,
      });
    }
    setIsAddDrawerOpen(false);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150 pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-[22px] sm:text-[26px] lg:text-[28px] font-bold text-[#11131E] tracking-[-0.02em] leading-tight">
            {pageTitle}
          </h1>
          <p className="text-[13px] sm:text-[13.5px] text-[#666B7F] mt-1">
            {pageSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center sm:gap-2.5 py-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] bg-white border border-[#EAE8F3] hover:border-[#C9BFF2] hover:bg-[#FAF9FF] text-[#181A25] text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
          >
            <Upload size={15} className="text-[#4E5266]" aria-hidden="true" />
            <span>Bulk Import</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-[10px] bg-[#5329D6] hover:bg-[#451EB8] text-white text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] focus-visible:ring-offset-2"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Add {itemNoun}</span>
          </button>
        </div>
      </div>

      {/* Mobile Toolbar (Visible on mobile only < md) */}
      <div className="md:hidden bg-white rounded-[16px] p-3 border border-[#EAE9F2] flex flex-col gap-2.5">
        {/* Row 1: Search Bar + Grid/Table View Toggle */}
        <div className="flex items-center gap-2">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by name, SKU, or barcode..."
            ariaLabel="Search products"
            className="flex-1"
          />

          {/* View Toggle */}
          <div className="flex items-center bg-[#F6F4FF] p-1 rounded-[10px] border border-[#EAE4FA] shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${viewMode === 'table'
                  ? 'bg-white text-[#5329D6] shadow-2xs font-semibold'
                  : 'text-[#4E5266] hover:text-[#11131E]'
                }`}
              title="Table view"
              aria-label="Table view"
              aria-pressed={viewMode === 'table'}
            >
              <List size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${viewMode === 'grid'
                  ? 'bg-white text-[#5329D6] shadow-2xs font-semibold'
                  : 'text-[#4E5266] hover:text-[#11131E]'
                }`}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
            >
              <LayoutGrid size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Row 2: Category Dropdown + Status Dropdown */}
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
          <FilterSelect
            value={selectedCategory}
            onChange={setSelectedCategory}
            options={categories.map((c) => ({ value: c, label: c === 'All' ? 'All Categories' : c }))}
            icon={<Tag size={13} />}
            ariaLabel="Filter by category"
          />

          <FilterSelect
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as any)}
            options={[
              { value: 'All', label: 'All Statuses' },
              { value: 'In stock', label: 'In stock' },
              { value: 'Low', label: 'Low stock' },
              { value: 'Out', label: 'Out of stock' },
            ]}
            icon={<SlidersHorizontal size={13} />}
            ariaLabel="Filter by stock status"
            align="right"
          />
        </div>

        {/* Row 3: Sort Dropdown */}
        <FilterSelect
          value={sortBy}
          onChange={(v) => setSortBy(v as any)}
          options={[
            { value: 'name', label: 'Sort: Name (A–Z)' },
            { value: 'price', label: 'Sort: Price (High to Low)' },
            { value: 'stock', label: 'Sort: Stock Level' },
          ]}
          icon={<ArrowUpDown size={13} />}
          ariaLabel="Sort products"
        />
      </div>

      {/* Desktop Toolbar (Visible on desktop >= md) */}
      <div className="hidden md:flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white rounded-[16px] p-3.5 border border-[#EAE9F2]">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          {/* Search */}
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by name, SKU, or barcode..."
            ariaLabel="Search products"
            className="w-full xl:flex-1 xl:max-w-md xl:min-w-[240px]"
          />

          {/* Category Dropdown */}
          <FilterSelect
            value={selectedCategory}
            onChange={setSelectedCategory}
            options={categories.map((c) => ({ value: c, label: c === 'All' ? 'All Categories' : c }))}
            icon={<Tag size={13} />}
            ariaLabel="Filter by category"
            className="min-w-[150px]"
          />

          {/* Stock Status Dropdown */}
          <FilterSelect
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as any)}
            options={[
              { value: 'All', label: 'All Statuses' },
              { value: 'In stock', label: 'In stock' },
              { value: 'Low', label: 'Low stock' },
              { value: 'Out', label: 'Out of stock' },
            ]}
            icon={<SlidersHorizontal size={13} />}
            ariaLabel="Filter by stock status"
            className="min-w-[135px]"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Sort */}
          <FilterSelect
            value={sortBy}
            onChange={(v) => setSortBy(v as any)}
            options={[
              { value: 'name', label: 'Sort: Name' },
              { value: 'price', label: 'Sort: Price (High to Low)' },
              { value: 'stock', label: 'Sort: Stock' },
            ]}
            icon={<ArrowUpDown size={13} />}
            ariaLabel="Sort products"
            align="right"
            className="min-w-[155px]"
          />

          {/* View Toggle */}
          <div className="flex items-center bg-[#F6F4FF] p-1 rounded-[10px] border border-[#EAE4FA]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${viewMode === 'table' ? 'bg-white text-[#5329D6] shadow-2xs' : 'text-[#4E5266] hover:text-[#11131E]'
                }`}
              title="Table view"
              aria-label="Table view"
              aria-pressed={viewMode === 'table'}
            >
              <List size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${viewMode === 'grid' ? 'bg-white text-[#5329D6] shadow-2xs' : 'text-[#4E5266] hover:text-[#11131E]'
                }`}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
            >
              <LayoutGrid size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Products Content: Table or Grid */}
      {isLoadingBackend && products.length === 0 ? (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" role="status" aria-busy="true">
            <span className="sr-only">Loading products catalog...</span>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl p-4 border border-[#E5EAF2] shadow-2xs space-y-3">
                <div className="flex items-center justify-between">
                  <Skeleton width={36} height={36} borderRadius={10} />
                  <Skeleton width={70} height={20} borderRadius={12} />
                </div>
                <Skeleton width="80%" height={16} borderRadius={4} />
                <Skeleton width="50%" height={12} borderRadius={4} />
                <div className="pt-2 border-t border-[#E5EAF2] flex justify-between">
                  <Skeleton width={60} height={16} borderRadius={4} />
                  <Skeleton width={50} height={16} borderRadius={4} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <TableSkeleton
            columns={[
              { title: 'Product', width: '30%' },
              { title: 'Category', width: '15%' },
              { title: 'Purchase', width: '12%', align: 'right' },
              { title: 'Selling', width: '12%', align: 'right' },
              { title: 'Stock Level', width: '15%' },
              { title: 'Status', width: '10%', align: 'center' },
              { title: 'Actions', width: '6%', align: 'right' },
            ]}
            rows={7}
          />
        )
      ) : filteredProducts.length === 0 ? (
        products.length === 0 && syncErrors?.products ? (
          <div className="rounded-2xl p-12 text-center border border-[#FECACA] bg-[#FEF2F2]/60 flex flex-col items-center justify-center shadow-2xs">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mb-3">
              <AlertTriangle size={22} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-[#0B0F1A] text-center w-full">
              Failed to load product catalog
            </h3>
            <p className="text-xs text-[#4C5564] mt-1.5 max-w-md text-center mx-auto leading-relaxed w-full">
              {syncErrors.products}. Please check your connection and retry.
            </p>
            <button
              type="button"
              onClick={() => refreshBackendData()}
              className="mt-4 px-5 py-2.5 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#3B82F6] hover:bg-[#2563EB] text-white text-[13px] font-semibold transition-all cursor-pointer shadow-xs inline-flex items-center justify-center gap-1.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry Loading Products</span>
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center border border-[#E5EAF2] flex flex-col items-center justify-center shadow-2xs">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#3B82F6] flex items-center justify-center mb-3">
              <Package size={22} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-[#0B0F1A] text-center w-full">
              No products found in catalog
            </h3>
            <p className="text-xs text-[#4C5564] mt-1.5 max-w-md text-center mx-auto leading-relaxed w-full">
              Your inventory catalog is currently empty. Add your first {itemNoun.toLowerCase()} to get started.
            </p>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="mt-4 px-5 py-2.5 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#3B82F6] hover:bg-[#2563EB] text-white text-[13px] font-semibold transition-all cursor-pointer shadow-xs inline-flex items-center justify-center gap-1.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              <Plus size={15} strokeWidth={2.5} aria-hidden="true" />
              <span>Add First {itemNoun}</span>
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-12 text-center border border-[#E5EAF2] flex flex-col items-center justify-center shadow-2xs">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#3B82F6] flex items-center justify-center mb-3">
              <Search size={22} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-[#0B0F1A] text-center w-full">
              No products match your search
            </h3>
            <p className="text-xs text-[#4C5564] mt-1.5 max-w-md text-center mx-auto leading-relaxed w-full">
              Try adjusting your query, category filter, or stock level criteria.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setStatusFilter('All');
              }}
              className="mt-4 px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full bg-white hover:bg-[#F8FAFC] text-[#0B0F1A] text-xs font-semibold transition-all cursor-pointer border border-[#E5EAF2] hover:border-[#BFDBFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            >
              Clear All Filters
            </button>
          </div>
        )
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-[16px] border border-[#EAE9F2] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="sticky top-0 z-10 bg-[#FAF9FE] border-b border-[#EFEFF6] text-[#666B7F] text-[12px] font-semibold">
                <tr>
                  <th className="py-3 px-4">{isPharmacy ? 'Medicine & Generic' : 'Product'}</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Purchase</th>
                  <th className="py-3 px-4 pr-6 text-right">Selling / MRP</th>
                  <th className="py-3 px-4">Stock Level</th>
                  {(isPharmacy || isGrocery || paginatedProducts.some((p) => p.batchNumber || p.expiryDate)) && (
                    <th className="py-3 px-4">Batch &amp; Expiry</th>
                  )}
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F1F8]">
                {paginatedProducts.map((p) => {
                  const isLow = p.stock > 0 && p.stock <= p.reorderLevel;
                  const isOut = p.stock === 0;
                  const statusVariant = isOut ? 'danger' : isLow ? 'warning' : 'success';
                  const statusText = isOut ? 'Out of stock' : isLow ? 'Low stock' : 'In stock';

                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-[#FAF9FF] transition-colors group cursor-pointer"
                      onClick={() => setViewingProduct(p)}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <ProductIcon name={p.name} type={p.iconType} />
                          <div className="min-w-0">
                            <div className="font-semibold text-[#11131E] text-[13.5px] group-hover:text-[#5329D6] transition-colors">
                              {p.name}
                            </div>
                            {p.genericName && (
                              <div className="text-[11.5px] text-[#5329D6] font-medium flex items-center gap-1 mt-0.5">
                                <span>{p.genericName}</span>
                                {p.manufacturer && <span className="text-[#666B7F]">· {p.manufacturer}</span>}
                              </div>
                            )}
                            {!p.genericName && p.brand && (
                              <div className="text-[11.5px] text-[#666B7F] mt-0.5">
                                {p.brand} {p.size ? `· Size: ${p.size}` : ''} {p.color ? `· ${p.color}` : ''}
                              </div>
                            )}
                            {!p.genericName && !p.brand && p.sku && (
                              <div className="text-[11.5px] text-[#666B7F] tabular-nums mt-0.5">
                                SKU: {p.sku}
                              </div>
                            )}
                            {p.rackLocation && (
                              <div className="text-[10.5px] text-[#666B7F] flex items-center gap-1 mt-0.5">
                                <MapPin size={10} className="text-[#B45309]" aria-hidden="true" /> {p.rackLocation}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-[7px] text-[12px] font-medium bg-[#F6F5FB] text-[#4E5266] border border-[#EAE8F4]">
                          {p.category}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right text-[13.5px] text-[#4E5266] tabular-nums">
                        {formatINR(p.purchasePrice)}
                      </td>

                      <td className="py-3.5 px-4 pr-6 text-right tabular-nums">
                        <div className="font-bold text-[#11131E] text-[13.5px]">
                          {formatINR(p.sellingPrice)}
                        </div>
                        {typeof p.mrp === 'number' && p.mrp > 0 && (
                          <div className="text-[11px] text-[#666B7F] mt-0.5">
                            <span className="line-through">MRP {formatINR(p.mrp)}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-0.5 leading-tight">
                          <span
                            className={`font-bold text-[13.5px] tabular-nums whitespace-nowrap ${isOut
                                ? 'text-[#C53030]'
                                : isLow
                                  ? 'text-[#B45309]'
                                  : 'text-[#15803D]'
                              }`}
                          >
                            {p.stock} <span className="text-[12px] font-normal opacity-80">{p.unit}</span>
                          </span>
                          <span className="text-[11.5px] text-[#666B7F] tabular-nums whitespace-nowrap">
                            Min {p.reorderLevel}
                          </span>
                        </div>
                      </td>

                      {(isPharmacy || isGrocery || paginatedProducts.some((prod) => prod.batchNumber || prod.expiryDate)) && (
                        <td className="py-3 px-3">
                          {(() => {
                            const expStatus = getExpiryStatus(p.expiryDate);
                            return (
                              <div className="space-y-1">
                                {p.batchNumber && (
                                  <span className="inline-block text-[10px] font-mono font-medium px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E5EAF2] text-[#4C5564]">
                                    {p.batchNumber}
                                  </span>
                                )}
                                {expStatus ? (
                                  <div>
                                    <Badge variant={expStatus.badgeVariant}>{expStatus.shortLabel}</Badge>
                                  </div>
                                ) : null}
                                {!p.batchNumber && !expStatus && (
                                  <span className="text-[11px] text-[#64748B]">—</span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                      )}
                      <td className="py-3 px-3 text-center">
                        <Badge variant={statusVariant}>{statusText}</Badge>
                      </td>

                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustingProduct(p);
                              setAdjustStockValue(p.stock);
                            }}
                            className="p-1.5 rounded-lg text-[#666B7F] hover:text-[#5329D6] hover:bg-[#F3F0FF] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
                            title="Adjust Stock"
                            aria-label={`Adjust stock for ${p.name}`}
                          >
                            <Layers size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            className="p-1.5 rounded-lg text-[#666B7F] hover:text-[#5329D6] hover:bg-[#F3F0FF] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
                            title="Edit"
                            aria-label={`Edit ${p.name}`}
                          >
                            <Edit2 size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Delete ${p.name}?`)) deleteProduct(p.id);
                            }}
                            className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]"
                            title="Delete"
                            aria-label={`Delete ${p.name}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* Pagination Footer */}
          <div className="p-3.5 border-t border-[#EAE9F2] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#666B7F] bg-[#FAF9FF]">
            <div className="flex items-center gap-4">
              <span>
                Showing{' '}
                <strong className="text-[#0B0F1A]">
                  {filteredProducts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
                </strong>{' '}
                to{' '}
                <strong className="text-[#0B0F1A]">
                  {Math.min(currentPage * pageSize, filteredProducts.length)}
                </strong>{' '}
                of <strong className="text-[#0B0F1A]">{filteredProducts.length}</strong> {isPharmacy ? 'medicines' : 'products'}
              </span>

              <div className="flex items-center gap-1.5 pl-2 border-l border-[#EAE9F2]">
                <span className="text-[#666B7F]">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  aria-label="Rows per page"
                  className="!min-h-[28px] h-7 px-2 py-0.5 rounded-lg border border-[#EAE9F2] bg-white text-xs font-semibold text-[#11131E] outline-none cursor-pointer focus:border-[#5329D6] focus:ring-2 focus:ring-[#5329D6]/15"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-[10px] bg-white border border-[#EAE8F3] hover:border-[#C9BFF2] hover:bg-[#FAF9FF] text-xs font-semibold text-[#181A25] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
                >
                  Previous
                </button>

                <div className="flex items-center gap-1 px-1">
                  {Array.from({ length: totalPages }).map((_, idx) => {
                    const pageNum = idx + 1;
                    if (
                      pageNum === 1 ||
                      pageNum === totalPages ||
                      (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                    ) {
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setCurrentPage(pageNum)}
                          className={`w-7 h-7 rounded-[8px] text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6] ${currentPage === pageNum
                              ? 'bg-[#5329D6] text-white'
                              : 'text-[#4E5266] hover:bg-[#F3F0FF] hover:text-[#5329D6]'
                            }`}
                        >
                          {pageNum}
                        </button>
                      );
                    }
                    if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                      return (
                        <span key={pageNum} className="text-[#666B7F] px-0.5 text-xs">
                          …
                        </span>
                      );
                    }
                    return null;
                  })}
                </div>

                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-[10px] bg-white border border-[#EAE8F3] hover:border-[#C9BFF2] hover:bg-[#FAF9FF] text-xs font-semibold text-[#181A25] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5329D6]"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Grid View */
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {paginatedProducts.map((p) => {
              const isLow = p.stock > 0 && p.stock <= p.reorderLevel;
              const isOut = p.stock === 0;
              const statusVariant = isOut ? 'danger' : isLow ? 'warning' : 'success';
              const statusText = isOut ? 'Out of stock' : isLow ? 'Low stock' : 'In stock';

              return (
                <div
                  key={p.id}
                  onClick={() => setViewingProduct(p)}
                  className="bg-white rounded-2xl p-4 border border-[#E5EAF2] hover:border-[#BFDBFE] hover:shadow-md transition-all cursor-pointer group shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between mb-3">
                      <ProductIcon name={p.name} type={p.iconType} className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#3B82F6] flex items-center justify-center border border-[#DBEAFE]" size={20} />
                      <Badge variant={statusVariant}>{statusText}</Badge>
                    </div>
                    <h4 className="font-semibold text-sm text-[#0B0F1A] group-hover:text-[#3B82F6] transition-colors line-clamp-1">
                      {p.name}
                    </h4>
                    {p.genericName && (
                      <p className="text-[11px] text-[#3B82F6] font-medium line-clamp-1 mt-0.5">
                        {p.genericName}
                      </p>
                    )}
                    {!p.genericName && p.brand && (
                      <p className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                        {p.brand} {p.size ? `(${p.size})` : ''}
                      </p>
                    )}
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      SKU: {p.sku} · {p.category}
                    </p>
                    {(p.batchNumber || p.expiryDate) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {p.batchNumber && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E5EAF2] text-[#4C5564]">
                            {p.batchNumber}
                          </span>
                        )}
                        {(() => {
                          const expStatus = getExpiryStatus(p.expiryDate);
                          return expStatus ? (
                            <Badge variant={expStatus.badgeVariant}>{expStatus.shortLabel}</Badge>
                          ) : null;
                        })()}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#E5EAF2] flex items-center justify-between">
                    <div>
                      <div className="text-[10px] text-[#64748B]">Selling Price</div>
                      <div className="font-bold text-sm text-[#0B0F1A] tabular-nums">
                        {formatINR(p.sellingPrice)}
                      </div>
                      {typeof p.mrp === 'number' && p.mrp > 0 && (
                        <div className="text-[10px] text-[#64748B] line-through">
                          MRP {formatINR(p.mrp)}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-[#64748B]">Stock</div>
                      <div className="font-semibold text-xs text-[#0B0F1A] tabular-nums">
                        {p.stock} {p.unit}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="bg-white rounded-2xl border border-[#E5EAF2] shadow-2xs overflow-hidden">
            {/* Pagination Footer */}
            <div className="p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4C5564] bg-[#F8FAFC]">
              <div className="flex items-center gap-4">
                <span>
                  Showing{' '}
                  <strong className="text-[#0B0F1A]">
                    {filteredProducts.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
                  </strong>{' '}
                  to{' '}
                  <strong className="text-[#0B0F1A]">
                    {Math.min(currentPage * pageSize, filteredProducts.length)}
                  </strong>{' '}
                  of <strong className="text-[#0B0F1A]">{filteredProducts.length}</strong> {isPharmacy ? 'medicines' : 'products'}
                </span>

                <div className="flex items-center gap-1.5 pl-2 border-l border-[#E5EAF2]">
                  <span className="text-[#4C5564]">Rows:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    aria-label="Rows per page"
                    className="px-2 py-1 rounded-lg border border-[#E5EAF2] bg-white text-xs font-semibold text-[#0B0F1A] outline-none cursor-pointer focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-full bg-white border border-[#E5EAF2] hover:border-[#BFDBFE] hover:bg-[#F8FAFC] text-xs font-semibold text-[#0B0F1A] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                  >
                    Previous
                  </button>

                  <div className="flex items-center gap-1 px-1">
                    {Array.from({ length: totalPages }).map((_, idx) => {
                      const pageNum = idx + 1;
                      if (
                        pageNum === 1 ||
                        pageNum === totalPages ||
                        (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                      ) {
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setCurrentPage(pageNum)}
                            className={`w-7 h-7 rounded-full text-xs font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] ${currentPage === pageNum
                                ? 'bg-[#3B82F6] text-white shadow-2xs'
                                : 'text-[#4C5564] hover:bg-[#EFF6FF] hover:text-[#3B82F6]'
                              }`}
                          >
                            {pageNum}
                          </button>
                        );
                      }
                      if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                        return (
                          <span key={pageNum} className="text-[#64748B] px-0.5 text-xs">
                            …
                          </span>
                        );
                      }
                      return null;
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-full bg-white border border-[#E5EAF2] hover:border-[#BFDBFE] hover:bg-[#F8FAFC] text-xs font-semibold text-[#0B0F1A] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                  >
                    Next
                  </button>
                </div>
              )}
            </div></div>
        </div>
      )}

      {/* Add / Edit Product Right Drawer (480px) */}
      {isAddDrawerOpen && (
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-drawer-title"
            className="fixed inset-0 z-50 overflow-hidden"
          >
            <div
              className="fixed inset-0 bg-[#0B0F1A]/40 backdrop-blur-xs transition-opacity"
              onClick={() => setIsAddDrawerOpen(false)}
            />
            <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
              <div className="w-screen max-w-lg bg-white border-l border-[#E5EAF2] shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-200">
                <div className="p-5 border-b border-[#E5EAF2] flex items-center justify-between bg-[#F8FAFC]">
                  <div>
                    <h3 id="product-drawer-title" className="text-base font-semibold text-[#0B0F1A]">
                      {editingProduct ? `Edit ${itemNoun}` : `Add New ${itemNoun}`}
                    </h3>
                    <p className="text-xs text-[#4C5564]">
                      Enter master product specifications and stock thresholds.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddDrawerOpen(false)}
                    aria-label="Close product drawer"
                    className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0B0F1A] hover:bg-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>

                {/* Form Body */}
                <form id="product-form" onSubmit={handleSaveProduct} className="flex-1 overflow-y-auto p-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                      {itemNoun} Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder={namePlaceholder}
                      className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1 flex items-center justify-between">
                        <span>SKU *</span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
                            })
                          }
                          className="text-[10px] text-[#3B82F6] hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Sparkles size={11} aria-hidden="true" /> Auto
                        </button>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.sku}
                        onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        Barcode
                      </label>
                      <input
                        type="text"
                        value={formData.barcode}
                        onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                        placeholder="89012345..."
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        Category
                      </label>
                      <select
                        value={isCustomCategory ? '__custom__' : formData.category}
                        onChange={(e) => {
                          if (e.target.value === '__custom__') {
                            setIsCustomCategory(true);
                            setFormData({ ...formData, category: '' });
                          } else {
                            setIsCustomCategory(false);
                            setFormData({ ...formData, category: e.target.value });
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] bg-white outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
                      >
                        {categories.filter((c) => c !== 'All').map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                        <option value="__custom__">+ Enter Custom Category...</option>
                      </select>
                      {isCustomCategory && (
                        <div className="flex items-center gap-1.5 mt-2">
                          <input
                            type="text"
                            placeholder="Type custom category..."
                            value={formData.category}
                            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                            className="flex-1 px-3 py-1.5 rounded-xl border border-[#3B82F6] text-xs bg-[#EFF6FF]/40 text-[#0B0F1A] outline-none"
                            autoFocus
                            required
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setIsCustomCategory(false);
                              setFormData({ ...formData, category: industryPresets[0] || 'General' });
                            }}
                            className="px-2 py-1.5 text-xs text-[#64748B] hover:text-[#0B0F1A] rounded-lg hover:bg-[#F8FAFC]"
                            title="Cancel custom category"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        Unit of Measure
                      </label>
                      <select
                        value={formData.unit}
                        onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] bg-white outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
                      >
                        <option value="pcs">Pieces (pcs)</option>
                        <option value="strip">Strip</option>
                        <option value="bottle">Bottle</option>
                        <option value="pair">Pair</option>
                        <option value="box">Box</option>
                        <option value="kg">Kilogram (kg)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        Purchase Cost (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={formData.purchasePrice}
                        onChange={(e) =>
                          setFormData({ ...formData, purchasePrice: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        Selling Price (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={formData.sellingPrice}
                        onChange={(e) =>
                          setFormData({ ...formData, sellingPrice: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none tabular-nums font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        MRP (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formData.mrp}
                        onChange={(e) =>
                          setFormData({ ...formData, mrp: parseFloat(e.target.value) || 0 })
                        }
                        placeholder="Max Retail Price"
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Industry-Specific Dynamic Attribute Sections */}
                  {isPharmacy && (
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2] space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B0F1A]">
                        <span>💊 Pharmacy & Drug Compliance</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Generic Name / Molecule
                          </label>
                          <input
                            type="text"
                            value={formData.genericName}
                            onChange={(e) => setFormData({ ...formData, genericName: e.target.value })}
                            placeholder="e.g. Paracetamol 500mg"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Manufacturer / Brand
                          </label>
                          <input
                            type="text"
                            value={formData.manufacturer}
                            onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                            placeholder="e.g. Cipla, Sun Pharma"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                          Batch Number
                        </label>
                        <input
                          type="text"
                          value={formData.batchNumber}
                          onChange={(e) => setFormData({ ...formData, batchNumber: e.target.value })}
                          placeholder="e.g. BATCH-2024-08"
                          className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none font-mono"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Mfg Date
                          </label>
                          <input
                            type="date"
                            value={formData.manufacturingDate}
                            onChange={(e) => setFormData({ ...formData, manufacturingDate: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#DC2626] mb-1">
                            Expiry Date *
                          </label>
                          <input
                            type="date"
                            value={formData.expiryDate}
                            onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none font-medium"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {isClothing && (
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2] space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B0F1A]">
                        <span>👗 Apparel & Variant Attributes</span>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Brand
                          </label>
                          <input
                            type="text"
                            value={formData.brand}
                            onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                            placeholder="e.g. Zara"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Size
                          </label>
                          <input
                            type="text"
                            value={formData.size}
                            onChange={(e) => setFormData({ ...formData, size: e.target.value })}
                            placeholder="S, M, L, XL, 32"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Color
                          </label>
                          <input
                            type="text"
                            value={formData.color}
                            onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                            placeholder="Navy Blue"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {isElectronics && (
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2] space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B0F1A]">
                        <span>📱 Device & Serial Tracking</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Brand & Model
                          </label>
                          <input
                            type="text"
                            value={formData.model}
                            onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                            placeholder="e.g. iPhone 15 / Galaxy S24"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Warranty (Months)
                          </label>
                          <input
                            type="number"
                            value={formData.warrantyMonths}
                            onChange={(e) => setFormData({ ...formData, warrantyMonths: parseInt(e.target.value) || 0 })}
                            placeholder="12"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Serial Number
                          </label>
                          <input
                            type="text"
                            value={formData.serialNumber}
                            onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
                            placeholder="SN-..."
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            IMEI (15 digits)
                          </label>
                          <input
                            type="text"
                            value={formData.imei}
                            onChange={(e) => setFormData({ ...formData, imei: e.target.value })}
                            placeholder="354890123456789"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {isHardware && (
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2] space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B0F1A]">
                        <span>🔧 Yard & Location Storage</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Warehouse
                          </label>
                          <input
                            type="text"
                            value={formData.warehouse}
                            onChange={(e) => setFormData({ ...formData, warehouse: e.target.value })}
                            placeholder="Main Yard / Godown 1"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Rack / Bin Location
                          </label>
                          <input
                            type="text"
                            value={formData.rackLocation}
                            onChange={(e) => setFormData({ ...formData, rackLocation: e.target.value })}
                            placeholder="Aisle 3, Rack B-12"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Wholesale Price (₹)
                          </label>
                          <input
                            type="number"
                            value={formData.wholesalePrice}
                            onChange={(e) => setFormData({ ...formData, wholesalePrice: parseFloat(e.target.value) || 0 })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Dealer Price (₹)
                          </label>
                          <input
                            type="number"
                            value={formData.dealerPrice}
                            onChange={(e) => setFormData({ ...formData, dealerPrice: parseFloat(e.target.value) || 0 })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {isWholesale && !isHardware && (
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2] space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B0F1A]">
                        <span>📦 B2B Wholesale Tiers</span>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Wholesale Price (₹)
                          </label>
                          <input
                            type="number"
                            value={formData.wholesalePrice}
                            onChange={(e) => setFormData({ ...formData, wholesalePrice: parseFloat(e.target.value) || 0 })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Min Order Qty (MOQ)
                          </label>
                          <input
                            type="number"
                            value={formData.wholesaleMinQuantity}
                            onChange={(e) => setFormData({ ...formData, wholesaleMinQuantity: parseInt(e.target.value) || 1 })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Dealer Price (₹)
                          </label>
                          <input
                            type="number"
                            value={formData.dealerPrice}
                            onChange={(e) => setFormData({ ...formData, dealerPrice: parseFloat(e.target.value) || 0 })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {isGrocery && !isPharmacy && (
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2] space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B0F1A]">
                        <span>🛒 Grocery Shelf-life</span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B0F1A] mb-1">
                            Weight / Volume (kg / L)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={formData.weight}
                            onChange={(e) => setFormData({ ...formData, weight: parseFloat(e.target.value) || 0 })}
                            placeholder="e.g. 1.0"
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#DC2626] mb-1">
                            Expiry Date
                          </label>
                          <input
                            type="date"
                            value={formData.expiryDate}
                            onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs bg-white focus:border-[#3B82F6] outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        Opening / Current Stock
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formData.stock}
                        onChange={(e) =>
                          setFormData({ ...formData, stock: parseInt(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                        Low-stock Alert Level
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={formData.reorderLevel}
                        onChange={(e) =>
                          setFormData({ ...formData, reorderLevel: parseInt(e.target.value) || 1 })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                      Primary Supplier
                    </label>
                    <select
                      value={formData.supplierId}
                      onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] bg-white outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
                    >
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.contactPerson})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                      Description & Notes
                    </label>
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Product details, batch handling, specifications..."
                      className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15 outline-none resize-none"
                    />
                  </div>
                </form>

                {/* Sticky Footer */}
                <div className="p-4 bg-[#F8FAFC] border-t border-[#E5EAF2] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsAddDrawerOpen(false)}
                    className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full text-xs font-semibold bg-white border border-[#E5EAF2] hover:border-[#BFDBFE] text-[#0B0F1A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="product-form"
                    className="px-5 py-2 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] focus-visible:ring-offset-2"
                  >
                    {editingProduct ? 'Save Changes' : 'Create Product'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* Stock Adjust Modal */}
      {adjustingProduct && (
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="adjust-stock-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0F1A]/40 backdrop-blur-xs"
          >
            <div className="bg-white rounded-2xl max-w-md w-full border border-[#E5EAF2] shadow-2xl p-5 animate-in zoom-in-95 duration-150">
              <h3 id="adjust-stock-title" className="text-base font-semibold text-[#0B0F1A] mb-1">
                Adjust Stock: {adjustingProduct.name}
              </h3>
              <p className="text-xs text-[#4C5564] mb-4">
                Current stock on hand: <span className="font-bold text-[#0B0F1A]">{adjustingProduct.stock} {adjustingProduct.unit}</span>
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                    New Physical Count
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={adjustStockValue}
                    onChange={(e) => setAdjustStockValue(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-sm font-bold text-[#0B0F1A] tabular-nums outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
                  />
                  <div className="text-[11px] mt-1 text-[#4C5564]">
                    Variance:{' '}
                    <span
                      className={`font-semibold ${adjustStockValue - adjustingProduct.stock >= 0
                        ? 'text-[#15803D]'
                        : 'text-[#DC2626]'
                        }`}
                    >
                      {adjustStockValue - adjustingProduct.stock >= 0 ? '+' : ''}
                      {adjustStockValue - adjustingProduct.stock} {adjustingProduct.unit}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0B0F1A] mb-1">
                    Reason for Adjustment
                  </label>
                  <select
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5EAF2] text-xs text-[#0B0F1A] bg-white outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/15"
                  >
                    <option value="Correction">Physical Count Correction</option>
                    <option value="Damage">Damaged Goods</option>
                    <option value="Theft/Loss">Theft / Unaccounted Loss</option>
                    <option value="Gift/Sample">Customer Sample / Gift</option>
                    <option value="Internal Use">Internal Store Use</option>
                  </select>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustingProduct(null)}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full text-xs font-semibold bg-white border border-[#E5EAF2] hover:border-[#BFDBFE] text-[#0B0F1A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    adjustStock(adjustingProduct.id, adjustStockValue, adjustReason);
                    setAdjustingProduct(null);
                  }}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#3B82F6] text-white text-xs font-semibold hover:bg-[#2563EB] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  Apply Adjustment
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* Product Detail Modal */}
      {viewingProduct && (
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-detail-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0F1A]/40 backdrop-blur-xs"
          >
            <div className="bg-white rounded-3xl max-w-2xl w-full border border-[#E5EAF2] shadow-2xl p-6 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between border-b border-[#E5EAF2] pb-4 mb-4">
                <div className="flex items-center gap-3">
                  <ProductIcon name={viewingProduct.name} type={viewingProduct.iconType} className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#3B82F6] flex items-center justify-center border border-[#DBEAFE]" size={24} />
                  <div>
                    <h3 id="product-detail-title" className="text-lg font-bold text-[#0B0F1A]">{viewingProduct.name}</h3>
                    <div className="text-xs text-[#4C5564]">
                      SKU: {viewingProduct.sku} · Barcode: {viewingProduct.barcode}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingProduct(null)}
                  aria-label="Close product details"
                  className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#0B0F1A] hover:bg-[#F8FAFC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2]">
                  <div className="text-[11px] text-[#4C5564]">Current Stock</div>
                  <div className="text-xl font-bold text-[#0B0F1A] tabular-nums mt-0.5">
                    {viewingProduct.stock} {viewingProduct.unit}
                  </div>
                  <div className="text-[10px] text-[#B45309] mt-1 font-medium">
                    Reorder level: {viewingProduct.reorderLevel}
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2]">
                  <div className="text-[11px] text-[#4C5564]">Selling Price</div>
                  <div className="text-xl font-bold text-[#15803D] tabular-nums mt-0.5">
                    {formatINR(viewingProduct.sellingPrice)}
                  </div>
                  <div className="text-[10px] text-[#4C5564] mt-1">
                    Margin: {Math.round(((viewingProduct.sellingPrice - viewingProduct.purchasePrice) / viewingProduct.sellingPrice) * 100)}%
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5EAF2]">
                  <div className="text-[11px] text-[#4C5564]">Total Stock Value</div>
                  <div className="text-xl font-bold text-[#0B0F1A] tabular-nums mt-0.5">
                    {formatINR(viewingProduct.purchasePrice * viewingProduct.stock)}
                  </div>
                  <div className="text-[10px] text-[#4C5564] mt-1">
                    Cost: {formatINR(viewingProduct.purchasePrice)}/unit
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-xs font-semibold text-[#0B0F1A] mb-1.5">Product Details</div>
                  <div className="grid grid-cols-2 gap-2 text-[#4C5564] bg-white p-3 rounded-xl border border-[#E5EAF2]">
                    <div>Category: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.category}</span></div>
                    <div>Tax Rate: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.taxRate}% GST</span></div>
                    <div>Supplier: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.supplierName || 'Primary Supplier'}</span></div>
                    <div>Status: <span className="font-semibold text-[#15803D]">{viewingProduct.active ? 'Active' : 'Archived'}</span></div>
                  </div>
                </div>

                {/* Industry / Batch / Compliance Details */}
                {(viewingProduct.batchNumber || viewingProduct.expiryDate || viewingProduct.mrp || viewingProduct.genericName || viewingProduct.brand || viewingProduct.rackLocation || viewingProduct.wholesalePrice) && (
                  <div>
                    <div className="text-xs font-semibold text-[#0B0F1A] mb-1.5">
                      Industry & Compliance Specifications
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[#4C5564] bg-[#F8FAFC] p-3 rounded-xl border border-[#E5EAF2]">
                      {viewingProduct.mrp ? (
                        <div>MRP: <span className="font-bold text-[#0B0F1A]">{formatINR(viewingProduct.mrp)}</span></div>
                      ) : null}
                      {viewingProduct.genericName ? (
                        <div>Generic Molecule: <span className="font-semibold text-[#3B82F6]">{viewingProduct.genericName}</span></div>
                      ) : null}
                      {viewingProduct.manufacturer ? (
                        <div>Manufacturer: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.manufacturer}</span></div>
                      ) : null}
                      {viewingProduct.batchNumber ? (
                        <div>Batch No: <span className="font-mono font-bold text-[#0B0F1A]">{viewingProduct.batchNumber}</span></div>
                      ) : null}
                      {viewingProduct.expiryDate ? (
                        <div>
                          Expiry Date:{' '}
                          <span className="font-semibold text-[#DC2626]">
                            {new Date(viewingProduct.expiryDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      ) : null}
                      {viewingProduct.manufacturingDate ? (
                        <div>
                          Mfg Date:{' '}
                          <span className="font-semibold text-[#0B0F1A]">
                            {new Date(viewingProduct.manufacturingDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      ) : null}
                      {viewingProduct.brand ? (
                        <div>Brand: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.brand}</span></div>
                      ) : null}
                      {viewingProduct.size ? (
                        <div>Size: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.size}</span></div>
                      ) : null}
                      {viewingProduct.color ? (
                        <div>Color: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.color}</span></div>
                      ) : null}
                      {viewingProduct.rackLocation ? (
                        <div>Rack / Bin: <span className="font-semibold text-[#0B0F1A]">{viewingProduct.rackLocation}</span></div>
                      ) : null}
                      {viewingProduct.wholesalePrice ? (
                        <div>Wholesale Price: <span className="font-bold text-[#0B0F1A]">{formatINR(viewingProduct.wholesalePrice)}</span></div>
                      ) : null}
                    </div>
                  </div>
                )}

                {viewingProduct.description && (
                  <p className="text-xs text-[#4C5564] bg-[#F8FAFC] p-3 rounded-xl border border-[#E5EAF2] mt-2">
                    {viewingProduct.description}
                  </p>
                )}
              </div>

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setViewingProduct(null);
                    handleOpenEdit(viewingProduct);
                  }}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full border border-[#E5EAF2] hover:border-[#BFDBFE] text-xs font-semibold text-[#0B0F1A] hover:bg-[#F8FAFC] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  Edit Product
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = viewingProduct;
                    setViewingProduct(null);
                    setAdjustingProduct(p);
                    setAdjustStockValue(p.stock);
                  }}
                  className="px-4 py-2 min-h-[44px] sm:min-h-[38px] rounded-full bg-[#3B82F6] text-white text-xs font-semibold hover:bg-[#2563EB] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  Adjust Stock
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
      {/* Bulk Import Modal (Excel & PDF) */}
      <BulkImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
      />
    </div>
  );
};
