const coreProductFields = [
  'name', 'sku', 'category', 'purchasePrice', 'sellingPrice', 'currentStock',
  'minimumStock', 'supplier', 'description', 'hsnCode', 'gstRate',
];

const coreModules = [
  'dashboard', 'products', 'inventory', 'purchases', 'sales', 'suppliers',
  'customers', 'payments', 'reports', 'team', 'settings',
];

export interface IndustrySetting {
  modules: string[];
  features: string[];
  dashboardWidgets: string[];
  productFields: string[];
  productLabel?: string;
}

export const industryConfig: Record<string, IndustrySetting> = {
  other: {
    modules: [...coreModules, 'pos'],
    features: ['lowStock'],
    dashboardWidgets: ['inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
  pharmacy: {
    modules: [...coreModules, 'pos', 'batches', 'expiry', 'prescriptions'],
    features: ['batchTracking', 'expiryTracking', 'prescriptions', 'lowStock'],
    dashboardWidgets: ['todaySales', 'expiringStock', 'expiredStock', 'lowStock', 'batchAlerts'],
    productLabel: 'Medicines',
    productFields: [
      ...coreProductFields,
      'genericName',
      'manufacturer',
      'batchNumber',
      'manufacturingDate',
      'expiryDate',
      'mrp',
      'unit',
      'brand',
      'barcode',
    ],
  },
  clothing: {
    modules: [...coreModules, 'pos'],
    features: ['lowStock'],
    dashboardWidgets: ['todaySales', 'inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
  electronics: {
    modules: [...coreModules, 'pos'],
    features: ['lowStock'],
    dashboardWidgets: ['todaySales', 'inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
  grocery: {
    modules: [...coreModules, 'pos'],
    features: ['lowStock'],
    dashboardWidgets: ['todaySales', 'inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
  hardware: {
    modules: [...coreModules, 'pos'],
    features: ['lowStock'],
    dashboardWidgets: ['todaySales', 'inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
  automobile: {
    modules: [...coreModules, 'pos'],
    features: ['lowStock'],
    dashboardWidgets: ['todaySales', 'inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
  wholesale: {
    modules: [...coreModules],
    features: ['wholesalePricing', 'lowStock'],
    dashboardWidgets: ['inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
  retail: {
    modules: [...coreModules, 'pos'],
    features: ['retailPricing', 'lowStock'],
    dashboardWidgets: ['todaySales', 'inventoryValue', 'itemsInStock', 'lowStock'],
    productLabel: 'Products',
    productFields: [...coreProductFields, 'brand', 'unit', 'barcode'],
  },
};

export interface BusinessTypeSetting {
  modules: string[];
  features: string[];
  productFields?: string[];
}

export const businessTypeConfig: Record<string, BusinessTypeSetting> = {
  retail: { modules: ['pos'], features: ['retailPricing'] },
  wholesale: { modules: [], features: ['wholesalePricing'] },
  retailwholesale: { modules: ['pos'], features: ['retailPricing', 'wholesalePricing'] },
  other: { modules: [], features: [] },
};

export interface ModuleDefinition {
  section: string;
  page?: string;
  pages?: string[];
  label?: string;
  permission: string;
}

const moduleDefinitions: Record<string, ModuleDefinition> = {
  products: { section: 'Inventory', page: 'Products', label: 'Products', permission: 'view_inventory' },
  inventory: { section: 'Inventory', pages: ['Stock', 'Stock In', 'Stock Out', 'Adjustments', 'Stock History'], permission: 'view_inventory' },
  purchases: { section: 'Purchases', pages: ['Purchase Orders', 'Receiving'], permission: 'view_inventory' },
  suppliers: { section: 'Purchases', page: 'Suppliers', permission: 'view_inventory' },
  sales: { section: 'Orders / Sales', pages: ['Orders', 'Returns'], permission: 'create_order' },
  pos: { section: 'Orders / Sales', page: 'POS / Billing', permission: 'process_pos_sale' },
  customers: { section: 'Orders / Sales', page: 'Customers', permission: 'create_order' },
  payments: { section: 'Orders / Sales', page: 'Payments', permission: 'view_reports' },
  reports: { section: 'Reports', page: 'Reports', permission: 'view_reports' },
  team: { section: 'Users', pages: ['Users', 'Roles'], permission: 'manage_users' },
  settings: { section: 'Business', pages: ['Settings'], permission: 'manage_users' },
  batches: { section: 'Pharmacy', page: 'Batch Management', permission: 'view_inventory' },
  expiry: { section: 'Pharmacy', page: 'Expiry Tracking', permission: 'view_inventory' },
  prescriptions: { section: 'Pharmacy', page: 'Prescription Management', permission: 'create_order' },
};

const pagePermissions: Record<string, string> = {
  'Stock In': 'stock_in',
  'Stock Out': 'stock_out',
  Adjustments: 'edit_product',
  Receiving: 'stock_in',
  'POS / Billing': 'process_pos_sale',
};

export function normalizeConfigValue(value: unknown, fallback = 'other'): string {
  const s = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!s) return fallback;
  if (s.includes('pharma') || s.includes('pharam') || s.includes('medic') || s.includes('chemist') || s.includes('drug') || s.includes('health')) {
    return 'pharmacy';
  }
  if (s.includes('cloth') || s.includes('apparel') || s.includes('garment') || s.includes('fashion') || s.includes('textile')) {
    return 'clothing';
  }
  if (s.includes('electr') || s.includes('gadget') || s.includes('mobile') || s.includes('tech')) {
    return 'electronics';
  }
  if (s.includes('groc') || s.includes('supermarket') || s.includes('food') || s.includes('kirana') || s.includes('beverage')) {
    return 'grocery';
  }
  if (s.includes('hardw') || s.includes('tools') || s.includes('sanitary') || s.includes('paint')) {
    return 'hardware';
  }
  if (s.includes('auto') || s.includes('motor') || s.includes('vehicle') || s.includes('car')) {
    return 'automobile';
  }
  if (s.includes('retailwholesale')) {
    return 'retailwholesale';
  }
  if (s.includes('whole') || s.includes('distribut') || s.includes('b2b')) {
    return 'wholesale';
  }
  if (s.includes('retail')) {
    return 'retail';
  }
  return s in industryConfig || s in businessTypeConfig ? s : fallback;
}

export function isPharmacyBusiness(business?: { industry?: string; businessType?: string; name?: string } | null): boolean {
  if (!business) return false;
  const industry = normalizeConfigValue(business.industry, '');
  if (industry === 'pharmacy') return true;
  if (industry && industry !== 'other') return false;
  const fallback = normalizeConfigValue(business.businessType || business.name, '');
  return fallback === 'pharmacy';
}

export function isClothingBusiness(business?: { industry?: string; businessType?: string; name?: string } | null): boolean {
  if (!business) return false;
  return normalizeConfigValue(business.industry || business.businessType || business.name, '') === 'clothing';
}

export const INDUSTRY_CATEGORIES: Record<string, string[]> = {
  pharmacy: [
    'Analgesics & NSAIDs',
    'Antibiotics & Antivirals',
    'Cardiovascular Drugs',
    'Antidepressants & Antianxiety Drugs',
    'Antidiabetics',
    'Respiratory Drugs',
    'Gastrointestinal Drugs',
    'Dermatologicals & Topicals',
    'Vitamins & Nutritional Supplements',
    'First Aid & Medical Supplies',
  ],
  grocery: [
    'Grains, Rice & Pulses',
    'Beverages & Juices',
    'Snacks & Biscuits',
    'Dairy & Bakery',
    'Oils, Spices & Condiments',
    'Personal Care',
    'Household & Cleaning',
    'Packaged Foods',
  ],
  electronics: [
    'Smartphones & Tablets',
    'Laptops & Computers',
    'Audio & Headphones',
    'Accessories & Cables',
    'Home Appliances',
    'Components & Peripherals',
  ],
  clothing: [
    'Men’s Wear',
    'Women’s Wear',
    'Kids’ Wear',
    'Footwear',
    'Accessories',
    'Seasonal & Ethnic',
  ],
  hardware: [
    'Hand & Power Tools',
    'Plumbing & Sanitary',
    'Electrical & Lighting',
    'Paints & Adhesives',
    'Fasteners & Fittings',
    'Building Materials',
  ],
  automobile: [
    'Engine & Transmission Parts',
    'Brakes & Suspension',
    'Batteries & Electricals',
    'Oils & Lubricants',
    'Tyres & Wheels',
    'Accessories & Care',
  ],
  other: [
    'General Merchandise',
    'Office & Stationery',
    'Home & Living',
    'Accessories',
    'Consumables',
    'Services & Misc',
  ],
};

export function getIndustryCategoryPresets(business?: { industry?: string; businessType?: string; name?: string } | null): string[] {
  if (isPharmacyBusiness(business)) return INDUSTRY_CATEGORIES.pharmacy;
  const key = normalizeConfigValue(business?.industry || business?.businessType, 'other');
  return INDUSTRY_CATEGORIES[key] || INDUSTRY_CATEGORIES.other;
}

export function isForeignCategoryForBusiness(
  category: string,
  business?: { industry?: string; businessType?: string; name?: string } | null
): boolean {
  const trimmed = String(category || '').trim().toLowerCase();
  if (!trimmed) return false;
  if (isPharmacyBusiness(business)) return false;
  return INDUSTRY_CATEGORIES.pharmacy.some((c) => c.toLowerCase() === trimmed);
}

export const INDUSTRY_PRODUCT_NAME_PLACEHOLDERS: Record<string, string> = {
  pharmacy: 'e.g. Paracetamol 500mg, Amoxicillin 250mg, Metformin 500mg',
  grocery: 'e.g. Basmati Rice 5kg, Olive Oil 1L, Whole Wheat Bread',
  electronics: 'e.g. Wireless Earbuds, USB-C Hub, 27-inch Monitor',
  clothing: 'e.g. Cotton Crewneck Tee, Slim Fit Denim, Linen Shirt',
  hardware: 'e.g. Cordless Drill 18V, PVC Elbow 1-inch, Wall Primer 4L',
  automobile: 'e.g. Synthetic Engine Oil 5W-30, Brake Pad Set, 12V Battery',
  other: 'e.g. Classic Notebook A5, Stainless Water Bottle, Desk Lamp',
};

export function getIndustryProductNamePlaceholder(business?: { industry?: string; businessType?: string; name?: string } | null): string {
  if (isPharmacyBusiness(business)) return INDUSTRY_PRODUCT_NAME_PLACEHOLDERS.pharmacy;
  const key = normalizeConfigValue(business?.industry || business?.businessType, 'other');
  return INDUSTRY_PRODUCT_NAME_PLACEHOLDERS[key] || INDUSTRY_PRODUCT_NAME_PLACEHOLDERS.other;
}

const unique = <T>(items: T[]): T[] => [...new Set(items)];

function getIndustryConfig(industry: string): IndustrySetting {
  return industryConfig[normalizeConfigValue(industry)] || industryConfig.other;
}

function getBusinessTypeConfig(businessType: string): BusinessTypeSetting {
  const norm = normalizeConfigValue(businessType, 'other');
  return businessTypeConfig[norm] || businessTypeConfig.other;
}

export interface BusinessLike {
  industry?: string;
  businessType?: string;
  enabledModules?: string[];
  settings?: {
    disabledModules?: string[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface BusinessCapabilities {
  industry: string;
  businessType: string;
  modules: string[];
  features: string[];
  dashboardWidgets: string[];
  productFields: string[];
  productLabel: string;
}

export function resolveBusinessCapabilities(business: BusinessLike = {}): BusinessCapabilities {
  const industry = normalizeConfigValue(business.industry, 'other');
  const businessType = normalizeConfigValue(business.businessType, 'retail');
  const industrySettings = getIndustryConfig(industry);
  const typeSettings = getBusinessTypeConfig(businessType);
  const disabled = new Set(business.settings?.disabledModules || []);
  const modules = unique([...industrySettings.modules, ...typeSettings.modules, ...(business.enabledModules || [])]).filter(
    (module) => !disabled.has(module)
  );
  return {
    industry,
    businessType,
    modules,
    features: unique([...industrySettings.features, ...typeSettings.features]),
    dashboardWidgets: unique(industrySettings.dashboardWidgets),
    productFields: unique([...industrySettings.productFields, ...(typeSettings.productFields || [])]),
    productLabel: industrySettings.productLabel || 'Products',
  };
}

const getAvailableModules = (business: BusinessLike): string[] => resolveBusinessCapabilities(business).modules;
export const hasModule = (business: BusinessLike, module: string): boolean => getAvailableModules(business).includes(module);

export function getNavigation(business: BusinessLike, can: (perm?: string) => boolean = () => true): [string, string[]][] {
  const config = resolveBusinessCapabilities(business);
  const sections = new Map<string, string[]>();
  for (const module of config.modules) {
    const definition = moduleDefinitions[module];
    if (!definition || !can(definition.permission)) continue;
    const pages = definition.pages || [definition.page!];
    const permittedPages = pages.filter((page) => {
      const required = pagePermissions[page] || definition.permission;
      return Array.isArray(required) ? required.every(can) : can(required);
    });
    const displayPages = permittedPages.map((page) => (module === 'products' && page === 'Products' ? config.productLabel : page));
    sections.set(definition.section, [...(sections.get(definition.section) || []), ...displayPages]);
  }
  return [...sections].map(([section, pages]) => [section, unique(pages)]);
}
