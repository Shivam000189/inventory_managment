import crypto from 'node:crypto'
import { Receiving, PurchaseOrder } from '../models/index.js'
import { withTransaction } from '../config/db.js'
import { applyStockChange } from './inventoryService.js'
import { withIdempotency } from '../utils/idempotency.js'
import { audit } from '../utils/audit.js'
import { toObjectId, toNumber, assert } from '../validators/assert.js'

function scoped(businessId, extra = {}) {
  return { business: toObjectId(businessId, 'business'), ...extra }
}

function receivedForItem(receivings, productId, variantId = null) {
  return receivings.reduce(
    (sum, receiving) => sum + (receiving.items.find((item) => String(item.productId) === String(productId) && String(item.variantId || '') === String(variantId || ''))?.receivedQuantity || 0),
    0,
  )
}

export async function listReceivings(businessId, query = {}) {
  const filter = scoped(businessId)
  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20))
  const skip = (page - 1) * limit

  const [docs, total] = await Promise.all([
    Receiving.find(filter).sort('-createdAt').skip(skip).limit(limit),
    Receiving.countDocuments(filter),
  ])

  let items = docs.map((doc) => doc.toJSON())
  if (query.search) {
    const term = String(query.search).toLowerCase()
    items = items.filter((item) => (item.receivingId + ' ' + item.purchaseOrderId + ' ' + item.supplierId).toLowerCase().includes(term))
  }
  return {
    items,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
  }
}

/** Pending purchase orders plus each line's already-received quantity. */
export async function pendingOrders(businessId) {
  const orders = await PurchaseOrder.find(scoped(businessId, { status: { $nin: ['Received', 'Cancelled'] } })).sort('-createdAt')
  const receivings = await Receiving.find(scoped(businessId))
  return orders.map((order) => {
    const forOrder = receivings.filter((receiving) => String(receiving.purchaseOrderId) === String(order._id))
    return {
      ...order.toJSON(),
      lines: order.items.map((item) => ({
        productId: String(item.productId),
        variantId: item.variantId ? String(item.variantId) : '', variantSku: item.variantSku, variantSize: item.variantSize, variantColor: item.variantColor,
        productName: item.productName,
        orderedQuantity: item.quantity,
        alreadyReceived: receivedForItem(forOrder, item.productId, item.variantId),
      })),
    }
  })
}

export async function createReceiving(businessId, payload, receivedBy, { idempotencyKey, req } = {}) {
  const bId = toObjectId(businessId, 'business')

  return withTransaction(async (session) => {
    return withIdempotency({
      session,
      businessId: bId,
      userId: req?.auth?.userId || null,
      scope: 'receiving',
      key: idempotencyKey,
      payload,
      responseStatus: 201,
      handler: async (tx) => {
        const poId = toObjectId(payload.purchaseOrderId, 'purchase order id')
        // Lock purchase_order row inside transaction
        await tx.query(
          `SELECT id FROM purchase_orders WHERE business_id = $1 AND id = $2 FOR UPDATE`,
          [bId, poId],
        )

        const order = await PurchaseOrder.findOne(scoped(bId, { _id: poId })).session(tx)
        assert(order, 'Select a valid purchase order.')
        assert(!['Received', 'Cancelled'].includes(order.status), 'This purchase order is already closed.')

        const priorReceivings = await Receiving.find(scoped(bId, { purchaseOrderId: order._id })).session(tx)
        const requestedProductIds = (payload.items || []).map((line) => `${line.productId}:${line.variantId || ''}`)
        assert(new Set(requestedProductIds).size === requestedProductIds.length, 'Each product can appear only once per receiving.')

        const items = (payload.items || []).map((line) => {
          const orderedItem = order.items.find((item) => String(item.productId) === String(line.productId) && String(item.variantId || '') === String(line.variantId || ''))
          assert(orderedItem, 'Only ordered products can be received.')
          const alreadyReceived = receivedForItem(priorReceivings, line.productId, line.variantId)
          const remaining = orderedItem.quantity - alreadyReceived
          const receivedQuantity = toNumber(line.receivedQuantity ?? 0, 'Received quantity', { min: 0, integer: true })
          const damagedQuantity = toNumber(line.damagedQuantity ?? 0, 'Damaged quantity', { min: 0, integer: true })
          const rejectedQuantity = toNumber(line.rejectedQuantity ?? 0, 'Rejected quantity', { min: 0, integer: true })
          assert(receivedQuantity <= remaining, `Received quantity for ${orderedItem.productName} exceeds the remaining ordered quantity.`)
          assert(damagedQuantity + rejectedQuantity <= receivedQuantity, 'Damaged + rejected cannot exceed received quantity.')
          return {
            productId: orderedItem.productId,
            variantId: orderedItem.variantId || null,
            orderedQuantity: orderedItem.quantity,
            receivedQuantity,
            damagedQuantity,
            rejectedQuantity,
            acceptedQuantity: receivedQuantity - damagedQuantity - rejectedQuantity,
            batchNumber: (line.batchNumber || '').trim(),
            expiryDate: line.expiryDate || '',
          }
        })
        assert(items.length > 0, 'Add at least one line to receive.')
        assert(items.some((item) => item.receivedQuantity > 0), 'Enter a received quantity greater than zero.')

        const receivingId = crypto.randomUUID()
        const nowIso = new Date().toISOString()
        await tx.query(
          `INSERT INTO receivings (id, business_id, purchase_order_id, supplier_id, items, received_by, notes, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)`,
          [
            receivingId,
            bId,
            poId,
            order.supplierId ? toObjectId(order.supplierId, 'supplier') : null,
            JSON.stringify(items),
            receivedBy,
            (payload.notes || '').trim(),
            nowIso,
            nowIso,
          ],
        )
        const receiving = {
          _id: receivingId,
          id: receivingId,
          receivingId,
          business: order.business,
          purchaseOrderId: order._id,
          supplierId: order.supplierId,
          items,
          receivedBy,
          notes: (payload.notes || '').trim(),
          createdAt: nowIso,
          updatedAt: nowIso,
        }

        // Lock products in ascending productId order to prevent deadlocks
        const sortedItems = [...items].sort((a, b) => String(a.productId).localeCompare(String(b.productId)))
        for (const item of sortedItems) {
          if (item.acceptedQuantity > 0) {
            if (!item.variantId) {
              await applyStockChange(
                {
                  businessId: bId,
                  productId: item.productId,
                  type: 'stock_in',
                  quantity: item.acceptedQuantity,
                  reason: 'Purchase Receiving',
                  referenceId: receivingId,
                  receivedBy,
                  createdBy: receivedBy,
                },
                tx,
              )
            } else {
              const prodRes = await tx.query(
                `SELECT id, variants FROM products WHERE business_id = $1 AND id = $2 FOR UPDATE`,
                [bId, toObjectId(item.productId, 'product')],
              )
              const prodRow = prodRes.rows[0]
              assert(prodRow, 'Ordered variant no longer exists.')
              const variants = Array.isArray(prodRow.variants) ? [...prodRow.variants] : []
              const vIdx = variants.findIndex((v) => String(v.id || v._id) === String(item.variantId))
              assert(vIdx >= 0, 'Ordered variant no longer exists.')
              const variant = { ...variants[vIdx] }
              const previousStock = Number(variant.currentStock || 0)
              variant.currentStock = previousStock + item.acceptedQuantity
              variants[vIdx] = variant
              const newTotalStock = variants.reduce((sum, v) => sum + Number(v.currentStock || 0), 0)
              await tx.query(
                `UPDATE products SET variants = $1::jsonb, current_stock = $2, updated_at = $3 WHERE id = $4 AND business_id = $5`,
                [JSON.stringify(variants), newTotalStock, nowIso, prodRow.id, bId],
              )
              await tx.query(
                `INSERT INTO stock_transactions
                   (id, business_id, product_id, variant_id, variant_sku, variant_size, variant_color, type, quantity, previous_stock, new_stock, reason, reference_id, created_by, created_at, updated_at)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, 'stock_in', $8, $9, $10, 'Purchase Receiving', $11, $12, $13, $14)`,
                [
                  crypto.randomUUID(),
                  bId,
                  prodRow.id,
                  toObjectId(item.variantId, 'variant'),
                  variant.sku || null,
                  variant.size || null,
                  variant.color || null,
                  item.acceptedQuantity,
                  previousStock,
                  variant.currentStock,
                  receivingId,
                  receivedBy,
                  nowIso,
                  nowIso,
                ],
              )
            }
            if (item.batchNumber) {
              assert(item.expiryDate, `Expiry date is required for batch ${item.batchNumber}.`)
              await tx.query(
                `INSERT INTO product_batches (
                   business_id, product_id, batch_number, expiry_date,
                   current_stock, supplier_id, notes, created_at, updated_at
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                 ON CONFLICT (business_id, product_id, batch_number)
                 DO UPDATE SET
                   current_stock = product_batches.current_stock + EXCLUDED.current_stock,
                   expiry_date = COALESCE(EXCLUDED.expiry_date, product_batches.expiry_date),
                   supplier_id = COALESCE(EXCLUDED.supplier_id, product_batches.supplier_id),
                   updated_at = EXCLUDED.updated_at`,
                [
                  bId,
                  toObjectId(item.productId, 'product'),
                  item.batchNumber,
                  item.expiryDate,
                  item.acceptedQuantity,
                  order.supplierId ? toObjectId(order.supplierId, 'supplier') : null,
                  'Purchase Receiving',
                  nowIso,
                  nowIso,
                ],
              )
            }
          }
        }

        const allReceivings = [...priorReceivings, receiving]
        const fullyReceived = order.items.every((item) => receivedForItem(allReceivings, item.productId, item.variantId) >= item.quantity)
        const prevStatus = order.status
        const nextStatus = fullyReceived ? 'Received' : 'Partially Received'
        await tx.query(
          `UPDATE purchase_orders SET status = $1, updated_at = $2 WHERE id = $3 AND business_id = $4`,
          [nextStatus, nowIso, poId, bId],
        )

        const receivingJson = receiving
        await audit(tx, req, {
          action: 'receiving.create',
          entity: 'receiving',
          entityId: receivingJson.receivingId,
          before: { poId, status: prevStatus },
          after: { status: nextStatus, itemCount: items.length },
        })
        return receivingJson
      },
    })
  })
}

export const receivingService = { listReceivings, pendingOrders, createReceiving }
