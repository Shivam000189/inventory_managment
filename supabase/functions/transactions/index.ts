import { handleCors, jsonOk, jsonError } from '../_shared/cors.ts';
import {
  getSupabaseAdmin,
  authenticateRequest,
  requirePermission,
  requireAnyPermission,
  requireModule,
  type AuthContext,
} from '../_shared/auth.ts';

const toCamel = (key: string) => key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const toSnake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(val: unknown): val is string {
  return typeof val === 'string' && UUID_RE.test(val.trim());
}

function getActorName(auth: AuthContext): string {
  return String(auth.user.name || auth.user.email || auth.user.id || 'System');
}

function mapRowToCamel(row: Record<string, any> | null): any {
  if (!row || typeof row !== 'object') return row;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    out[toCamel(k)] = v;
  }
  if (out.id && !out._id) out._id = out.id;
  return out;
}

const STRIPPED_KEYS = new Set([
  'id',
  '_id',
  'businessId',
  'business_id',
  'business',
  'createdAt',
  'created_at',
  'updatedAt',
  'updated_at',
]);

function mapPayloadToSnake(
  payload: Record<string, any> | undefined,
  allowlist: readonly string[],
): Record<string, any> {
  const allowed = new Set(allowlist);
  const out: Record<string, any> = {};
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    for (const [k, v] of Object.entries(payload)) {
      if (STRIPPED_KEYS.has(k) || v === undefined) continue;
      const snake = toSnake(k);
      if (STRIPPED_KEYS.has(snake) || !allowed.has(snake)) continue;
      out[snake] = v;
    }
  }
  return out;
}

function toCamelProduct(p: Record<string, any>) {
  return {
    id: p.id,
    _id: p.id,
    businessId: p.business_id,
    name: p.name,
    sku: p.sku,
    category: p.category || '',
    brand: p.brand || '',
    unit: p.unit || 'pcs',
    barcode: p.barcode || '',
    genericName: p.generic_name || '',
    manufacturer: p.manufacturer || '',
    batchNumber: p.batch_number || '',
    manufacturingDate: p.manufacturing_date || null,
    expiryDate: p.expiry_date || null,
    mrp: Number(p.mrp ?? 0),
    purchasePrice: Number(p.purchase_price ?? 0),
    sellingPrice: Number(p.selling_price ?? 0),
    wholesalePrice: Number(p.wholesale_price ?? 0),
    wholesaleMinQuantity: Number(p.wholesale_min_quantity ?? 10),
    dealerPrice: Number(p.dealer_price ?? 0),
    currentStock: Number(p.current_stock ?? 0),
    minimumStock: Number(p.minimum_stock ?? 10),
    reorderLevel: Number(p.reorder_level ?? 0),
    warehouse: p.warehouse || '',
    rackLocation: p.rack_location || '',
    supplierId: p.supplier_id || null,
    hsnCode: p.hsn_code || '',
    gstRate: Number(p.gst_rate ?? 0),
    description: p.description || '',
    isActive: p.is_active !== false,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  };
}

function computeBatchStatus(b: Record<string, any>) {
  const stock = Number(b.current_stock ?? 0);
  const exp = b.expiry_date ? new Date(b.expiry_date) : null;
  const days = exp ? Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : 999;
  let status = 'active';
  if (stock <= 0) status = 'depleted';
  else if (days < 0) status = 'expired';
  else if (days <= 30) status = 'critical_expiry';
  else if (days <= 90) status = 'expiring_soon';
  return { daysUntilExpiry: days, status };
}

async function computeRequestFingerprint(payload: unknown): Promise<string> {
  const raw = JSON.stringify(payload ?? {});
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getIdempotencyKey(req: Request, body?: Record<string, any>): string | null {
  const headerKey = req.headers.get('idempotency-key')?.trim();
  if (headerKey) return headerKey;
  const bodyKey = typeof body?.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  return bodyKey || null;
}

function handleRpcError(error: { message?: string } | null, req: Request): Response {
  const msg = String(error?.message || '');
  const match = msg.match(
    /^(INVALID_INPUT|NOT_FOUND|BUSINESS_INACTIVE|INVALID_STATE|INSUFFICIENT_STOCK|INSUFFICIENT_NON_EXPIRED_STOCK|INSUFFICIENT_BATCH_STOCK|IDEMPOTENCY_CONFLICT|OVER_RETURN|OVER_REFUND|DUPLICATE_BATCH):\s*(.+)$/,
  );
  if (match) {
    const [, code, detail] = match;
    const statusMap: Record<string, number> = {
      INVALID_INPUT: 400,
      NOT_FOUND: 404,
      BUSINESS_INACTIVE: 403,
      INVALID_STATE: 400,
      INSUFFICIENT_STOCK: 400,
      INSUFFICIENT_NON_EXPIRED_STOCK: 400,
      INSUFFICIENT_BATCH_STOCK: 400,
      IDEMPOTENCY_CONFLICT: 409,
      OVER_RETURN: 400,
      OVER_REFUND: 400,
      DUPLICATE_BATCH: 409,
    };
    return jsonError(detail, statusMap[code] || 400, undefined, req);
  }
  console.error('[transactions rpc error]', error);
  return jsonError('Transaction could not be completed.', 500, undefined, req);
}

function handleDbError(error: { code?: string; message?: string } | null, req: Request, fallback = 'Request failed.'): Response {
  console.error('[transactions db error]', error);
  if (error?.code === '23505') return jsonError('A record with these details already exists.', 409, undefined, req);
  if (error?.code === '23503') return jsonError('Referenced record not found.', 400, undefined, req);
  if (error?.code === '23514' || error?.code === '22P02') return jsonError('Invalid field value.', 400, undefined, req);
  return jsonError(fallback, 400, undefined, req);
}

function normalizeInventoryOperation(raw: unknown): 'stock_in' | 'stock_out' | 'adjustment' | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const clean = raw.trim().toLowerCase().replace(/[\s\-_]+/g, '_');
  const map: Record<string, 'stock_in' | 'stock_out' | 'adjustment'> = {
    stock_in: 'stock_in',
    stockin: 'stock_in',
    inward: 'stock_in',
    in: 'stock_in',
    receive: 'stock_in',
    receiving: 'stock_in',
    stock_out: 'stock_out',
    stockout: 'stock_out',
    outward: 'stock_out',
    out: 'stock_out',
    issue: 'stock_out',
    dispatch: 'stock_out',
    adjustment: 'adjustment',
    adjust: 'adjustment',
    stock_adjustment: 'adjustment',
  };
  return map[clean] || null;
}

function permissionForInventoryOperation(op: 'stock_in' | 'stock_out' | 'adjustment'): string {
  switch (op) {
    case 'stock_in':
      return 'stock_in';
    case 'stock_out':
      return 'stock_out';
    case 'adjustment':
      return 'edit_product';
  }
}

const BUSINESS_UPDATE_FIELDS = [
  'name',
  'phone',
  'email',
  'address',
  'city',
  'state',
  'country',
  'currency',
  'gstin',
  'settings',
] as const;

const RESOURCE_CONFIG: Record<
  string,
  {
    table: string;
    module: string;
    readPerms: string[];
    createPerms: string[];
    updatePerms: string[];
    deletePerms: string[];
    createFields: readonly string[];
    updateFields: readonly string[];
  }
> = {
  products: {
    table: 'products',
    module: 'products',
    readPerms: ['view_inventory'],
    createPerms: ['create_product'],
    updatePerms: ['edit_product'],
    deletePerms: ['delete_product'],
    createFields: [
      'name', 'sku', 'category', 'brand', 'generic_name', 'manufacturer',
      'batch_number', 'manufacturing_date', 'expiry_date', 'mrp', 'model',
      'serial_number', 'imei', 'warranty_months', 'size', 'dimensions',
      'material', 'color', 'weight', 'description', 'purchase_price',
      'selling_price', 'wholesale_price', 'wholesale_min_quantity',
      'dealer_price', 'barcode', 'hsn_code', 'gst_rate', 'current_stock',
      'minimum_stock', 'reorder_level', 'warehouse', 'rack_location',
      'conversion_factor', 'purchase_unit', 'unit', 'supplier', 'supplier_id',
      'is_active',
    ],
    updateFields: [
      'name', 'sku', 'category', 'brand', 'generic_name', 'manufacturer',
      'batch_number', 'manufacturing_date', 'expiry_date', 'mrp', 'model',
      'serial_number', 'imei', 'warranty_months', 'size', 'dimensions',
      'material', 'color', 'weight', 'description', 'purchase_price',
      'selling_price', 'wholesale_price', 'wholesale_min_quantity',
      'dealer_price', 'barcode', 'hsn_code', 'gst_rate',
      'minimum_stock', 'reorder_level', 'warehouse', 'rack_location',
      'conversion_factor', 'purchase_unit', 'unit', 'supplier', 'supplier_id',
      'is_active',
    ],
  },
  suppliers: {
    table: 'suppliers',
    module: 'suppliers',
    readPerms: ['view_inventory', 'manage_suppliers'],
    createPerms: ['manage_suppliers', 'edit_product'],
    updatePerms: ['manage_suppliers', 'edit_product'],
    deletePerms: ['manage_suppliers', 'edit_product'],
    createFields: [
      'supplier_name', 'normalized_name', 'contact_person', 'phone', 'email',
      'address', 'city', 'state', 'tax_number', 'payment_terms', 'status', 'notes',
    ],
    updateFields: [
      'supplier_name', 'normalized_name', 'contact_person', 'phone', 'email',
      'address', 'city', 'state', 'tax_number', 'payment_terms', 'status', 'notes',
    ],
  },
  customers: {
    table: 'customers',
    module: 'customers',
    readPerms: ['create_order', 'view_reports', 'manage_customers'],
    createPerms: ['manage_customers', 'create_order'],
    updatePerms: ['manage_customers', 'create_order'],
    deletePerms: ['manage_customers'],
    createFields: [
      'name', 'phone', 'email', 'address', 'city', 'state', 'gstin',
      'customer_type', 'credit_limit', 'payment_terms', 'notes', 'status',
    ],
    updateFields: [
      'name', 'phone', 'email', 'address', 'city', 'state', 'gstin',
      'customer_type', 'credit_limit', 'payment_terms', 'notes', 'status',
    ],
  },
  prescriptions: {
    table: 'prescriptions',
    module: 'prescriptions',
    readPerms: ['view_prescriptions'],
    createPerms: ['manage_prescriptions'],
    updatePerms: ['manage_prescriptions'],
    deletePerms: ['manage_prescriptions'],
    createFields: [
      'prescription_number', 'doctor_name', 'doctor_reg_number', 'hospital_name',
      'patient_name', 'patient_phone', 'patient_age', 'patient_gender',
      'prescription_date', 'diagnosis', 'notes', 'sales_order_id', 'items', 'status',
    ],
    updateFields: [
      'doctor_name', 'doctor_reg_number', 'hospital_name',
      'patient_name', 'patient_phone', 'patient_age', 'patient_gender',
      'prescription_date', 'diagnosis', 'notes', 'sales_order_id', 'items', 'status',
    ],
  },
  'purchase-orders': {
    table: 'purchase_orders',
    module: 'purchases',
    readPerms: ['view_inventory', 'manage_replenishment', 'manage_purchase_orders'],
    createPerms: ['manage_purchase_orders', 'manage_replenishment'],
    updatePerms: ['manage_purchase_orders', 'manage_replenishment'],
    deletePerms: ['manage_purchase_orders', 'manage_replenishment'],
    createFields: [
      'order_number', 'supplier_id', 'supplier_name', 'items', 'subtotal',
      'discount', 'tax', 'shipping_charges', 'total_amount', 'status',
      'expected_delivery_date', 'notes',
    ],
    updateFields: [
      'supplier_id', 'supplier_name', 'items', 'subtotal', 'discount', 'tax',
      'shipping_charges', 'total_amount', 'expected_delivery_date', 'notes',
    ],
  },
  'sales-orders': {
    table: 'sales_orders',
    module: 'sales',
    readPerms: ['create_order'],
    createPerms: ['create_order'],
    updatePerms: ['create_order'],
    deletePerms: ['create_order'],
    createFields: [
      'order_number', 'channel', 'billing_type', 'customer_id', 'customer_name',
      'customer_snapshot', 'items', 'subtotal', 'discount', 'tax', 'cgst', 'sgst',
      'igst', 'offer_discount', 'promotion_id', 'promotion_name', 'coupon_code',
      'round_off', 'total_amount', 'notes',
    ],
    updateFields: [
      'customer_id', 'customer_name', 'customer_snapshot', 'notes',
    ],
  },
  receiving: {
    table: 'receivings',
    module: 'purchases',
    readPerms: ['stock_in'],
    createPerms: ['stock_in'],
    updatePerms: ['stock_in'],
    deletePerms: ['stock_in'],
    createFields: [],
    updateFields: [],
  },
  returns: {
    table: 'returns',
    module: 'sales',
    readPerms: ['view_returns', 'create_order'],
    createPerms: ['complete_returns', 'create_order'],
    updatePerms: ['cancel_returns'],
    deletePerms: ['cancel_returns'],
    createFields: [],
    updateFields: [],
  },
  payments: {
    table: 'payments',
    module: 'payments',
    readPerms: ['view_reports', 'create_order', 'manage_payments'],
    createPerms: ['manage_payments', 'create_order', 'process_pos_sale'],
    updatePerms: ['manage_payments'],
    deletePerms: ['manage_payments'],
    createFields: [
      'type', 'reference_id', 'reference_model', 'amount', 'payment_method',
      'payment_date', 'notes', 'transaction_reference', 'offer_code',
    ],
    updateFields: ['notes'],
  },
};

async function assertTenantOwnership(
  admin: ReturnType<typeof getSupabaseAdmin>,
  table: string,
  id: unknown,
  businessId: string,
  label: string,
): Promise<string | null> {
  if (id === undefined || id === null || id === '') return null;
  if (!isUuid(id)) return `Invalid ${label} ID.`;
  const { data } = await admin
    .from(table)
    .select('id')
    .eq('business_id', businessId)
    .eq('id', id)
    .maybeSingle();
  if (!data) return `${label} not found in this business.`;
  return null;
}

async function validateResourceForeignKeys(
  admin: ReturnType<typeof getSupabaseAdmin>,
  resource: string,
  row: Record<string, any>,
  businessId: string,
): Promise<string | null> {
  if (row.supplier_id) {
    const err = await assertTenantOwnership(admin, 'suppliers', row.supplier_id, businessId, 'Supplier');
    if (err) return err;
  }
  if (row.customer_id) {
    const err = await assertTenantOwnership(admin, 'customers', row.customer_id, businessId, 'Customer');
    if (err) return err;
  }
  if (row.promotion_id) {
    const err = await assertTenantOwnership(admin, 'promotions', row.promotion_id, businessId, 'Promotion');
    if (err) return err;
  }
  if (row.sales_order_id) {
    const err = await assertTenantOwnership(admin, 'sales_orders', row.sales_order_id, businessId, 'Sales order');
    if (err) return err;
  }
  if (resource === 'payments' && row.reference_id) {
    const refTable = row.reference_model === 'PurchaseOrder' ? 'purchase_orders' : 'sales_orders';
    const err = await assertTenantOwnership(admin, refTable, row.reference_id, businessId, 'Order reference');
    if (err) return err;
  }
  if ((resource === 'purchase-orders' || resource === 'sales-orders') && Array.isArray(row.items)) {
    for (const item of row.items) {
      const pid = item?.productId || item?.product;
      if (pid) {
        const err = await assertTenantOwnership(admin, 'products', pid, businessId, 'Product');
        if (err) return err;
      }
    }
  }
  return null;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequest(req);
  if (!auth) return jsonError('Unauthorized', 401, undefined, req);
  const businessId = auth.user.business_id;
  if (!businessId) return jsonError('No active business workspace.', 403, undefined, req);

  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/transactions/, '').replace(/^\/transactions/, '') || '/';
  const admin = getSupabaseAdmin();
  const actorName = getActorName(auth);

  try {
    // --- BUSINESSES/ME ---
    if (path === '/businesses/me') {
      if (req.method === 'GET') {
        const permErr = requirePermission(auth, 'view_dashboard', req);
        if (permErr) return permErr;
        const { data, error } = await admin.from('businesses').select('*').eq('id', businessId).single();
        if (error) return handleDbError(error, req, 'Failed to load business.');
        return jsonOk(mapRowToCamel(data), 200, req);
      }
      if (req.method === 'PATCH' || req.method === 'PUT') {
        const permErr = requirePermission(auth, 'manage_users', req);
        if (permErr) return permErr;
        const body = await req.json().catch(() => ({}));
        const update = mapPayloadToSnake(body, BUSINESS_UPDATE_FIELDS);
        if (Object.keys(update).length === 0) {
          return jsonError('No valid business fields provided.', 400, undefined, req);
        }
        const { data, error } = await admin
          .from('businesses')
          .update(update)
          .eq('id', businessId)
          .select('*')
          .single();
        if (error) return handleDbError(error, req, 'Failed to update business.');
        return jsonOk(mapRowToCamel(data), 200, req);
      }
    }

    // --- NOTIFICATIONS (recipient-scoped) ---
    if (req.method === 'GET' && path === '/notifications') {
      const { data, error } = await admin
        .from('notifications')
        .select('*')
        .eq('business_id', businessId)
        .eq('recipient_id', auth.user.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) return handleDbError(error, req, 'Failed to load notifications.');
      return jsonOk((data || []).map(mapRowToCamel), 200, req);
    }
    if (req.method === 'PATCH' && path === '/notifications/read-all') {
      const { error } = await admin
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('business_id', businessId)
        .eq('recipient_id', auth.user.id)
        .is('read_at', null);
      if (error) return handleDbError(error, req, 'Failed to update notifications.');
      return jsonOk({ ok: true }, 200, req);
    }
    if (req.method === 'PATCH' && path.match(/^\/notifications\/[^/]+\/read$/)) {
      const id = path.split('/')[2];
      const { data, error } = await admin
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('business_id', businessId)
        .eq('recipient_id', auth.user.id)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) return handleDbError(error, req, 'Failed to update notification.');
      if (!data) return jsonError('Notification not found.', 404, undefined, req);
      return jsonOk(mapRowToCamel(data), 200, req);
    }
    if (req.method === 'DELETE' && path.match(/^\/notifications\/[^/]+$/)) {
      const id = path.split('/')[2];
      const { error } = await admin
        .from('notifications')
        .delete()
        .eq('business_id', businessId)
        .eq('recipient_id', auth.user.id)
        .eq('id', id);
      if (error) return handleDbError(error, req, 'Failed to delete notification.');
      return jsonOk({ ok: true }, 200, req);
    }

    // --- POS ---
    if (path.startsWith('/pos')) {
      const modErr = requireModule(auth, 'pos', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'process_pos_sale', req);
      if (permErr) return permErr;

      if (req.method === 'GET' && path === '/pos/catalog') {
        const { data, error } = await admin
          .from('products')
          .select('*')
          .eq('business_id', businessId)
          .eq('is_active', true)
          .order('name');
        if (error) return handleDbError(error, req, 'Failed to load POS catalog.');
        return jsonOk((data || []).map(toCamelProduct), 200, req);
      }

      if (req.method === 'GET' && path === '/pos/customers') {
        const { data, error } = await admin
          .from('customers')
          .select('*')
          .eq('business_id', businessId)
          .order('name');
        if (error) return handleDbError(error, req, 'Failed to load customers.');
        return jsonOk((data || []).map(mapRowToCamel), 200, req);
      }

      if (req.method === 'GET' && path === '/pos/invoices') {
        const { data, error } = await admin
          .from('sales_orders')
          .select('*')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .limit(100);
        if (error) return handleDbError(error, req, 'Failed to load invoices.');
        return jsonOk((data || []).map(mapRowToCamel), 200, req);
      }

      if (req.method === 'GET' && path.startsWith('/pos/invoices/')) {
        const id = path.replace('/pos/invoices/', '');
        const { data, error } = await admin
          .from('sales_orders')
          .select('*')
          .eq('business_id', businessId)
          .eq('id', id)
          .maybeSingle();
        if (error || !data) return jsonError('Invoice not found', 404, undefined, req);
        return jsonOk(mapRowToCamel(data), 200, req);
      }

      if (req.method === 'POST' && path === '/pos/checkout') {
        const body = await req.json().catch(() => ({}));
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) return jsonError('Cart items are required.', 400, undefined, req);

        const normalizedItems = [];
        for (const item of items) {
          const productId = item?.productId || item?.product || item?.id;
          const quantity = Number(item?.quantity);
          if (!isUuid(productId) || !Number.isFinite(quantity) || quantity <= 0) {
            return jsonError('Each cart item requires a valid productId and positive quantity.', 400, undefined, req);
          }
          const entry: Record<string, any> = { productId, quantity };
          if (item?.unitPrice !== undefined && item?.unitPrice !== null) {
            const up = Number(item.unitPrice);
            if (!Number.isFinite(up) || up < 0) {
              return jsonError('Invalid unitPrice in cart item.', 400, undefined, req);
            }
            entry.unitPrice = up;
          }
          normalizedItems.push(entry);
        }

        const allowPriceOverride = auth.permissions.includes('override_pos_price');
        const idempotencyKey = getIdempotencyKey(req, body);
        const fingerprint = await computeRequestFingerprint({
          items: normalizedItems,
          customerId: body.customerId || null,
          discount: Number(body.discount || 0),
          tax: Number(body.tax || 0),
          paymentMethod: body.paymentMethod || 'Cash',
        });

        const { data, error } = await admin.rpc('rpc_pos_checkout', {
          p_business_id: businessId,
          p_actor_id: auth.user.id,
          p_actor_name: actorName,
          p_items: normalizedItems,
          p_customer_id: isUuid(body.customerId) ? body.customerId : null,
          p_customer_name: String(body.customerName || 'Walk-in Customer'),
          p_discount: Number(body.discount || 0),
          p_tax: Number(body.tax || 0),
          p_payment_method: String(body.paymentMethod || 'Cash'),
          p_allow_price_override: allowPriceOverride,
          p_idempotency_key: idempotencyKey,
          p_request_fingerprint: fingerprint,
          p_notes: String(body.notes || ''),
        });
        if (error) return handleRpcError(error, req);
        const status = data?.idempotentReplay ? 200 : 201;
        return jsonOk(mapRowToCamel(data?.order), status, req);
      }
    }

    // --- INVENTORY TRANSACTIONS & OPERATIONS ---
    if (req.method === 'GET' && (path === '/inventory/transactions' || path === '/inventory/history')) {
      const modErr = requireModule(auth, 'inventory', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'view_inventory', req);
      if (permErr) return permErr;

      const { data, error } = await admin
        .from('stock_transactions')
        .select('*, products(name, sku)')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) return handleDbError(error, req, 'Failed to load inventory transactions.');
      return jsonOk((data || []).map(mapRowToCamel), 200, req);
    }

    if (req.method === 'POST' && (path === '/inventory/operations' || path === '/inventory/movements')) {
      const modErr = requireModule(auth, 'inventory', req);
      if (modErr) return modErr;

      const body = await req.json().catch(() => ({}));
      const rawOp = body.section || body.operation || body.type || 'stock_in';
      const op = normalizeInventoryOperation(rawOp);
      if (!op) return jsonError('Invalid inventory operation type.', 400, undefined, req);

      const permErr = requirePermission(auth, permissionForInventoryOperation(op), req);
      if (permErr) return permErr;

      const productId = body.productId || body.product;
      const qty = Number(body.quantity ?? 0);
      if (!isUuid(productId) || (!Number.isFinite(qty) || (op !== 'adjustment' && qty <= 0))) {
        return jsonError('Valid productId and positive quantity are required.', 400, undefined, req);
      }
      if (op === 'adjustment' && body.newStock !== undefined && (!Number.isFinite(Number(body.newStock)) || Number(body.newStock) < 0)) {
        return jsonError('newStock must be a non-negative number.', 400, undefined, req);
      }

      const idempotencyKey = getIdempotencyKey(req, body);
      const fingerprint = await computeRequestFingerprint({
        productId,
        type: op,
        quantity: qty,
        newStock: body.newStock ?? null,
        batchNumber: body.batchNumber || '',
      });

      const { data, error } = await admin.rpc('rpc_inventory_operation', {
        p_business_id: businessId,
        p_actor_id: auth.user.id,
        p_actor_name: actorName,
        p_product_id: productId,
        p_type: op,
        p_quantity: qty,
        p_new_stock: body.newStock !== undefined && body.newStock !== null ? Number(body.newStock) : null,
        p_reason: String(body.reason || op),
        p_reference_id: String(body.referenceId || ''),
        p_batch_number: String(body.batchNumber || ''),
        p_expiry_date: body.expiryDate || null,
        p_warehouse: String(body.warehouse || ''),
        p_rack_location: String(body.rackLocation || ''),
        p_unit_cost: body.unitCost !== undefined && body.unitCost !== null ? Number(body.unitCost) : null,
        p_idempotency_key: idempotencyKey,
        p_request_fingerprint: fingerprint,
      });
      if (error) return handleRpcError(error, req);
      const status = data?.idempotentReplay ? 200 : 201;
      return jsonOk(mapRowToCamel(data?.transaction), status, req);
    }

    // --- BATCHES ---
    if (path.startsWith('/batches')) {
      const modErr = requireModule(auth, 'batches', req);
      if (modErr) return modErr;

      if (req.method === 'GET' && path === '/batches') {
        const permErr = requirePermission(auth, 'view_batches', req);
        if (permErr) return permErr;

        const { data, error } = await admin
          .from('product_batches')
          .select('*, products(name, sku, category, generic_name, manufacturer, unit)')
          .eq('business_id', businessId)
          .order('expiry_date', { ascending: true });
        if (error) return handleDbError(error, req, 'Failed to load batches.');
        const mapped = (data || []).map((b: any) => ({
          id: b.id,
          businessId: b.business_id,
          productId: b.product_id,
          productName: b.products?.name || '',
          productSku: b.products?.sku || '',
          category: b.products?.category || '',
          genericName: b.products?.generic_name || '',
          manufacturer: b.products?.manufacturer || '',
          unit: b.products?.unit || 'strip',
          batchNumber: b.batch_number,
          manufacturingDate: b.manufacturing_date,
          expiryDate: b.expiry_date,
          mrp: Number(b.mrp ?? 0),
          purchasePrice: Number(b.purchase_price ?? 0),
          sellingPrice: Number(b.selling_price ?? 0),
          currentStock: Number(b.current_stock ?? 0),
          notes: b.notes || '',
          createdAt: b.created_at,
          updatedAt: b.updated_at,
          ...computeBatchStatus(b),
        }));
        return jsonOk(mapped, 200, req);
      }

      if (req.method === 'GET' && path === '/batches/summary') {
        const permErr = requirePermission(auth, 'view_batches', req);
        if (permErr) return permErr;

        const { data, error } = await admin.from('product_batches').select('*').eq('business_id', businessId);
        if (error) return handleDbError(error, req, 'Failed to load batch summary.');
        const rows = data || [];
        let expiredLots = 0, expiredStockUnits = 0, expiring30DaysLots = 0, expiring30DaysUnits = 0, expiring60DaysLots = 0, expiring60DaysUnits = 0, totalUnits = 0, activeLots = 0;
        for (const b of rows) {
          const qty = Number(b.current_stock ?? 0);
          const { daysUntilExpiry, status } = computeBatchStatus(b);
          totalUnits += qty;
          if (status !== 'depleted') activeLots += 1;
          if (daysUntilExpiry < 0 && qty > 0) {
            expiredLots += 1;
            expiredStockUnits += qty;
          } else if (daysUntilExpiry <= 30 && qty > 0) {
            expiring30DaysLots += 1;
            expiring30DaysUnits += qty;
          } else if (daysUntilExpiry <= 60 && qty > 0) {
            expiring60DaysLots += 1;
            expiring60DaysUnits += qty;
          }
        }
        const healthyUnits = Math.max(0, totalUnits - expiredStockUnits);
        const healthMeter = totalUnits > 0 ? Math.round((healthyUnits / totalUnits) * 100) : 100;
        return jsonOk({
          totalLots: rows.length,
          activeLots,
          expiredLots,
          expiredStockUnits,
          expiring30DaysLots,
          expiring30DaysUnits,
          expiring60DaysLots,
          expiring60DaysUnits,
          totalUnits,
          healthyUnits,
          healthMeter,
        }, 200, req);
      }

      if (req.method === 'POST' && path === '/batches') {
        const permErr = requirePermission(auth, 'manage_batches', req);
        if (permErr) return permErr;

        const body = await req.json().catch(() => ({}));
        const qty = Number(body.quantity ?? 0);
        if (!isUuid(body.productId) || !body.batchNumber || !body.expiryDate || !Number.isFinite(qty) || qty < 0) {
          return jsonError('productId, batchNumber, expiryDate, and non-negative quantity are required.', 400, undefined, req);
        }

        const idempotencyKey = getIdempotencyKey(req, body);
        const fingerprint = await computeRequestFingerprint({
          productId: body.productId,
          batchNumber: body.batchNumber,
          expiryDate: body.expiryDate,
          quantity: qty,
        });

        const { data, error } = await admin.rpc('rpc_create_batch', {
          p_business_id: businessId,
          p_actor_id: auth.user.id,
          p_actor_name: actorName,
          p_product_id: body.productId,
          p_batch_number: String(body.batchNumber).trim(),
          p_expiry_date: body.expiryDate,
          p_quantity: qty,
          p_manufacturing_date: body.manufacturingDate || null,
          p_mrp: Number(body.mrp ?? 0),
          p_purchase_price: Number(body.purchasePrice ?? 0),
          p_selling_price: Number(body.sellingPrice ?? 0),
          p_supplier_id: isUuid(body.supplierId) ? body.supplierId : null,
          p_notes: String(body.notes || ''),
          p_idempotency_key: idempotencyKey,
          p_request_fingerprint: fingerprint,
        });
        if (error) return handleRpcError(error, req);
        const status = data?.idempotentReplay ? 200 : 201;
        return jsonOk(mapRowToCamel(data?.batch), status, req);
      }

      if (req.method === 'POST' && path.match(/^\/batches\/[^/]+\/dispose$/)) {
        const permErr = requirePermission(auth, 'dispose_batches', req);
        if (permErr) return permErr;

        const id = path.split('/')[2];
        if (!isUuid(id)) return jsonError('Invalid batch ID.', 400, undefined, req);
        const body = await req.json().catch(() => ({}));
        const qty = Number(body.quantity ?? 1);
        if (!Number.isFinite(qty) || qty <= 0) {
          return jsonError('Positive quantity is required.', 400, undefined, req);
        }

        const idempotencyKey = getIdempotencyKey(req, body);
        const fingerprint = await computeRequestFingerprint({
          batchId: id,
          quantity: qty,
          reason: body.reason || 'Batch Disposal',
        });

        const { data, error } = await admin.rpc('rpc_dispose_batch', {
          p_business_id: businessId,
          p_batch_id: id,
          p_actor_id: auth.user.id,
          p_actor_name: actorName,
          p_quantity: qty,
          p_reason: String(body.reason || 'Batch Disposal'),
          p_idempotency_key: idempotencyKey,
          p_request_fingerprint: fingerprint,
        });
        if (error) return handleRpcError(error, req);
        return jsonOk({
          success: true,
          message: 'Batch stock disposed.',
          batch: mapRowToCamel(data?.batch),
          product: data?.product,
        }, 200, req);
      }
    }

    // --- REPORTS SUMMARY ---
    if (req.method === 'GET' && path === '/reports/summary') {
      const modErr = requireModule(auth, 'reports', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'view_reports', req);
      if (permErr) return permErr;

      const [{ data: products }, { data: sales }, { data: purchases }] = await Promise.all([
        admin.from('products').select('id, current_stock, purchase_price, selling_price, minimum_stock').eq('business_id', businessId),
        admin.from('sales_orders').select('id, total_amount, created_at, status').eq('business_id', businessId),
        admin.from('purchase_orders').select('id, total_amount, created_at, status').eq('business_id', businessId),
      ]);
      return jsonOk({
        totalProducts: (products || []).length,
        totalSales: (sales || []).reduce((sum: number, s: any) => sum + Number(s.total_amount || 0), 0),
        totalPurchases: (purchases || []).reduce((sum: number, p: any) => sum + Number(p.total_amount || 0), 0),
        lowStockCount: (products || []).filter((p: any) => Number(p.current_stock || 0) <= Number(p.minimum_stock || 10)).length,
      }, 200, req);
    }

    // --- PURCHASE ORDERS & RECEIVING (GRN) ---
    if ((req.method === 'PATCH' || req.method === 'POST') && path.match(/^\/purchase-orders\/[^/]+\/status$/)) {
      const modErr = requireModule(auth, 'purchases', req);
      if (modErr) return modErr;
      const permErr = requireAnyPermission(auth, ['manage_purchase_orders', 'manage_replenishment'], req);
      if (permErr) return permErr;

      const id = path.split('/')[2];
      const body = await req.json().catch(() => ({}));
      const allowedStatuses = new Set(['Draft', 'Pending', 'Approved', 'Ordered', 'Partially Received', 'Received', 'Cancelled']);
      if (!allowedStatuses.has(String(body.status || ''))) {
        return jsonError('Invalid purchase order status.', 400, undefined, req);
      }

      const { data, error } = await admin
        .from('purchase_orders')
        .update({ status: body.status })
        .eq('business_id', businessId)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) return handleDbError(error, req, 'Failed to update purchase order status.');
      if (!data) return jsonError('Purchase order not found.', 404, undefined, req);
      return jsonOk(mapRowToCamel(data), 200, req);
    }

    if (req.method === 'GET' && path === '/receiving/pending-orders') {
      const modErr = requireModule(auth, 'purchases', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'stock_in', req);
      if (permErr) return permErr;

      const { data, error } = await admin
        .from('purchase_orders')
        .select('*')
        .eq('business_id', businessId)
        .in('status', ['Pending', 'Approved', 'Ordered', 'Partially Received'])
        .order('created_at', { ascending: false });
      if (error) return handleDbError(error, req, 'Failed to load pending purchase orders.');
      return jsonOk((data || []).map(mapRowToCamel), 200, req);
    }

    if (req.method === 'POST' && path === '/receiving') {
      const modErr = requireModule(auth, 'purchases', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'stock_in', req);
      if (permErr) return permErr;

      const body = await req.json().catch(() => ({}));
      const poId = body.purchaseOrderId || body.purchaseOrder;
      const items = Array.isArray(body.items) ? body.items : [];
      if (!isUuid(poId) || items.length === 0) {
        return jsonError('Valid purchaseOrderId and items are required.', 400, undefined, req);
      }

      const normalizedItems = items.map((item: any) => ({
        productId: item?.productId || item?.product,
        receivedQuantity: Number(item?.receivedQuantity ?? item?.quantity ?? 0),
        unitCost: item?.unitCost !== undefined ? Number(item.unitCost) : undefined,
        batchNumber: item?.batchNumber || undefined,
        expiryDate: item?.expiryDate || undefined,
        manufacturingDate: item?.manufacturingDate || undefined,
        mrp: item?.mrp !== undefined ? Number(item.mrp) : undefined,
      }));

      const idempotencyKey = getIdempotencyKey(req, body);
      const fingerprint = await computeRequestFingerprint({
        purchaseOrderId: poId,
        items: normalizedItems,
        partial: Boolean(body.partial),
      });

      const { data, error } = await admin.rpc('rpc_receive_purchase_order', {
        p_business_id: businessId,
        p_purchase_order_id: poId,
        p_actor_id: auth.user.id,
        p_actor_name: actorName,
        p_items: normalizedItems,
        p_partial: Boolean(body.partial),
        p_notes: String(body.notes || ''),
        p_idempotency_key: idempotencyKey,
        p_request_fingerprint: fingerprint,
      });
      if (error) return handleRpcError(error, req);
      const status = data?.idempotentReplay ? 200 : 201;
      return jsonOk(mapRowToCamel(data?.receiving), status, req);
    }

    // --- SALES ORDERS COMPLETE / CANCEL ---
    if (req.method === 'PATCH' && path.match(/^\/sales-orders\/[^/]+\/(complete|cancel)$/)) {
      const modErr = requireModule(auth, 'sales', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'create_order', req);
      if (permErr) return permErr;

      const parts = path.split('/');
      const id = parts[2];
      const action = parts[3];
      if (!isUuid(id)) return jsonError('Invalid sales order ID.', 400, undefined, req);

      const rpcName = action === 'complete' ? 'rpc_sales_order_complete' : 'rpc_sales_order_cancel';
      const { data, error } = await admin.rpc(rpcName, {
        p_business_id: businessId,
        p_order_id: id,
        p_actor_id: auth.user.id,
        p_actor_name: actorName,
      });
      if (error) return handleRpcError(error, req);
      return jsonOk(mapRowToCamel(data?.order), 200, req);
    }

    // --- RETURNS & REFUNDS ---
    if (req.method === 'GET' && path === '/returns/eligible-orders/list') {
      const modErr = requireModule(auth, 'sales', req);
      if (modErr) return modErr;
      const permErr = requireAnyPermission(auth, ['create_returns', 'create_order'], req);
      if (permErr) return permErr;

      const type = url.searchParams.get('type') || 'sale';
      const tableName = type === 'purchase' ? 'purchase_orders' : 'sales_orders';
      const { data, error } = await admin
        .from(tableName)
        .select('*')
        .eq('business_id', businessId)
        .neq('status', 'Cancelled')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) return handleDbError(error, req, 'Failed to load eligible orders.');
      return jsonOk((data || []).map(mapRowToCamel), 200, req);
    }

    if (req.method === 'POST' && path === '/returns') {
      const modErr = requireModule(auth, 'sales', req);
      if (modErr) return modErr;
      const permErr = requireAnyPermission(auth, ['complete_returns', 'create_order'], req);
      if (permErr) return permErr;

      const body = await req.json().catch(() => ({}));
      const type = body.type === 'purchase' ? 'purchase' : 'sale';
      const qty = Number(body.quantity ?? 0);
      const productId = body.productId || body.product;
      if (!isUuid(body.orderId) || !isUuid(productId) || !Number.isFinite(qty) || qty <= 0) {
        return jsonError('Valid orderId, productId, and positive quantity are required.', 400, undefined, req);
      }

      const idempotencyKey = getIdempotencyKey(req, body);
      const fingerprint = await computeRequestFingerprint({
        type,
        orderId: body.orderId,
        productId,
        quantity: qty,
        condition: body.condition || 'Sellable',
      });

      const { data, error } = await admin.rpc('rpc_create_return', {
        p_business_id: businessId,
        p_actor_id: auth.user.id,
        p_actor_name: actorName,
        p_type: type,
        p_order_id: body.orderId,
        p_product_id: productId,
        p_quantity: qty,
        p_condition: String(body.condition || 'Sellable'),
        p_inventory_action: String(body.inventoryAction || (body.condition === 'Sellable' || !body.condition ? 'sellable' : 'other')),
        p_reason: String(body.reason || 'Other'),
        p_reason_details: String(body.reasonDetails || ''),
        p_idempotency_key: idempotencyKey,
        p_request_fingerprint: fingerprint,
      });
      if (error) return handleRpcError(error, req);
      const status = data?.idempotentReplay ? 200 : 201;
      return jsonOk(mapRowToCamel(data?.returnRecord), status, req);
    }

    if (req.method === 'POST' && path.match(/^\/returns\/[^/]+\/refunds$/)) {
      const modErr = requireModule(auth, 'sales', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'process_refunds', req);
      if (permErr) return permErr;

      const returnId = path.split('/')[2];
      if (!isUuid(returnId)) return jsonError('Invalid return ID.', 400, undefined, req);

      const body = await req.json().catch(() => ({}));
      const idempotencyKey = getIdempotencyKey(req, body);
      if (!idempotencyKey) {
        return jsonError('Idempotency-Key header is required for refunds.', 400, undefined, req);
      }

      const amount = body.amount !== undefined && body.amount !== null ? Number(body.amount) : null;
      if (amount !== null && (!Number.isFinite(amount) || amount <= 0)) {
        return jsonError('Refund amount must be positive.', 400, undefined, req);
      }

      const fingerprint = await computeRequestFingerprint({
        returnId,
        amount,
        method: body.method || 'Cash',
      });

      const { data, error } = await admin.rpc('rpc_create_refund', {
        p_business_id: businessId,
        p_return_id: returnId,
        p_actor_id: auth.user.id,
        p_actor_name: actorName,
        p_amount: amount,
        p_method: String(body.method || 'Cash'),
        p_notes: String(body.notes || ''),
        p_transaction_reference: String(body.transactionReference || ''),
        p_idempotency_key: idempotencyKey,
        p_request_fingerprint: fingerprint,
      });
      if (error) return handleRpcError(error, req);
      const status = data?.idempotentReplay ? 200 : 201;
      return jsonOk(mapRowToCamel(data?.refund), status, req);
    }

    if (req.method === 'PATCH' && path.match(/^\/returns\/[^/]+\/refunds\/[^/]+$/)) {
      const modErr = requireModule(auth, 'sales', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'process_refunds', req);
      if (permErr) return permErr;

      const parts = path.split('/');
      const returnId = parts[2];
      const refundId = parts[4];
      const body = await req.json().catch(() => ({}));
      const allowedRefundStatuses = new Set(['Pending', 'Refunded', 'Failed', 'Cancelled']);
      if (body.status && !allowedRefundStatuses.has(String(body.status))) {
        return jsonError('Invalid refund status.', 400, undefined, req);
      }

      const { data, error } = await admin
        .from('refunds')
        .update({
          ...(body.status ? { status: body.status } : {}),
          ...(body.notes !== undefined ? { notes: String(body.notes) } : {}),
        })
        .eq('business_id', businessId)
        .eq('return_id', returnId)
        .eq('id', refundId)
        .select('*')
        .maybeSingle();
      if (error) return handleDbError(error, req, 'Failed to update refund.');
      if (!data) return jsonError('Refund record not found.', 404, undefined, req);
      return jsonOk(mapRowToCamel(data), 200, req);
    }

    if (req.method === 'PATCH' && path.match(/^\/returns\/[^/]+\/cancel$/)) {
      const modErr = requireModule(auth, 'sales', req);
      if (modErr) return modErr;
      const permErr = requirePermission(auth, 'cancel_returns', req);
      if (permErr) return permErr;

      const returnId = path.split('/')[2];
      const { data, error } = await admin
        .from('returns')
        .update({ status: 'Cancelled', cancelled_at: new Date().toISOString() })
        .eq('business_id', businessId)
        .eq('id', returnId)
        .select('*')
        .maybeSingle();
      if (error) return handleDbError(error, req, 'Failed to cancel return.');
      if (!data) return jsonError('Return record not found.', 404, undefined, req);
      return jsonOk(mapRowToCamel(data), 200, req);
    }

    // --- PRODUCT BULK IMPORT ---
    if (path.startsWith('/product-imports')) {
      const modErr = requireModule(auth, 'products', req);
      if (modErr) return modErr;
      const createPermErr = requirePermission(auth, 'create_product', req);
      if (createPermErr) return createPermErr;
      const stockInPermErr = requirePermission(auth, 'stock_in', req);
      if (stockInPermErr) return stockInPermErr;

      if (req.method === 'GET' && path === '/product-imports/history') {
        const { data, error } = await admin
          .from('product_imports')
          .select('*')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .limit(50);
        if (error) return handleDbError(error, req, 'Failed to load import history.');
        return jsonOk((data || []).map(mapRowToCamel), 200, req);
      }

      if (req.method === 'POST' && path === '/product-imports/extract') {
        const formData = await req.formData().catch(() => null);
        const file = formData?.get('file');
        if (!file || !(file instanceof File)) return jsonError('No file uploaded.', 400, undefined, req);
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter((l) => l.trim());
        if (lines.length < 2) return jsonOk({ fileName: file.name, rows: [] }, 200, req);
        const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
        const rows = lines.slice(1).map((line) => {
          const vals = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => { obj[h] = vals[i] ?? ''; });
          return obj;
        });
        return jsonOk({ fileName: file.name, headers, rows }, 200, req);
      }

      if (req.method === 'POST' && path === '/product-imports/confirm') {
        const body = await req.json().catch(() => ({}));
        const rows = Array.isArray(body.rows) ? body.rows : [];
        let createdCount = 0;
        let updatedCount = 0;
        const failures: any[] = [];

        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const sku = String(r.sku || r.SKU || '').trim();
          const name = String(r.name || r['Product Name'] || r['Medicine Name'] || '').trim();
          if (!sku || !name) {
            failures.push({ row: i + 1, message: 'Missing SKU or Name' });
            continue;
          }
          const { data: existing } = await admin
            .from('products')
            .select('id')
            .eq('business_id', businessId)
            .eq('sku', sku)
            .maybeSingle();

          const basePayload = {
            sku,
            name,
            category: String(r.category || r.Category || 'General'),
            brand: String(r.brand || r.Brand || ''),
            unit: String(r.unit || r.Unit || 'pcs'),
            purchase_price: Math.max(0, Number(r.purchasePrice ?? r['Purchase Price'] ?? 0)),
            selling_price: Math.max(0, Number(r.sellingPrice ?? r['Selling Price'] ?? 0)),
            mrp: Math.max(0, Number(r.mrp ?? r.MRP ?? 0)),
            gst_rate: Math.max(0, Number(r.gstRate ?? r['GST %'] ?? 0)),
            hsn_code: String(r.hsnCode ?? r['HSN Code'] ?? ''),
            barcode: String(r.barcode ?? r.Barcode ?? ''),
            generic_name: String(r.genericName ?? r['Generic / Salt Name'] ?? ''),
            manufacturer: String(r.manufacturer ?? r.Manufacturer ?? ''),
            description: String(r.description ?? r.Description ?? ''),
          };

          const importStock = Number(r.stock ?? r.currentStock ?? r['Stock (Quantity)'] ?? 0);

          if (existing) {
            const { error: updErr } = await admin
              .from('products')
              .update(basePayload)
              .eq('business_id', businessId)
              .eq('id', existing.id);
            if (updErr) {
              failures.push({ row: i + 1, message: 'Failed to update product' });
              continue;
            }
            if (Number.isFinite(importStock) && importStock > 0) {
              const { error: stockErr } = await admin.rpc('rpc_inventory_operation', {
                p_business_id: businessId,
                p_actor_id: auth.user.id,
                p_actor_name: actorName,
                p_product_id: existing.id,
                p_type: 'stock_in',
                p_quantity: importStock,
                p_reason: 'Bulk Product Import',
              });
              if (stockErr) {
                failures.push({ row: i + 1, message: 'Product updated but stock import failed' });
                continue;
              }
            }
            updatedCount++;
          } else {
            const { data: inserted, error: insErr } = await admin
              .from('products')
              .insert({
                ...basePayload,
                business_id: businessId,
                current_stock: 0,
              })
              .select('id')
              .single();
            if (insErr || !inserted) {
              failures.push({ row: i + 1, message: 'Failed to create product' });
              continue;
            }
            if (Number.isFinite(importStock) && importStock > 0) {
              await admin.rpc('rpc_inventory_operation', {
                p_business_id: businessId,
                p_actor_id: auth.user.id,
                p_actor_name: actorName,
                p_product_id: inserted.id,
                p_type: 'stock_in',
                p_quantity: importStock,
                p_reason: 'Bulk Product Import (Initial Stock)',
              });
            }
            createdCount++;
          }
        }

        const { data: imp } = await admin
          .from('product_imports')
          .insert({
            business_id: businessId,
            file_name: body.fileName || 'import.csv',
            file_type: body.fileType === 'xlsx' || body.fileType === 'pdf' ? body.fileType : 'csv',
            imported_by: auth.user.id,
            imported_by_name: actorName,
            status: failures.length === 0 ? 'completed' : createdCount + updatedCount > 0 ? 'partial' : 'failed',
            total_rows: rows.length,
            created_count: createdCount,
            updated_count: updatedCount,
            failed_count: failures.length,
            failures,
          })
          .select('*')
          .single();

        return jsonOk({
          createdCount,
          updatedCount,
          failedCount: failures.length,
          failures,
          importRecord: imp ? mapRowToCamel(imp) : null,
        }, 201, req);
      }
    }

    // --- GENERIC TENANT CRUD ---
    const segments = path.split('/').filter(Boolean);
    const resource = segments[0];
    const cfg = RESOURCE_CONFIG[resource];
    if (cfg) {
      const modErr = requireModule(auth, cfg.module, req);
      if (modErr) return modErr;

      const id = segments[1];
      const action = segments[2];

      if (req.method === 'GET' && !id) {
        const permErr = requireAnyPermission(auth, cfg.readPerms, req);
        if (permErr) return permErr;

        const { data, error } = await admin
          .from(cfg.table)
          .select('*')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .limit(500);
        if (error) return handleDbError(error, req, 'Failed to list records.');
        return jsonOk(resource === 'products' ? (data || []).map(toCamelProduct) : (data || []).map(mapRowToCamel), 200, req);
      }

      if (req.method === 'GET' && id) {
        const permErr = requireAnyPermission(auth, cfg.readPerms, req);
        if (permErr) return permErr;

        const { data, error } = await admin
          .from(cfg.table)
          .select('*')
          .eq('business_id', businessId)
          .eq('id', id)
          .maybeSingle();
        if (error || !data) return jsonError('Record not found', 404, undefined, req);
        return jsonOk(resource === 'products' ? toCamelProduct(data) : mapRowToCamel(data), 200, req);
      }

      if (req.method === 'POST' && !id) {
        const permErr = requireAnyPermission(auth, cfg.createPerms, req);
        if (permErr) return permErr;

        if (cfg.createFields.length === 0) {
          return jsonError('Direct creation is not supported for this resource.', 405, undefined, req);
        }

        const body = await req.json().catch(() => ({}));
        const row = mapPayloadToSnake(body, cfg.createFields);
        row.business_id = businessId;

        if (resource === 'suppliers' && row.supplier_name && !row.normalized_name) {
          row.normalized_name = String(row.supplier_name).trim().toLowerCase();
        }
        if (resource === 'purchase-orders' || resource === 'sales-orders') {
          row.created_by = actorName;
        }
        if (resource === 'sales-orders') {
          row.status = 'Pending';
        }
        if (resource === 'payments') {
          row.recorded_by = actorName;
        }

        const fkErr = await validateResourceForeignKeys(admin, resource, row, businessId);
        if (fkErr) return jsonError(fkErr, 400, undefined, req);

        const { data, error } = await admin.from(cfg.table).insert(row).select('*').single();
        if (error) return handleDbError(error, req, 'Failed to create record.');
        return jsonOk(resource === 'products' ? toCamelProduct(data) : mapRowToCamel(data), 201, req);
      }

      if ((req.method === 'PUT' || req.method === 'PATCH') && id && !action) {
        const permErr = requireAnyPermission(auth, cfg.updatePerms, req);
        if (permErr) return permErr;

        if (cfg.updateFields.length === 0) {
          return jsonError('Direct update is not supported for this resource.', 405, undefined, req);
        }

        const body = await req.json().catch(() => ({}));
        const row = mapPayloadToSnake(body, cfg.updateFields);
        if (Object.keys(row).length === 0) {
          return jsonError('No valid fields provided for update.', 400, undefined, req);
        }

        if (resource === 'suppliers' && row.supplier_name && !row.normalized_name) {
          row.normalized_name = String(row.supplier_name).trim().toLowerCase();
        }

        const fkErr = await validateResourceForeignKeys(admin, resource, row, businessId);
        if (fkErr) return jsonError(fkErr, 400, undefined, req);

        const { data, error } = await admin
          .from(cfg.table)
          .update(row)
          .eq('business_id', businessId)
          .eq('id', id)
          .select('*')
          .maybeSingle();
        if (error) return handleDbError(error, req, 'Failed to update record.');
        if (!data) return jsonError('Record not found.', 404, undefined, req);
        return jsonOk(resource === 'products' ? toCamelProduct(data) : mapRowToCamel(data), 200, req);
      }

      if (req.method === 'PATCH' && id && action === 'archive') {
        const permErr = requireAnyPermission(auth, cfg.updatePerms, req);
        if (permErr) return permErr;

        let archivePatch: Record<string, any> | null = null;
        if (resource === 'products') archivePatch = { is_active: false };
        else if (resource === 'suppliers' || resource === 'customers') archivePatch = { status: 'archived' };
        if (!archivePatch) {
          return jsonError('Archive is not supported for this resource.', 405, undefined, req);
        }

        const { data, error } = await admin
          .from(cfg.table)
          .update(archivePatch)
          .eq('business_id', businessId)
          .eq('id', id)
          .select('*')
          .maybeSingle();
        if (error) return handleDbError(error, req, 'Failed to archive record.');
        if (!data) return jsonError('Record not found.', 404, undefined, req);
        return jsonOk(resource === 'products' ? toCamelProduct(data) : mapRowToCamel(data), 200, req);
      }

      if (req.method === 'DELETE' && id) {
        const permErr = requireAnyPermission(auth, cfg.deletePerms, req);
        if (permErr) return permErr;

        const { error } = await admin.from(cfg.table).delete().eq('business_id', businessId).eq('id', id);
        if (error) return handleDbError(error, req, 'Failed to delete record.');
        return jsonOk({ deleted: true, id }, 200, req);
      }
    }

    return jsonError(`Unhandled transaction route: ${req.method} ${path}`, 404, undefined, req);
  } catch (err) {
    console.error('[transactions edge function error]', err);
    return jsonError('Internal server error', 500, undefined, req);
  }
});
