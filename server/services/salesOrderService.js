import { SalesOrder, Product, Customer } from '../models/index.js'
import { ApiError } from '../utils/ApiError.js'
import { withTransaction } from '../config/db.js'
import { applyStockChange } from './inventoryService.js'
import { getNextInvoiceNumber } from './invoiceSequenceService.js'
import { withIdempotency } from '../utils/idempotency.js'
import { toObjectId, toNumber, assert } from '../validators/assert.js'

function scoped(businessId, extra = {}) {
  return { business: toObjectId(businessId, 'business'), ...extra }
}

async function buildItems(businessId, rawItems) {
  assert(Array.isArray(rawItems) && rawItems.length > 0, 'Add at least one product with a valid quantity and price.')
  assert(new Set(rawItems.map((item) => String(item.productId))).size === rawItems.length, 'Each product can appear only once in an order.')
  const products = await Product.find(scoped(businessId, { _id: { $in: rawItems.map((i) => toObjectId(i.productId, 'product id')) } }))
  const byId = new Map(products.map((product) => [String(product._id), product]))

  return rawItems.map((item) => {
    const product = byId.get(String(item.productId))
    if (!product) throw ApiError.badRequest('One of the selected products does not exist.')
    const quantity = toNumber(item.quantity, 'Quantity', { min: 1 })
    const sellingPrice = toNumber(item.sellingPrice, 'Selling price', { min: 0 })
    const discount = toNumber(item.discount ?? 0, 'Discount', { min: 0 })
    const tax = toNumber(item.tax ?? 0, 'Tax', { min: 0 })
    const total = Math.max(0, quantity * sellingPrice - discount + tax)
    const costPrice = Number(product.purchasePrice || 0)
    const costStatus = costPrice > 0 ? 'verified' : 'missing'
    return {
      productId: product._id,
      productName: product.name,
      quantity,
      sellingPrice,
      costPrice,
      costStatus,
      discount,
      tax,
      total,
    }
  })
}

function totals(items) {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.sellingPrice, 0)
  const discount = items.reduce((sum, item) => sum + item.discount, 0)
  const tax = items.reduce((sum, item) => sum + item.tax, 0)
  return { subtotal, discount, tax, totalAmount: subtotal - discount + tax }
}

export async function listOrders(businessId, query = {}) {
  const filter = scoped(businessId)
  if (query.status && query.status !== 'all') filter.status = query.status
  if (query.search) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    filter.$or = [{ orderNumber: rx }, { customerName: rx }, { status: rx }]
  }
  const docs = await SalesOrder.find(filter).sort('-createdAt')
  return docs.map((doc) => doc.toJSON())
}

export async function getOrder(businessId, id) {
  const doc = await SalesOrder.findOne(scoped(businessId, { _id: toObjectId(id, 'order id') }))
  if (!doc) throw ApiError.notFound('Sales order not found.')
  return doc.toJSON()
}

export async function createOrder(businessId, payload, createdBy, { idempotencyKey = null, req = null } = {}) {
  const bId = toObjectId(businessId, 'business')
  return withTransaction(async (session) => {
    return withIdempotency({
      session,
      businessId: bId,
      userId: req?.auth?.userId || null,
      scope: 'sales_order_create',
      key: idempotencyKey,
      payload,
      responseStatus: 201,
      handler: async (tx) => {
        const customer = await Customer.findOne(scoped(bId, { _id: toObjectId(payload.customerId, 'customer id') })).session(tx)
        assert(customer, 'Add a customer before creating an order.')
        const items = await buildItems(bId, payload.items)
        const seq = await getNextInvoiceNumber(tx, bId, {
          series: 'SO',
          prefix: 'SO-',
          startingNumber: 1001,
        })
        const [doc] = await SalesOrder.create([{
          business: bId,
          orderNumber: seq.invoiceNumber,
          customerId: customer._id,
          customerName: customer.name,
          items,
          ...totals(items),
          status: 'Pending',
          paymentStatus: 'Unpaid',
          notes: (payload.notes || '').trim(),
          createdBy,
        }], { session: tx })
        return doc.toJSON()
      },
    })
  })
}

export async function updateOrder(businessId, id, payload) {
  const doc = await SalesOrder.findOne(scoped(businessId, { _id: toObjectId(id, 'order id') }))
  if (!doc) throw ApiError.notFound('Sales order not found.')
  assert(!['Completed', 'Cancelled'].includes(doc.status), `A ${doc.status.toLowerCase()} order cannot be edited.`)

  if (payload.customerId) {
    const customer = await Customer.findOne(scoped(businessId, { _id: toObjectId(payload.customerId, 'customer id') }))
    assert(customer, 'Select a valid customer.')
    doc.customerId = customer._id
    doc.customerName = customer.name
  }
  if (payload.items) {
    doc.items = await buildItems(businessId, payload.items)
    Object.assign(doc, totals(doc.items))
  }
  if (payload.notes !== undefined) doc.notes = payload.notes.trim()
  await doc.save()
  return doc.toJSON()
}

export async function completeOrder(businessId, id, createdBy, { idempotencyKey = null, req = null } = {}) {
  const bId = toObjectId(businessId, 'business')
  const orderId = toObjectId(id, 'order id')
  return withTransaction(async (session) => {
    return withIdempotency({
      session,
      businessId: bId,
      userId: req?.auth?.userId || null,
      scope: 'sales_order_complete',
      key: idempotencyKey,
      payload: { orderId },
      responseStatus: 200,
      handler: async (tx) => {
        await tx.query(
          `SELECT id FROM sales_orders WHERE business_id = $1 AND id = $2 FOR UPDATE`,
          [bId, orderId],
        )
        const doc = await SalesOrder.findOne(scoped(bId, { _id: orderId })).session(tx)
        if (!doc) throw ApiError.notFound('Sales order not found.')
        if (doc.status === 'Completed') return doc.toJSON()
        assert(doc.status !== 'Cancelled', 'A cancelled order cannot be completed.')

        // Sort items by productId ascending to prevent deadlocks across concurrent orders
        const sortedItems = [...doc.items].sort((a, b) => String(a.productId).localeCompare(String(b.productId)))
        for (const item of sortedItems) {
          await applyStockChange(
            {
              businessId: bId,
              productId: item.productId,
              variantId: item.variantId || null,
              type: 'stock_out',
              quantity: item.quantity,
              reason: 'Completed Sale',
              referenceId: String(doc._id),
              createdBy,
            },
            tx,
          )
        }
        doc.status = 'Completed'
        await doc.save({ session: tx })
        return doc.toJSON()
      },
    })
  })
}

export async function cancelOrder(businessId, id) {
  const bId = toObjectId(businessId, 'business')
  const orderId = toObjectId(id, 'order id')
  return withTransaction(async (session) => {
    await session.query(
      `SELECT id FROM sales_orders WHERE business_id = $1 AND id = $2 FOR UPDATE`,
      [bId, orderId],
    )
    const doc = await SalesOrder.findOne(scoped(bId, { _id: orderId })).session(session)
    if (!doc) throw ApiError.notFound('Sales order not found.')
    assert(doc.status !== 'Completed', 'A completed order cannot be cancelled.')
    doc.status = 'Cancelled'
    doc.cancelledAt = new Date().toISOString()
    await doc.save({ session })
    return doc.toJSON()
  })
}

export const salesOrderService = { listOrders, getOrder, createOrder, updateOrder, completeOrder, cancelOrder }
