import { Receiving, PurchaseOrder, Product, StockTransaction } from '../models/index.js'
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

        const [receiving] = await Receiving.create(
          [
            {
              business: order.business,
              purchaseOrderId: order._id,
              supplierId: order.supplierId,
              items,
              receivedBy,
              notes: (payload.notes || '').trim(),
            },
          ],
          { session: tx },
        )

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
                  referenceId: String(receiving._id),
                  receivedBy,
                  createdBy: receivedBy,
                },
                tx,
              )
            } else {
              const product = await Product.findOne(scoped(bId, { _id: item.productId, 'variants._id': item.variantId })).session(tx)
              assert(product, 'Ordered variant no longer exists.')
              const variant = product.variants.id(item.variantId)
              const previousStock = variant.currentStock
              variant.currentStock += item.acceptedQuantity
              product.currentStock = product.variants.reduce((sum, v) => sum + v.currentStock, 0)
              await product.save({ session: tx })
              await StockTransaction.create([{ business: product.business, productId: product._id, variantId: variant._id, variantSku: variant.sku, variantSize: variant.size, variantColor: variant.color, type: 'stock_in', quantity: item.acceptedQuantity, previousStock, newStock: variant.currentStock, reason: 'Purchase Receiving', referenceId: String(receiving._id), createdBy: receivedBy }], { session: tx })
            }
          }
        }

        const allReceivings = [...priorReceivings, receiving]
        const fullyReceived = order.items.every((item) => receivedForItem(allReceivings, item.productId, item.variantId) >= item.quantity)
        const prevStatus = order.status
        order.status = fullyReceived ? 'Received' : 'Partially Received'
        await order.save({ session: tx })

        const receivingJson = receiving.toJSON()
        await audit(tx, req, {
          action: 'receiving.create',
          entity: 'receiving',
          entityId: receivingJson.receivingId || String(receiving._id),
          before: { poId, status: prevStatus },
          after: { status: order.status, itemCount: items.length },
        })
        return receivingJson
      },
    })
  })
}

export const receivingService = { listReceivings, pendingOrders, createReceiving }
