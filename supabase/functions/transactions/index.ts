import { handleCors, jsonOk, jsonError } from '../_shared/cors.ts';
import { getSupabaseAdmin, authenticateRequest } from '../_shared/auth.ts';

const toCamel = (key: string) => key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const toSnake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function mapRowToCamel(row: Record<string, any> | null): any {
  if (!row || typeof row !== 'object') return row;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    out[toCamel(k)] = v;
  }
  if (out.id && !out._id) out._id = out.id;
  return out;
}

function mapPayloadToSnake(payload: Record<string, any> | undefined, businessId?: string | null): Record<string, any> {
  const out: Record<string, any> = {};
  if (payload && typeof payload === 'object') {
    for (const [k, v] of Object.entries(payload)) {
      if (k === 'id' || k === '_id' || k === 'businessId' || v === undefined) continue;
      out[toSnake(k)] = v;
    }
  }
  if (businessId) out.business_id = businessId;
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
    currentStock: Number(p.current_stock ?? 0),
    minimumStock: Number(p.minimum_stock ?? 10),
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

const RESOURCE_TABLE_MAP: Record<string, string> = {
  products: 'products',
  suppliers: 'suppliers',
  customers: 'customers',
  prescriptions: 'prescriptions',
  'purchase-orders': 'purchase_orders',
  'sales-orders': 'sales_orders',
  receiving: 'receivings',
  returns: 'returns',
  payments: 'payments',
};

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequest(req);
  if (!auth) return jsonError('Unauthorized', 401);
  const businessId = auth.user.business_id;
  if (!businessId) return jsonError('No active business workspace.', 403);

  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/transactions/, '').replace(/^\/transactions/, '') || '/';
  const admin = getSupabaseAdmin();

  try {
    // --- BUSINESSES/ME ---
    if (path === '/businesses/me') {
      if (req.method === 'GET') {
        const { data, error } = await admin.from('businesses').select('*').eq('id', businessId).single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(mapRowToCamel(data));
      }
      if (req.method === 'PATCH' || req.method === 'PUT') {
        const body = await req.json().catch(() => ({}));
        const update = mapPayloadToSnake(body);
        const { data, error } = await admin.from('businesses').update(update).eq('id', businessId).select('*').single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(mapRowToCamel(data));
      }
    }

    // --- NOTIFICATIONS ---
    if (req.method === 'GET' && path === '/notifications') {
      const { data, error } = await admin
        .from('notifications')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) return jsonError(error.message, 400);
      return jsonOk((data || []).map(mapRowToCamel));
    }
    if (req.method === 'PATCH' && path === '/notifications/read-all') {
      const { error } = await admin.from('notifications').update({ is_read: true }).eq('business_id', businessId);
      if (error) return jsonError(error.message, 400);
      return jsonOk({ ok: true });
    }
    if (req.method === 'PATCH' && path.match(/^\/notifications\/[^/]+\/read$/)) {
      const id = path.split('/')[2];
      const { data, error } = await admin
        .from('notifications')
        .update({ is_read: true })
        .eq('business_id', businessId)
        .eq('id', id)
        .select('*')
        .single();
      if (error) return jsonError(error.message, 400);
      return jsonOk(mapRowToCamel(data));
    }
    if (req.method === 'DELETE' && path.match(/^\/notifications\/[^/]+$/)) {
      const id = path.split('/')[2];
      const { error } = await admin.from('notifications').delete().eq('business_id', businessId).eq('id', id);
      if (error) return jsonError(error.message, 400);
      return jsonOk({ ok: true });
    }

    // --- POS ---
    if (req.method === 'GET' && path === '/pos/catalog') {
      const { data, error } = await admin
        .from('products')
        .select('*')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .order('name');
      if (error) return jsonError(error.message, 500);
      return jsonOk((data || []).map(toCamelProduct));
    }

    if (req.method === 'GET' && path === '/pos/customers') {
      const { data, error } = await admin.from('customers').select('*').eq('business_id', businessId).order('name');
      if (error) return jsonError(error.message, 500);
      return jsonOk((data || []).map(mapRowToCamel));
    }

    if (req.method === 'GET' && path === '/pos/invoices') {
      const { data, error } = await admin
        .from('sales_orders')
        .select('*')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) return jsonError(error.message, 500);
      return jsonOk((data || []).map(mapRowToCamel));
    }

    if (req.method === 'GET' && path.startsWith('/pos/invoices/')) {
      const id = path.replace('/pos/invoices/', '');
      const { data, error } = await admin
        .from('sales_orders')
        .select('*')
        .eq('business_id', businessId)
        .eq('id', id)
        .maybeSingle();
      if (error || !data) return jsonError('Invoice not found', 404);
      return jsonOk(mapRowToCamel(data));
    }

    if (req.method === 'POST' && path === '/pos/checkout') {
      const body = await req.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items : [];
      if (items.length === 0) return jsonError('Cart items are required.', 400);

      let subtotal = 0;
      const lineItems: any[] = [];
      for (const item of items) {
        const productId = item.productId || item.product || item.id;
        const qty = Math.max(1, Number(item.quantity || 1));
        const { data: prod } = await admin
          .from('products')
          .select('*')
          .eq('business_id', businessId)
          .eq('id', productId)
          .maybeSingle();
        if (!prod) return jsonError(`Product not found: ${productId}`, 404);

        const unitPrice = Number(item.unitPrice ?? prod.selling_price ?? 0);
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        lineItems.push({
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          quantity: qty,
          unitPrice,
          total: lineTotal,
        });

        const nextStock = Math.max(0, Number(prod.current_stock ?? 0) - qty);
        await admin.from('products').update({ current_stock: nextStock }).eq('id', prod.id);
        await admin.from('stock_transactions').insert({
          business_id: businessId,
          product_id: prod.id,
          type: 'OUT',
          quantity: qty,
          previous_stock: prod.current_stock ?? 0,
          new_stock: nextStock,
          reason: 'POS Sale',
          created_by: auth.user.id,
        });
      }

      const discount = Number(body.discount || 0);
      const tax = Number(body.tax || 0);
      const totalAmount = Math.max(0, subtotal - discount + tax);
      const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;

      const { data: order, error: orderErr } = await admin
        .from('sales_orders')
        .insert({
          business_id: businessId,
          order_number: invoiceNumber,
          customer_id: body.customerId || null,
          customer_name: body.customerName || 'Walk-in Customer',
          items: lineItems,
          subtotal,
          discount,
          tax_amount: tax,
          total_amount: totalAmount,
          payment_method: body.paymentMethod || 'Cash',
          payment_status: 'paid',
          status: 'completed',
          source: 'pos',
          created_by: auth.user.id,
        })
        .select('*')
        .single();

      if (orderErr) return jsonError(orderErr.message, 500);
      return jsonOk(mapRowToCamel(order), 201);
    }

    // --- INVENTORY TRANSACTIONS & OPERATIONS ---
    if (req.method === 'GET' && (path === '/inventory/transactions' || path === '/inventory/history')) {
      const { data, error } = await admin
        .from('stock_transactions')
        .select('*, products(name, sku)')
        .eq('business_id', businessId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) return jsonError(error.message, 500);
      return jsonOk((data || []).map(mapRowToCamel));
    }

    if (req.method === 'POST' && (path === '/inventory/operations' || path === '/inventory/movements')) {
      const body = await req.json().catch(() => ({}));
      const productId = body.productId || body.product;
      const qty = Math.abs(Number(body.quantity || 0));
      const type = String(body.type || 'IN').toUpperCase();
      if (!productId || qty <= 0) return jsonError('Valid productId and positive quantity are required.', 400);

      const { data: prod } = await admin
        .from('products')
        .select('*')
        .eq('business_id', businessId)
        .eq('id', productId)
        .maybeSingle();
      if (!prod) return jsonError('Product not found.', 404);

      const prev = Number(prod.current_stock ?? 0);
      const next = type === 'OUT' ? Math.max(0, prev - qty) : type === 'ADJUSTMENT' ? Number(body.newStock ?? prev + qty) : prev + qty;
      await admin.from('products').update({ current_stock: next }).eq('id', prod.id);

      const { data: tx, error } = await admin
        .from('stock_transactions')
        .insert({
          business_id: businessId,
          product_id: prod.id,
          type,
          quantity: qty,
          previous_stock: prev,
          new_stock: next,
          reason: body.reason || type,
          notes: body.notes || '',
          created_by: auth.user.id,
        })
        .select('*')
        .single();
      if (error) return jsonError(error.message, 500);
      return jsonOk(mapRowToCamel(tx), 201);
    }

    // --- BATCHES ---
    if (req.method === 'GET' && path === '/batches') {
      const { data, error } = await admin
        .from('product_batches')
        .select('*, products(name, sku, category, generic_name, manufacturer, unit)')
        .eq('business_id', businessId)
        .order('expiry_date', { ascending: true });
      if (error) return jsonError(error.message, 500);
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
      return jsonOk(mapped);
    }

    if (req.method === 'GET' && path === '/batches/summary') {
      const { data, error } = await admin.from('product_batches').select('*').eq('business_id', businessId);
      if (error) return jsonError(error.message, 500);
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
      });
    }

    if (req.method === 'POST' && path === '/batches') {
      const body = await req.json().catch(() => ({}));
      const { data, error } = await admin
        .from('product_batches')
        .insert({
          business_id: businessId,
          product_id: body.productId,
          batch_number: body.batchNumber,
          manufacturing_date: body.manufacturingDate || null,
          expiry_date: body.expiryDate,
          mrp: Number(body.mrp ?? 0),
          purchase_price: Number(body.purchasePrice ?? 0),
          selling_price: Number(body.sellingPrice ?? 0),
          current_stock: Number(body.quantity ?? 0),
          supplier_id: body.supplierId || null,
          notes: body.notes || '',
        })
        .select('*')
        .single();
      if (error) return jsonError(error.message, 500);
      return jsonOk(mapRowToCamel(data), 201);
    }

    if (req.method === 'POST' && path.match(/^\/batches\/[^/]+\/dispose$/)) {
      const id = path.split('/')[2];
      const body = await req.json().catch(() => ({}));
      const qty = Math.max(1, Number(body.quantity || 1));
      const { data: batch } = await admin
        .from('product_batches')
        .select('*')
        .eq('business_id', businessId)
        .eq('id', id)
        .maybeSingle();
      if (!batch) return jsonError('Batch not found.', 404);

      const nextStock = Math.max(0, Number(batch.current_stock ?? 0) - qty);
      await admin.from('product_batches').update({ current_stock: nextStock }).eq('id', batch.id);
      return jsonOk({ success: true, message: 'Batch stock disposed.' });
    }

    // --- REPORTS SUMMARY ---
    if (req.method === 'GET' && path === '/reports/summary') {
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
      });
    }

    // --- GENERIC TENANT CRUD (products, suppliers, customers, prescriptions, purchase-orders, sales-orders, receiving, returns, payments) ---
    const segments = path.split('/').filter(Boolean);
    const resource = segments[0];
    const table = RESOURCE_TABLE_MAP[resource];
    if (table) {
      const id = segments[1];
      const action = segments[2];

      if (req.method === 'GET' && !id) {
        const { data, error } = await admin
          .from(table)
          .select('*')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false })
          .limit(500);
        if (error) return jsonError(error.message, 400);
        return jsonOk(resource === 'products' ? (data || []).map(toCamelProduct) : (data || []).map(mapRowToCamel));
      }

      if (req.method === 'GET' && id) {
        const { data, error } = await admin
          .from(table)
          .select('*')
          .eq('business_id', businessId)
          .eq('id', id)
          .maybeSingle();
        if (error || !data) return jsonError('Record not found', 404);
        return jsonOk(resource === 'products' ? toCamelProduct(data) : mapRowToCamel(data));
      }

      if (req.method === 'POST' && !id) {
        const body = await req.json().catch(() => ({}));
        const row = mapPayloadToSnake(body, businessId);
        const { data, error } = await admin.from(table).insert(row).select('*').single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(resource === 'products' ? toCamelProduct(data) : mapRowToCamel(data), 201);
      }

      if ((req.method === 'PUT' || req.method === 'PATCH') && id && !action) {
        const body = await req.json().catch(() => ({}));
        const row = mapPayloadToSnake(body);
        const { data, error } = await admin
          .from(table)
          .update(row)
          .eq('business_id', businessId)
          .eq('id', id)
          .select('*')
          .single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(resource === 'products' ? toCamelProduct(data) : mapRowToCamel(data));
      }

      if (req.method === 'PATCH' && id && action === 'archive') {
        const { data, error } = await admin
          .from(table)
          .update({ is_active: false })
          .eq('business_id', businessId)
          .eq('id', id)
          .select('*')
          .single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(mapRowToCamel(data));
      }

      if (req.method === 'DELETE' && id) {
        const { error } = await admin.from(table).delete().eq('business_id', businessId).eq('id', id);
        if (error) return jsonError(error.message, 400);
        return jsonOk({ deleted: true, id });
      }
    }

    return jsonError(`Unhandled transaction route: ${req.method} ${path}`, 404);
  } catch (err) {
    console.error('[transactions edge function error]', err);
    return jsonError('Internal server error', 500);
  }
});
