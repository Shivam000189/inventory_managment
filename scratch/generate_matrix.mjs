import fs from 'fs';
import path from 'path';

const clientSrc = path.resolve('client/src');
function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(fullPath));
    } else {
      results.push(fullPath);
    }
  });
  return results;
}

const files = walk(clientSrc).map(f => path.relative(process.cwd(), f).split(path.sep).join('/')).sort();

function classifyFileType(f) {
  const ext = path.extname(f);
  if (ext === '.css') return 'CSS Stylesheet';
  if (f.endsWith('.d.ts')) return 'TypeScript Declaration';
  if (f.startsWith('client/src/api/')) return 'API Client Module';
  if (f.startsWith('client/src/dashboard/pages/')) return 'Dashboard Page Component';
  if (f.startsWith('client/src/dashboard/components/')) return 'Dashboard Sub-Component';
  if (f.startsWith('client/src/dashboard/layout/')) return 'Dashboard Layout Component';
  if (f.startsWith('client/src/dashboard/context/')) return 'React Context Provider';
  if (f.startsWith('client/src/dashboard/lib/')) return 'Dashboard Library / Client';
  if (f.startsWith('client/src/dashboard/types/')) return 'TypeScript Type Definition';
  if (f.startsWith('client/src/components/ui/')) return 'Reusable UI Component';
  if (f.startsWith('client/src/components/feedback/')) return 'Feedback / Boundary Component';
  if (f.startsWith('client/src/context/')) return 'React Context Provider';
  if (f.startsWith('client/src/hooks/')) return 'Custom React Hook';
  if (f.startsWith('client/src/platform/')) return 'Platform Super-Admin Component';
  if (f.startsWith('client/src/features/auth/')) return 'Authentication Feature';
  if (f.startsWith('client/src/features/landing/')) return 'Landing Page Feature';
  if (f.startsWith('client/src/features/industries/')) return 'Industry Feature Module';
  if (f.startsWith('client/src/features/inventory/')) return 'Inventory Feature Module';
  if (f.startsWith('client/src/features/purchasing/')) return 'Purchasing Feature Module';
  if (f.startsWith('client/src/features/sales/')) return 'Sales Feature Module';
  if (f.startsWith('client/src/features/returns/')) return 'Returns Feature Module';
  if (f.startsWith('client/src/features/payments/')) return 'Payments Feature Module';
  if (f.startsWith('client/src/features/team/')) return 'Team Feature Module';
  if (f.startsWith('client/src/features/products/')) return 'Products Feature Module';
  if (f.startsWith('client/src/features/product-import/')) return 'Product Import Feature Module';
  if (f.startsWith('client/src/shared/')) return 'Shared Configuration / Template';
  if (f.startsWith('client/src/styles/')) return 'CSS Stylesheet';
  if (f.startsWith('client/src/types/')) return 'TypeScript Type Definition';
  if (f.startsWith('client/src/utils/')) return 'Utility Helper Module';
  if (f.startsWith('client/src/app/')) return 'App Shell & Routing';
  if (f === 'client/src/main.jsx') return 'Application Entry Point';
  return 'Frontend Source';
}

const matrix = files.map((file, idx) => {
  const content = fs.readFileSync(file, 'utf8');
  const fileType = classifyFileType(file);
  const ext = path.extname(file);
  const isCss = ext === '.css';
  const isDts = file.endsWith('.d.ts');

  let hardcodedData = 'None';
  let apiConnected = 'N/A';
  const issues = [];

  if (!isCss && !isDts) {
    const hasDirectApi = /apiClient\.|request\(|fetch\(|posApi\.|productsApi\.|clothingApi\.|batchApi\.|platformApi\.|authApi\.|salesOrderApi\.|supplierApi\.|customerApi\.|inventoryApi\.|returnApi\.|paymentApi\.|userApi\.|receivingApi\.|productImportApi\.|prescriptionApi\.|colorApi\./.test(content);
    const usesAppContext = /useApp\(|AppContext/.test(content);
    const usesAuthContext = /useAuth\(|AuthContext/.test(content);

    if (file.startsWith('client/src/api/')) {
      apiConnected = 'Direct (Backend Client)';
    } else if (file.startsWith('client/src/platform/')) {
      apiConnected = hasDirectApi ? 'Direct (platformApi)' : 'Via Platform Components';
    } else if (hasDirectApi && usesAppContext) {
      apiConnected = 'Dual (Direct API + AppContext)';
    } else if (hasDirectApi) {
      apiConnected = 'Direct API';
    } else if (usesAppContext) {
      apiConnected = 'Indirect (via AppContext)';
    } else if (usesAuthContext) {
      apiConnected = 'Indirect (via AuthContext)';
    } else if (file.includes('component') || file.includes('utils') || file.includes('types') || file.includes('styles') || file.includes('routes')) {
      apiConnected = 'N/A (Presentation/UI)';
    } else {
      apiConnected = 'Disconnected (Frontend-Only)';
    }

    if (file === 'client/src/features/auth/AuthPage.tsx') {
      hardcodedData = 'DEMO_ACCOUNTS (6 credentials)';
      issues.push('Hardcoded demo user accounts & passwords exposed in production bundle');
    } else if (file === 'client/src/features/landing/landingContent.js') {
      hardcodedData = 'Placeholder quotes, unverified claims';
      issues.push('Placeholder testimonials, unverified 99.9% uptime and performance claims');
    } else if (file === 'client/src/features/landing/components/DeviceMockups.jsx') {
      hardcodedData = 'Sample UI figures & products';
      issues.push('Static device mockup data (marketing display only)');
    } else if (file === 'client/src/shared/industryImportTemplates.ts') {
      hardcodedData = 'Sample import rows';
      issues.push('Sample template rows for CSV/Excel export (acceptable template configuration)');
    } else if (file === 'client/src/dashboard/pages/SerialNumbersPage.tsx') {
      hardcodedData = 'sn-sample-1..3 + dynamic client generator';
      issues.push('100% frontend-only serial number generator with mock fallback records; zero backend connectivity');
    } else if (file === 'client/src/dashboard/pages/WarrantyTrackingPage.tsx') {
      hardcodedData = 'war-sample-1..2 + fake customers';
      issues.push('100% frontend-only warranty ledger with invented customer names and fake phone numbers');
    } else if (file === 'client/src/dashboard/pages/ReportsPage.tsx') {
      hardcodedData = 'monthlyRevenueData array (May-Oct)';
      issues.push('Static monthlyRevenueData array replaces real historical database revenue; fabricated 0.6 cost fallback; unused /reports/summary API');
    } else if (file === 'client/src/dashboard/pages/BatchManagementPage.tsx') {
      hardcodedData = 'Invented expiry (+180d), random batch IDs';
      issues.push('Fabricates expiry dates (+180d) if missing; Math.random batch numbers; hardcoded pricing defaults');
    } else if (file === 'client/src/dashboard/pages/ExpiryTrackingPage.tsx') {
      hardcodedData = 'Invented expiry (+90d) fallback';
      issues.push('Fabricates expiry dates (+90d) if missing; inconsistent with BatchManagementPage (+180d)');
    } else if (file === 'client/src/dashboard/pages/clothing/PromotionsPage.tsx') {
      hardcodedData = 'Flat ₹250 discount estimation';
      issues.push('Calculates Total Value Claimed using flat ₹250 instead of actual order discount; Math.random promo codes; silent creation failure fallback');
    } else if (file === 'client/src/dashboard/pages/clothing/SizeManagementPage.tsx') {
      hardcodedData = 'Default size M fallback';
      issues.push('Assigns default size M to all non-sized products; no backend size API');
    } else if (file === 'client/src/dashboard/pages/clothing/ReplenishmentPage.tsx') {
      hardcodedData = 'Simulated PO creation';
      issues.push('Simulates draft PO success on backend API failure; hides vendor fulfillment errors');
    } else if (file === 'client/src/dashboard/pages/clothing/ColorManagementPage.tsx') {
      hardcodedData = 'fallback-${idx} IDs';
      issues.push('Derives fallback colors from products with artificial IDs on API error');
    } else if (file === 'client/src/dashboard/pages/clothing/VariantGridPage.tsx') {
      hardcodedData = 'Local variant simulation';
      issues.push('Applies local variant adjustment when backend fails');
    } else if (file === 'client/src/dashboard/pages/ProductsPage.tsx') {
      hardcodedData = 'Form defaults: ₹200 cost, ₹399 price, 20 stock';
      issues.push('Form defaults inject ₹4,000 artificial opening inventory value on save; Math.random SKU and barcode');
    } else if (file === 'client/src/dashboard/pages/PurchaseOrdersPage.tsx') {
      hardcodedData = 'Expected date 05 Nov 2026, ₹300 shipping';
      issues.push('Hardcoded fixed expected date "05 Nov 2026"; hardcoded ₹300 shipping fee; ₹100 fallback cost');
    } else if (file === 'client/src/dashboard/pages/StockAdjustmentsPage.tsx') {
      hardcodedData = 'ADJ-${Date.now().slice(-5)}';
      issues.push('Client-generated reference code using Date.now() slice; prone to collision');
    } else if (file === 'client/src/dashboard/pages/StockInwardPage.tsx') {
      hardcodedData = 'IN-${Date.now().slice(-5)}';
      issues.push('Client-generated inward reference code using Date.now() slice');
    } else if (file === 'client/src/dashboard/pages/StockOutwardPage.tsx') {
      hardcodedData = 'OUT-${Date.now().slice(-5)}';
      issues.push('Client-generated outward reference code using Date.now() slice');
    } else if (file === 'client/src/dashboard/pages/CustomersPage.tsx') {
      hardcodedData = 'creditLimit: 10000';
      issues.push('Hardcoded ₹10,000 credit limit default without checking business policy');
    } else if (file === 'client/src/dashboard/pages/SuppliersPage.tsx') {
      hardcodedData = 'paymentTerms: "Net 30"';
      issues.push('Hardcoded Net 30 default');
    } else if (file === 'client/src/dashboard/pages/OverviewPage.tsx') {
      hardcodedData = 'Calculated health meter mixing SKUs and units';
      issues.push('Pharmacy health meter subtracts SKU count from unit stock; ignores backend /batches/summary');
    } else if (file === 'client/src/dashboard/context/AppContext.tsx') {
      hardcodedData = 'prod-${Date.now()}, sup-${Date.now()}, bill-${Date.now()}';
      issues.push('Client-side Date.now() ID generation for missing entities; silent data wipeout on Promise.allSettled error; bill invoice number derived from bills.length');
    } else if (file === 'client/src/dashboard/components/dashboard/TopSellingProductsCard.tsx') {
      hardcodedData = 'Doubled sales quantities';
      issues.push('Doubles sales calculation by adding qty for both productId and productName');
    } else if (file === 'client/src/dashboard/components/dashboard/InventoryTrendChart.tsx') {
      hardcodedData = 'Fallback sellingPrice in valuation';
      issues.push('Uses sellingPrice as valuation fallback; displays monthly movement delta as historical stock point');
    } else if (file === 'client/src/dashboard/components/modals/BulkImportModal.tsx') {
      hardcodedData = 'Math.random barcode fallback';
      issues.push('Generates random barcodes, defaults 18% GST and 10 reorder level on confirm failure');
    } else if (file === 'client/src/features/industries/generic/IndustryModule.jsx') {
      hardcodedData = 'Empty placeholder stub for 6 sections';
      issues.push('Renders non-functional empty dashboard stub for Offers, Raw Materials, BOM, Production, Finished Goods, Tracking');
    } else if (file === 'client/src/features/industries/clothing/ClothingModule.jsx') {
      hardcodedData = 'Math.random variant ID';
      issues.push('Client Math.random variant ID; duplicate implementation of clothing features');
    } else if (file === 'client/src/features/returns/SalesReturnsPage.jsx') {
      hardcodedData = 'Math.random idempotency key fallback';
      issues.push('Math.random idempotency fallback when crypto.randomUUID is absent');
    } else if (file === 'client/src/features/returns/PurchaseReturnsPage.jsx') {
      hardcodedData = 'Math.random row key';
      issues.push('Math.random row key in table');
    } else if (file === 'client/src/features/sales/SalesOrdersPage.jsx') {
      hardcodedData = 'Math.random item ID';
      issues.push('Math.random order item ID');
    } else if (file === 'client/src/features/products/CategoriesPage.jsx') {
      hardcodedData = 'Valuation at selling price';
      issues.push('Stock valuation uses selling price instead of cost price; duplicate feature module');
    } else if (file === 'client/src/dashboard/pages/PrescriptionManagementPage.tsx') {
      hardcodedData = 'None';
      issues.push('"Dispense at POS Counter" navigates to /pos without transferring prescription data; status never set to Dispensed');
    } else if (file === 'client/src/dashboard/lib/api.ts') {
      hardcodedData = 'None';
      issues.push('Duplicate API client layer alongside client/src/api/; dead localStorage auth token cleanup');
    }
  }

  return {
    index: idx + 1,
    file,
    fileType,
    inspected: true,
    hardcodedData,
    apiConnected,
    issuesFound: issues.length > 0 ? issues.join('; ') : 'None'
  };
});

fs.writeFileSync('scratch/file_inspection_matrix.json', JSON.stringify(matrix, null, 2));
console.log('Matrix generated for', matrix.length, 'files.');
const filesWithIssues = matrix.filter(m => m.issuesFound !== 'None');
console.log('Files with confirmed issues:', filesWithIssues.length);

