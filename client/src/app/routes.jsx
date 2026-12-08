/* oxlint-disable react/only-export-components */
import { lazy, Suspense } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useApp } from '../dashboard/context/AppContext';
import { isPharmacyBusiness } from '../shared/industryConfig';
import { TablePageSkeleton } from '../components/ui/Feedback.tsx';

// Core Dashboard Pages (Active TypeScript Implementations - Lazy Loaded for Fast First Paint)
const OverviewPage = lazy(() => import('../dashboard/pages/OverviewPage.tsx').then((m) => ({ default: m.OverviewPage })));
const ProductsPage = lazy(() => import('../dashboard/pages/ProductsPage.tsx').then((m) => ({ default: m.ProductsPage })));
const InventoryPage = lazy(() => import('../dashboard/pages/InventoryPage.tsx').then((m) => ({ default: m.InventoryPage })));
const SuppliersPage = lazy(() => import('../dashboard/pages/SuppliersPage.tsx').then((m) => ({ default: m.SuppliersPage })));
const PurchaseOrdersPage = lazy(() => import('../dashboard/pages/PurchaseOrdersPage.tsx').then((m) => ({ default: m.PurchaseOrdersPage })));
const PosSalesPage = lazy(() => import('../dashboard/pages/PosSalesPage.tsx').then((m) => ({ default: m.PosSalesPage })));
const CustomersPage = lazy(() => import('../dashboard/pages/CustomersPage.tsx').then((m) => ({ default: m.CustomersPage })));
const ReportsPage = lazy(() => import('../dashboard/pages/ReportsPage.tsx').then((m) => ({ default: m.ReportsPage })));
const TeamPage = lazy(() => import('../dashboard/pages/TeamPage.tsx').then((m) => ({ default: m.TeamPage })));
const SettingsPage = lazy(() => import('../dashboard/pages/SettingsPage.tsx').then((m) => ({ default: m.SettingsPage })));
const ForbiddenPage = lazy(() => import('../dashboard/pages/ForbiddenPage.tsx').then((m) => ({ default: m.ForbiddenPage })));
const NotFoundPage = lazy(() => import('../dashboard/pages/NotFoundPage.tsx').then((m) => ({ default: m.NotFoundPage })));
const BatchManagementPage = lazy(() => import('../dashboard/pages/BatchManagementPage.tsx').then((m) => ({ default: m.BatchManagementPage })));
const ExpiryTrackingPage = lazy(() => import('../dashboard/pages/ExpiryTrackingPage.tsx').then((m) => ({ default: m.ExpiryTrackingPage })));
const PrescriptionManagementPage = lazy(() => import('../dashboard/pages/PrescriptionManagementPage.tsx').then((m) => ({ default: m.PrescriptionManagementPage })));
const StockInwardPage = lazy(() => import('../dashboard/pages/StockInwardPage.tsx').then((m) => ({ default: m.StockInwardPage })));
const StockOutwardPage = lazy(() => import('../dashboard/pages/StockOutwardPage.tsx').then((m) => ({ default: m.StockOutwardPage })));
const StockAdjustmentsPage = lazy(() => import('../dashboard/pages/StockAdjustmentsPage.tsx').then((m) => ({ default: m.StockAdjustmentsPage })));
const StockMovementAuditPage = lazy(() => import('../dashboard/pages/StockMovementAuditPage.tsx').then((m) => ({ default: m.StockMovementAuditPage })));

// Feature Pages (Workflows)
const ReceivingGrnPage = lazy(() => import('../features/purchasing/ReceivingGrnPage.jsx'));
const InventoryOperations = lazy(() => import('../features/inventory/InventoryOperations.jsx'));
const ProductImportPage = lazy(() => import('../features/product-import/ProductImportPage.jsx'));
const SalesOrdersPage = lazy(() => import('../features/sales/SalesOrdersPage.jsx'));
const PaymentsPage = lazy(() => import('../features/payments/PaymentsPage.jsx'));
const ReturnsPage = lazy(() => import('../features/returns/ReturnsPage.jsx'));
const UserManagementPage = lazy(() => import('../features/team/UserManagementPage.jsx'));

const LazyNotFoundPage = (props) => (
  <Suspense fallback={<TablePageSkeleton className="p-6" />}>
    <NotFoundPage {...props} />
  </Suspense>
);
const LazyForbiddenPage = (props) => (
  <Suspense fallback={<TablePageSkeleton className="p-6" />}>
    <ForbiddenPage {...props} />
  </Suspense>
);
export { LazyNotFoundPage as NotFoundPage, LazyForbiddenPage as ForbiddenPage };

export const NAV_LABEL_MAP = {
  Overview: '/overview',
  Products: '/products',
  Medicines: '/products',
  Inventory: '/inventory',
  Stock: '/inventory',
  Suppliers: '/suppliers',
  'Purchase Orders': '/purchase-orders',
  Purchases: '/purchase-orders',
  Receiving: '/receiving',
  'POS / Billing': '/pos',
  POS: '/pos',
  Sales: '/pos',
  Bills: '/pos',
  Orders: '/orders',
  Customers: '/customers',
  Payments: '/payments',
  Returns: '/returns',
  'Purchase Returns': '/purchase-returns',
  Team: '/team',
  Users: '/team',
  Roles: '/roles',
  Reports: '/reports',
  Settings: '/settings',
  'Business Profile': '/settings',
  Industry: '/settings',
  'Batch Management': '/batches',
  'Expiry Tracking': '/expiry',
  'Prescription Management': '/prescriptions',
  'Stock In': '/stock-in',
  'Stock Out': '/stock-out',
  Adjustments: '/adjustments',
  'Stock History': '/stock-history',
  Categories: '/categories',
  'Product Import': '/product-import',
};

export function pathForNavLabel(label) {
  if (!label) return '/overview';
  if (NAV_LABEL_MAP[label]) return NAV_LABEL_MAP[label];
  if (label.startsWith('/')) return label;
  return '/overview';
}

export function shellClassFor(_routeOrLabel) {
  return '';
}

export function navLabelForPath(pathname, productLabel = 'Products') {
  if (pathname === '/' || pathname === '/overview' || pathname === '/overview') return 'Overview';
  if (pathname === '/products' || pathname === '/products' || pathname === '/medicines') return productLabel;
  const entry = Object.entries(NAV_LABEL_MAP).find(([, targetPath]) => targetPath === pathname);
  return entry ? entry[0] : '';
}

export function AdminRouteGuard({ children }) {
  const { currentUser } = useApp();
  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'owner';
  if (!isAdmin) {
    return (
      <Suspense fallback={<TablePageSkeleton className="p-6" />}>
        <ForbiddenPage />
      </Suspense>
    );
  }
  return <>{children}</>;
}

export function PermissionRouteGuard({ children, requiredPermissions = [] }) {
  const { currentUser } = useApp();
  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'owner';
  if (isAdmin) return <>{children}</>;

  const perms = Array.isArray(currentUser?.permissions) ? currentUser.permissions : [];
  const allowed =
    requiredPermissions.length > 0 && requiredPermissions.some((perm) => perms.includes(perm));

  if (!allowed) {
    return (
      <Suspense fallback={<TablePageSkeleton className="p-6" />}>
        <ForbiddenPage />
      </Suspense>
    );
  }
  return <>{children}</>;
}

export function PharmacyRouteGuard({ children }) {
  const { businessProfile } = useApp();
  if (!isPharmacyBusiness(businessProfile)) {
    return (
      <Suspense fallback={<TablePageSkeleton className="p-6" />}>
        <ForbiddenPage />
      </Suspense>
    );
  }
  return <>{children}</>;
}

export function OverviewRoute() {
  const { currentUser } = useApp();
  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'owner';
  if (isAdmin) {
    return (
      <Suspense fallback={<TablePageSkeleton className="p-6" />}>
        <OverviewPage />
      </Suspense>
    );
  }

  const perms = Array.isArray(currentUser?.permissions) ? currentUser.permissions : [];
  if (perms.includes('process_pos_sale')) {
    return (
      <Suspense fallback={<TablePageSkeleton className="p-6" />}>
        <PosSalesPage />
      </Suspense>
    );
  }
  if (perms.includes('view_inventory')) {
    return <Navigate to="/inventory" replace />;
  }
  if (perms.includes('view_batches') || perms.includes('manage_batches')) {
    return <Navigate to="/batches" replace />;
  }
  if (perms.includes('view_prescriptions') || perms.includes('manage_prescriptions')) {
    return <Navigate to="/prescriptions" replace />;
  }
  return (
    <Suspense fallback={<TablePageSkeleton className="p-6" />}>
      <ForbiddenPage />
    </Suspense>
  );
}

function LazyRoute({ Component, ...rest }) {
  return (
    <Suspense fallback={<TablePageSkeleton className="p-6" />}>
      <Component {...rest} />
    </Suspense>
  );
}

export function FeaturePageWrapper({ Component, ...extraProps }) {
  const { businessProfile, currentUser } = useApp();
  const navigate = useNavigate();

  return (
    <Suspense fallback={<TablePageSkeleton className="p-6" />}>
      <Component
        business={businessProfile}
        account={currentUser}
        {...extraProps}
        onNavigate={(dest) => {
          if (typeof dest === 'string') {
            navigate(pathForNavLabel(dest));
          }
        }}
        navigateTo={(dest) => {
          if (typeof dest === 'string') {
            navigate(pathForNavLabel(dest));
          }
        }}
        canNavigate={() => true}
        onClose={() => navigate('/products')}
        onImportSuccess={() => navigate('/products')}
      />
    </Suspense>
  );
}

export const DASHBOARD_CHILD_ROUTES = [
  // Overview
  { path: '', element: <OverviewRoute /> },
  { path: 'overview', element: <OverviewRoute /> },

  // Core Dashboard Pages (Active TS implementations - Lazily loaded)
  { path: 'products', element: <PermissionRouteGuard requiredPermissions={['create_product', 'edit_product', 'delete_product']}><LazyRoute Component={ProductsPage} /></PermissionRouteGuard> },
  { path: 'inventory', element: <PermissionRouteGuard requiredPermissions={['view_inventory']}><LazyRoute Component={InventoryPage} /></PermissionRouteGuard> },
  { path: 'suppliers', element: <PermissionRouteGuard requiredPermissions={['view_inventory', 'manage_suppliers', 'edit_product']}><LazyRoute Component={SuppliersPage} /></PermissionRouteGuard> },
  { path: 'purchase-orders', element: <PermissionRouteGuard requiredPermissions={['manage_purchase_orders', 'manage_replenishment']}><LazyRoute Component={PurchaseOrdersPage} /></PermissionRouteGuard> },
  { path: 'pos', element: <PermissionRouteGuard requiredPermissions={['process_pos_sale']}><LazyRoute Component={PosSalesPage} /></PermissionRouteGuard> },
  { path: 'customers', element: <PermissionRouteGuard requiredPermissions={['manage_customers', 'create_order', 'process_pos_sale']}><LazyRoute Component={CustomersPage} /></PermissionRouteGuard> },
  { path: 'reports', element: <PermissionRouteGuard requiredPermissions={['view_reports']}><LazyRoute Component={ReportsPage} /></PermissionRouteGuard> },
  { path: 'team', element: <AdminRouteGuard><LazyRoute Component={TeamPage} /></AdminRouteGuard> },
  { path: 'settings', element: <AdminRouteGuard><LazyRoute Component={SettingsPage} /></AdminRouteGuard> },

  // Feature Workflows (Richer implementations)
  { path: 'receiving', element: <PermissionRouteGuard requiredPermissions={['stock_in', 'manage_purchase_orders']}><FeaturePageWrapper Component={ReceivingGrnPage} /></PermissionRouteGuard> },
  { path: 'stock-in', element: <PermissionRouteGuard requiredPermissions={['stock_in']}><LazyRoute Component={StockInwardPage} /></PermissionRouteGuard> },
  { path: 'stock-out', element: <PermissionRouteGuard requiredPermissions={['stock_out']}><LazyRoute Component={StockOutwardPage} /></PermissionRouteGuard> },
  { path: 'adjustments', element: <PermissionRouteGuard requiredPermissions={['stock_in', 'stock_out']}><LazyRoute Component={StockAdjustmentsPage} /></PermissionRouteGuard> },
  { path: 'stock-history', element: <PermissionRouteGuard requiredPermissions={['view_inventory']}><LazyRoute Component={StockMovementAuditPage} /></PermissionRouteGuard> },
  { path: 'categories', element: <PermissionRouteGuard requiredPermissions={['view_inventory']}><FeaturePageWrapper Component={InventoryOperations} section="Categories" /></PermissionRouteGuard> },
  { path: 'product-import', element: <PermissionRouteGuard requiredPermissions={['create_product', 'edit_product']}><FeaturePageWrapper Component={ProductImportPage} /></PermissionRouteGuard> },
  { path: 'orders', element: <PermissionRouteGuard requiredPermissions={['create_order']}><FeaturePageWrapper Component={SalesOrdersPage} section="Orders" creditSales={false} /></PermissionRouteGuard> },
  { path: 'payments', element: <PermissionRouteGuard requiredPermissions={['manage_payments', 'create_order', 'process_pos_sale']}><FeaturePageWrapper Component={PaymentsPage} /></PermissionRouteGuard> },
  { path: 'returns', element: <PermissionRouteGuard requiredPermissions={['view_returns', 'create_returns', 'complete_returns']}><FeaturePageWrapper Component={ReturnsPage} purchase={false} /></PermissionRouteGuard> },
  { path: 'purchase-returns', element: <PermissionRouteGuard requiredPermissions={['manage_purchase_orders', 'create_returns', 'complete_returns']}><FeaturePageWrapper Component={ReturnsPage} purchase={true} /></PermissionRouteGuard> },
  { path: 'roles', element: <AdminRouteGuard><FeaturePageWrapper Component={UserManagementPage} section="Roles" /></AdminRouteGuard> },
  { path: 'permissions', element: <Navigate to="/roles" replace /> },
  { path: 'batches', element: <PharmacyRouteGuard><PermissionRouteGuard requiredPermissions={['view_batches', 'manage_batches', 'dispose_batches']}><LazyRoute Component={BatchManagementPage} /></PermissionRouteGuard></PharmacyRouteGuard> },
  { path: 'expiry', element: <PharmacyRouteGuard><PermissionRouteGuard requiredPermissions={['view_batches', 'manage_batches', 'dispose_batches']}><LazyRoute Component={ExpiryTrackingPage} /></PermissionRouteGuard></PharmacyRouteGuard> },
  { path: 'prescriptions', element: <PharmacyRouteGuard><PermissionRouteGuard requiredPermissions={['view_prescriptions', 'manage_prescriptions']}><LazyRoute Component={PrescriptionManagementPage} /></PermissionRouteGuard></PharmacyRouteGuard> },

  // In-app Aliases & Redirects
  { path: 'medicines', element: <Navigate to="/products" replace /> },
  { path: 'stock', element: <Navigate to="/inventory" replace /> },
  { path: 'purchases', element: <Navigate to="/purchase-orders" replace /> },
  { path: 'sales', element: <Navigate to="/pos" replace /> },
  { path: 'bills', element: <Navigate to="/pos" replace /> },
  { path: 'users', element: <Navigate to="/team" replace /> },
  { path: 'business-profile', element: <Navigate to="/settings" replace /> },
  { path: 'industry', element: <Navigate to="/settings" replace /> },
  { path: 'bulk-import', element: <Navigate to="/product-import" replace /> },
  { path: 'stock-inward', element: <Navigate to="/stock-in" replace /> },
  { path: 'stock-outward', element: <Navigate to="/stock-out" replace /> },
  { path: 'movement-audit', element: <Navigate to="/stock-history" replace /> },

  // Status & Fallback
  { path: 'forbidden', element: <LazyRoute Component={ForbiddenPage} /> },
  { path: '*', element: <LazyRoute Component={NotFoundPage} /> },
];

export const TOP_LEVEL_REDIRECTS = [
  'overview',
  'dashboard',
  'products',
  'medicines',
  'inventory',
  'stock',
  'suppliers',
  'purchase-orders',
  'purchases',
  'pos',
  'sales',
  'bills',
  'customers',
  'reports',
  'team',
  'users',
  'settings',
  'business-profile',
  'industry',
  'receiving',
  'stock-in',
  'stock-out',
  'adjustments',
  'stock-history',
  'categories',
  'product-import',
  'bulk-import',
  'orders',
  'bulk-orders',
  'credit-sales',
  'payments',
  'returns',
  'purchase-returns',
  'roles',
  'colors',
  'sizes',
  'variants',
  'batches',
  'expiry',
  'prescriptions',
  'serial-numbers',
  'warranties',
  'offers',
  'bulk-pricing',
  'variant-grid',
  'replenishment',
  'promotions',
  'loyalty',
  'coupons',
  'gift-cards',
  'cashier-shifts',
  'clothing-reports',
  'raw-materials',
  'bill-of-materials',
  'production',
  'finished-goods',
  'production-tracking',
];
