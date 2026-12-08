import crypto from 'node:crypto'
import { Business, Product, Customer, SalesOrder, Payment, Promotion, Coupon, GiftCard, LoyaltyTransaction, StoreCreditTransaction } from '../models/index.js'
import { withTransaction } from '../config/db.js'
import { applyStockChange } from './inventoryService.js'
import { getNextInvoiceNumber } from './invoiceSequenceService.js'
import { ApiError } from '../utils/ApiError.js'
import { toObjectId, toNumber, assert, isEmail } from '../validators/assert.js'
import { objectIdToUuid } from '../utils/mongoSupabaseMapper.js'

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100
const scoped = (businessId, extra = {}) => ({ business: toObjectId(businessId, 'business'), ...extra })
const PAYMENT_METHODS = ['Cash', 'UPI', 'QR', 'Card', 'Debit Card', 'Credit Card', 'Bank transfer', 'Credit', 'Pay Later', 'Store Credit', 'Gift Card', 'Other']

/**
 * Computes deterministic canonical SHA-256 fingerprint of the core sale payload.
 * Used to verify that a client retrying with the same idempotency key is sending
 * the exact same sale content and not a mutated request.
 */
function computeCheckoutFingerprint(payload) {
  const normalized = {
    items: (payload.items || []).map((it) => ({
      productId: String(it.productId || ''),
      variantId: it.variantId ? String(it.variantId) : '',
      quantity: Number(it.quantity || 0),
      unitPrice: it.unitPrice !== undefined ? Number(it.unitPrice) : '',
    })).sort((a, b) => `${a.productId}:${a.variantId}`.localeCompare(`${b.productId}:${b.variantId}`)),
    customerId: payload.customerId ? String(payload.customerId) : '',
    customerName: String(payload.customerName || '').trim(),
    billingType: payload.billingType === 'wholesale' ? 'wholesale' : 'retail',
    payments: (payload.payments || []).map((p) => ({
      method: String(p.method || ''),
      amount: Number(p.amount || 0),
    })),
    subtotal: Number(payload.subtotal || 0),
    taxTotal: Number(payload.taxTotal || payload.tax || 0),
    discount: Number(payload.discount || 0),
    grandTotal: Number(payload.grandTotal || payload.total || 0),
  }
  return crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex')
}

function getVariant(product, variantId) {
  if (!variantId || !product?.variants?.length) return null
  if (typeof product.variants.id === 'function') {
    return product.variants.id(variantId)
  }
  const idStr = String(variantId?._id || variantId?.id || variantId)
  return product.variants.find((v) => String(v._id || v.id || '') === idStr) || null
}

export async function listCustomers(businessId, query = {}) {
  const filter = scoped(businessId, { status: 'active' })
  if (query.search) filter.$or = ['name', 'phone', 'email', 'gstin'].map((field) => ({ [field]: { $regex: String(query.search).slice(0, 100), $options: 'i' } }))

  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50))
  const skip = (page - 1) * limit

  const [customers, total] = await Promise.all([
    Customer.find(filter).sort('name').skip(skip).limit(limit),
    Customer.countDocuments(filter),
  ])

  const items = customers.map((customer) => customer.toJSON())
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

async function resolveCustomer(businessId, payload, session) {
  if (payload.customerId) {
    try {
      const customer = await Customer.findOne(scoped(businessId, { _id: toObjectId(payload.customerId, 'customer id'), status: 'active' })).session(session)
      if (customer) return customer
    } catch {
      // payload.customerId might not be a valid UUID / ObjectId (e.g. mock ID like 'cust-01')
    }
  }

  const phone = String(payload.newCustomer?.phone || payload.customerPhone || '').trim()
  const name = String(payload.newCustomer?.name || payload.customerName || '').trim()

  if (phone && phone !== '—') {
    const existing = await Customer.findOne(scoped(businessId, { phone })).session(session)
    if (existing) {
      if (name && name.toLowerCase() !== 'walk-in customer' && existing.name !== name) {
        existing.name = name
        await existing.save({ session })
      }
      return existing
    }
  }

  if (name && name.toLowerCase() !== 'walk-in customer') {
    const email = String(payload.newCustomer?.email || '').trim().toLowerCase()
    assert(!email || isEmail(email), 'Enter a valid customer email.')
    const [customer] = await Customer.create([
      {
        business: toObjectId(businessId, 'business'),
        name,
        phone,
        email: email || '',
        state: String(payload.newCustomer?.state || '').trim(),
        gstin: String(payload.newCustomer?.gstin || '').trim().toUpperCase(),
        customerType: payload.billingType === 'wholesale' ? 'wholesale' : 'retail',
        status: 'active',
      },
    ], { session })
    return customer
  }

  return null
}

export async function checkout(businessId, payload, actor, permissions = []) {
  const businessUuid = objectIdToUuid(businessId) || String(businessId)
  const rawKey = payload.idempotencyKey || payload.idempotency_key
  const idempotencyKey = rawKey ? String(rawKey).trim() : ''
  const fingerprint = idempotencyKey ? computeCheckoutFingerprint(payload) : ''

  // 1. Fast-path check outside transaction for already-completed checkout with this idempotency key
  if (idempotencyKey) {
    const existing = await SalesOrder.findOne(scoped(businessId, { idempotencyKey }))
    if (existing) {
      if (existing.requestFingerprint && existing.requestFingerprint !== fingerprint) {
        throw ApiError.conflict('Idempotency key reused with a different checkout payload.')
      }
      const business = await Business.findById(toObjectId(businessId, 'business'))
      return {
        invoice: { ...existing.toJSON(), business: business?.toJSON ? business.toJSON() : business },
        upiPaymentUri: business?.settings?.upiId
          ? `upi://pay?pa=${encodeURIComponent(business.settings.upiId)}&pn=${encodeURIComponent(business.name)}&am=${existing.balanceDue || existing.totalAmount}&cu=INR&tn=${encodeURIComponent(existing.invoiceNumber || existing.orderNumber)}`
          : '',
        idempotentReplay: true,
      }
    }
  }

  const runCheckoutTransaction = async () => {
    return withTransaction(async (session) => {
      // 2. Lock & re-verify idempotency key inside the active transaction
      if (idempotencyKey) {
        const inTxExisting = await session.query(
          'SELECT * FROM sales_orders WHERE business_id = $1 AND idempotency_key = $2 FOR UPDATE',
          [businessUuid, idempotencyKey]
        )
        if (inTxExisting.rows.length > 0) {
          const row = inTxExisting.rows[0]
          if (row.request_fingerprint && row.request_fingerprint !== fingerprint) {
            throw ApiError.conflict('Idempotency key reused with a different checkout payload.')
          }
          const business = await Business.findById(toObjectId(businessId, 'business')).session(session)
          const orderDoc = await SalesOrder.findOne(scoped(businessId, { _id: row.id })).session(session)
          return {
            invoice: { ...orderDoc.toJSON(), business: business.toJSON() },
            upiPaymentUri: business.settings?.upiId
              ? `upi://pay?pa=${encodeURIComponent(business.settings.upiId)}&pn=${encodeURIComponent(business.name)}&am=${row.balance_due || row.total_amount}&cu=INR&tn=${encodeURIComponent(row.invoice_number || row.order_number)}`
              : '',
            idempotentReplay: true,
          }
        }
      }

      const business = await Business.findById(toObjectId(businessId, 'business')).session(session)
    if (!business) throw ApiError.notFound('Business not found.')
    assert(Array.isArray(payload.items) && payload.items.length > 0, 'Add at least one product to the cart.')
    const billingType = payload.billingType === 'wholesale' ? 'wholesale' : 'retail'
    const customer = await resolveCustomer(businessId, payload, session)
    assert(billingType !== 'wholesale' || customer, 'Select or create a customer for wholesale billing.')

    const ids = payload.items.map((item) => toObjectId(item.productId, 'product id'))
    const products = await Product.find(scoped(businessId, { _id: { $in: ids } })).session(session)
    const byId = new Map(products.map((product) => [String(product._id), product]))
    assert(products.length === new Set(ids.map(String)).size, 'One or more cart products are invalid.')

    const items = payload.items.map((raw) => {
      const product = byId.get(String(raw.productId))
      assert(product, 'Product not found in cart.')
      const quantity = toNumber(raw.quantity, 'Quantity', { min: 1, integer: true })
      const variant = raw.variantId ? getVariant(product, raw.variantId) : null
      assert(!raw.variantId || variant?.active !== false, `Selected ${product.name} variant is unavailable.`)
      const available = variant ? variant.currentStock : product.currentStock
      assert(available >= quantity, `${variant?.sku || product.name} has only ${available} unit(s) in stock.`)
      const standardPrice = variant?.sellingPrice ?? (billingType === 'wholesale' && product.wholesalePrice > 0 && quantity >= product.wholesaleMinQuantity ? product.wholesalePrice : product.sellingPrice)
      const requestedPrice = raw.unitPrice === undefined || raw.unitPrice === '' ? standardPrice : toNumber(raw.unitPrice, 'Unit price', { min: 0 })
      const mayOverride = business.settings?.allowPriceOverride === true && permissions.includes('override_pos_price')
      assert(round2(requestedPrice) === round2(standardPrice) || mayOverride, `Price override is not allowed for ${product.name}.`)
      const gross = round2(requestedPrice * quantity)
      const discount = Math.min(gross, round2(toNumber(raw.discount || 0, 'Line discount', { min: 0 })))
      const rawGst = raw.taxRate !== undefined && raw.taxRate !== '' ? raw.taxRate : product.gstRate
      const gstRate = business.settings?.taxEnabled === false ? 0 : (rawGst !== undefined && rawGst !== null && rawGst !== '' ? Number(rawGst) : (business.settings?.defaultGstRate || 0))
      return {
        productId: product._id,
        productName: product.name,
        variantId: variant?._id || variant?.id || null,
        variantSku: variant?.sku || '',
        variantSize: variant?.size || product.size || '',
        variantColor: variant?.color || product.color || '',
        barcode: variant?.barcode || product.barcode || '',
        quantity,
        sellingPrice: requestedPrice,
        discount,
        gstRate,
        hsnCode: product.hsnCode || '',
        gross,
        taxableAmount: round2(gross - discount),
      }
    })

    const subtotal = round2(items.reduce((sum, item) => sum + item.gross, 0))
    const lineDiscount = round2(items.reduce((sum, item) => sum + item.discount, 0))
    const afterLines = round2(subtotal - lineDiscount)
    const global = payload.discount || {}
    const requestedGlobal = global.type === 'percent' ? afterLines * Math.min(100, Math.max(0, Number(global.value) || 0)) / 100 : Math.max(0, Number(global.value) || 0)
    let discount = round2(Math.min(afterLines, requestedGlobal))
    const now = new Date()
    const allPromotions = await Promotion.find(scoped(businessId, { active: true })).session(session)
    const activePromotions = allPromotions.filter((p) => (!p.startDate || new Date(p.startDate) <= now) && (!p.endDate || new Date(p.endDate) >= now))
    const applicablePromotions = activePromotions.filter((promotion) => items.some((item) => (!promotion.productIds.length || promotion.productIds.some((id) => String(id) === String(item.productId))) && (!promotion.categoryNames.length || promotion.categoryNames.includes(byId.get(String(item.productId)).category)) && (!promotion.variantIds.length || promotion.variantIds.some((id) => String(id) === String(item.variantId))) && item.quantity >= promotion.minimumQuantity))
    const promotionValues = applicablePromotions.map((promotion) => {
      const eligible = items.filter((item) => (!promotion.productIds.length || promotion.productIds.some((id) => String(id) === String(item.productId))) && (!promotion.categoryNames.length || promotion.categoryNames.includes(byId.get(String(item.productId)).category)) && (!promotion.variantIds.length || promotion.variantIds.some((id) => String(id) === String(item.variantId))) && item.quantity >= promotion.minimumQuantity)
      const eligibleValue = eligible.reduce((sum, item) => sum + item.taxableAmount, 0)
      let amount = promotion.type === 'fixed' ? promotion.discountValue : eligibleValue * promotion.discountValue / 100
      if (promotion.type === 'buy_x_get_y') amount = eligible.reduce((sum, item) => sum + Math.floor(item.quantity / (promotion.buyQuantity + promotion.getQuantity)) * promotion.getQuantity * item.sellingPrice, 0)
      return { promotion, amount: round2(Math.min(eligibleValue, amount)) }
    })
    const appliedPromotion = promotionValues.sort((a, b) => b.amount - a.amount)[0] || null
    if (appliedPromotion) discount = round2(Math.min(afterLines, discount + appliedPromotion.amount))
    let coupon = null
    let couponDiscount = 0
    if (payload.couponCode) {
      coupon = await Coupon.findOne(scoped(businessId, { code: String(payload.couponCode).trim().toUpperCase() })).session(session)
      assert(coupon?.active, 'Coupon is invalid or disabled.'); assert(!coupon.validFrom || coupon.validFrom <= now, 'Coupon is not valid yet.'); assert(!coupon.validUntil || coupon.validUntil >= now, 'Coupon has expired.'); assert(afterLines >= coupon.minimumOrderValue, `Coupon requires a minimum order of ${coupon.minimumOrderValue}.`); assert(!coupon.totalUsageLimit || coupon.usageCount < coupon.totalUsageLimit, 'Coupon usage limit reached.'); const customerUses = customer ? coupon.usages.filter((u) => String(u.customerId) === String(customer._id)).length : 0; assert(!coupon.perCustomerUsageLimit || customerUses < coupon.perCustomerUsageLimit, 'Customer coupon usage limit reached.'); const eligible = items.filter((item) => (!coupon.productIds.length || coupon.productIds.some((id) => String(id) === String(item.productId))) && (!coupon.categoryNames.length || coupon.categoryNames.includes(byId.get(String(item.productId)).category)) && (!coupon.variantIds.length || coupon.variantIds.some((id) => String(id) === String(item.variantId)))); assert(eligible.length, 'Coupon does not apply to these items.'); const eligibleValue = eligible.reduce((sum, item) => sum + item.taxableAmount, 0); couponDiscount = coupon.discountType === 'percentage' ? eligibleValue * coupon.discountValue / 100 : coupon.discountValue; if (coupon.maximumDiscount) couponDiscount = Math.min(couponDiscount, coupon.maximumDiscount); couponDiscount = round2(Math.min(eligibleValue, couponDiscount)); discount = round2(Math.min(afterLines, discount + couponDiscount))
    }
    const pointsRedeemed = toNumber(payload.loyaltyPointsRedeemed || 0, 'Loyalty points', { min: 0, integer: true })
    assert(!pointsRedeemed || customer, 'Select a customer to redeem loyalty points.')
    assert(!customer || pointsRedeemed <= customer.loyaltyPoints, 'Insufficient loyalty points.')
    const loyaltyDiscount = round2(pointsRedeemed * Number(business.settings?.loyaltyPointValue || 0))
    discount = round2(Math.min(afterLines, discount + loyaltyDiscount))

    const paymentPayload = Array.isArray(payload.payments) && payload.payments.length > 0
      ? payload.payments
      : [{ method: payload.paymentMethod || 'Cash', amount: payload.grandTotal || payload.totalAmount || 0, payFull: true }]

    for (const payment of paymentPayload) assert(PAYMENT_METHODS.includes(payment.method), `Unsupported payment method: ${payment.method}.`)
    const configuredOffers = business.settings?.paymentOffers || []
    // A blank / "Any" offer method applies regardless of how the bill is paid
    // (gift card, cash, …); otherwise a payment line must use the offer's method.
    const offerMethodMatches = (entry) => !entry.paymentMethod || entry.paymentMethod === 'Any' || paymentPayload.some((payment) => payment.method === entry.paymentMethod)
    const offer = configuredOffers.find((entry) => entry.active !== false && entry.code === payload.offerCode && offerMethodMatches(entry) && afterLines >= entry.minimumAmount)
    let offerDiscount = 0
    if (offer) {
      offerDiscount = offer.discountType === 'fixed' ? offer.value : afterLines * offer.value / 100
      if (offer.maximumDiscount > 0) offerDiscount = Math.min(offerDiscount, offer.maximumDiscount)
      offerDiscount = round2(Math.min(afterLines - discount, offerDiscount))
    }

    const taxableBase = round2(Math.max(0, afterLines - discount - offerDiscount))
    const baseBeforeSharedDiscount = items.reduce((sum, item) => sum + item.taxableAmount, 0) || 1
    let tax = 0
    for (const item of items) {
      const share = item.taxableAmount / baseBeforeSharedDiscount
      item.taxableAmount = round2(taxableBase * share)
      item.tax = round2(item.taxableAmount * item.gstRate / 100)
      item.total = round2(item.taxableAmount + item.tax)
      delete item.gross
      tax += item.tax
    }
    tax = round2(tax)
    const interstate = Boolean(customer?.state && business.state && customer.state.trim().toLowerCase() !== business.state.trim().toLowerCase())
    const igst = interstate ? tax : 0
    const cgst = interstate ? 0 : round2(tax / 2)
    const sgst = interstate ? 0 : round2(tax - cgst)
    const unrounded = round2(taxableBase + tax)
    const totalAmount = Math.round(unrounded)
    const roundOff = round2(totalAmount - unrounded)

    const payments = paymentPayload.map((payment) => ({
      method: payment.method || 'Cash',
      amount: round2(Math.max(0, Number(payment.amount) || 0)),
      reference: String(payment.reference || '').trim(),
      payFull: Boolean(payment.payFull),
    }))

    // If a single non-credit payment was made, ensure it pays the full bill if walk-in or intended full payment
    if (payments.length === 1 && !['Credit', 'Pay Later'].includes(payments[0].method)) {
      if (payments[0].payFull || !customer || payments[0].amount === 0 || Math.abs(payments[0].amount - totalAmount) <= Math.max(50, totalAmount * 0.35)) {
        payments[0].amount = totalAmount
      }
    }

    let amountPaid = round2(payments.filter((payment) => !['Credit', 'Pay Later'].includes(payment.method)).reduce((sum, payment) => sum + payment.amount, 0))
    if (amountPaid > totalAmount) {
      // Cash payment change handling: e.g. customer handed ₹500 for a ₹480 bill
      const overpaid = round2(amountPaid - totalAmount)
      const cashOrFirstPayment = payments.find((p) => p.method === 'Cash') || payments[0]
      if (cashOrFirstPayment && cashOrFirstPayment.amount >= overpaid) {
        cashOrFirstPayment.amount = round2(cashOrFirstPayment.amount - overpaid)
      }
      amountPaid = totalAmount
    }
    assert(amountPaid <= totalAmount + 0.001, 'Payment amount cannot exceed the bill total.')
    const balanceDue = round2(totalAmount - amountPaid)
    assert(balanceDue <= 0 || customer, 'Select a customer before creating credit or a partial payment.')
    const paymentStatus = amountPaid >= totalAmount ? 'Paid' : amountPaid > 0 ? 'Partially Paid' : 'Unpaid'
    const seq = await getNextInvoiceNumber(session, businessId, {
      series: 'POS',
      prefix: business.settings?.invoicePrefix,
      startingNumber: business.settings?.startingInvoiceNumber,
    })
    const number = seq.invoiceNumber
    const [order] = await SalesOrder.create([{
      business: business._id, orderNumber: number, invoiceNumber: number, channel: 'POS', billingType,
      customerId: customer?._id || null,
      customerName: customer?.name || payload.customerName || payload.newCustomer?.name || 'Walk-in Customer',
      customerSnapshot: customer
        ? { name: customer.name, phone: customer.phone, email: customer.email, address: customer.address, city: customer.city, state: customer.state, gstin: customer.gstin, customerType: customer.customerType }
        : { name: payload.customerName || payload.newCustomer?.name || 'Walk-in Customer', phone: payload.customerPhone || payload.newCustomer?.phone || '' },
      items, subtotal, discount: round2(lineDiscount + discount), offerDiscount, promotionId: appliedPromotion?.promotion._id || null, promotionName: appliedPromotion?.promotion.name || '', couponCode: coupon?.code || '', tax, cgst, sgst, igst, roundOff, totalAmount,
      status: 'Completed', paymentStatus, notes: String(payload.notes || '').trim(), createdBy: actor.name, cashierId: actor.id,
      cashierName: actor.name, amountPaid, balanceDue, paymentSummary: payments,
      idempotencyKey, requestFingerprint: fingerprint,
    }], { session })

    // Lock products in ascending productId order to prevent deadlocks
    const sortedItems = [...items].sort((a, b) => String(a.productId).localeCompare(String(b.productId)))
    for (const item of sortedItems) {
      await applyStockChange(
        {
          businessId,
          productId: item.productId,
          variantId: item.variantId,
          type: 'stock_out',
          quantity: item.quantity,
          reason: 'POS Sale',
          referenceId: String(order._id),
          createdBy: actor.name,
        },
        session,
      )
    }
    const actualPayments = payments.filter((payment) => payment.amount > 0 && !['Credit', 'Pay Later'].includes(payment.method))
    if (actualPayments.length) await Payment.create(actualPayments.map((payment) => ({ business: business._id, type: 'sale', referenceId: order._id, referenceModel: 'SalesOrder', amount: payment.amount, paymentMethod: payment.method, paymentDate: new Date().toISOString().slice(0, 10), notes: `POS ${number}`, recordedBy: actor.name, transactionReference: payment.reference, offerCode: offer?.code || '' })), { session, ordered: true })
    if (customer) {
      const creditUsed = round2(payments.filter((p) => p.method === 'Store Credit').reduce((n, p) => n + p.amount, 0)); assert(creditUsed <= customer.creditBalance, 'Store credit exceeds the customer balance.'); if (creditUsed) { customer.creditBalance = round2(customer.creditBalance - creditUsed); await StoreCreditTransaction.create([{ business: business._id, customerId: customer._id, orderId: order._id, type: 'Redeem', amount: creditUsed, balanceAfter: customer.creditBalance, processedBy: actor.name }], { session }) }
      if (pointsRedeemed) { customer.loyaltyPoints -= pointsRedeemed; await LoyaltyTransaction.create([{ business: business._id, customerId: customer._id, orderId: order._id, type: 'Redeem', points: pointsRedeemed, balanceAfter: customer.loyaltyPoints, processedBy: actor.name }], { session }) }
      const spendPerPoint = Number(business.settings?.loyaltySpendPerPoint || 0); if (spendPerPoint > 0) { const earned = Math.floor(amountPaid / spendPerPoint); if (earned) { customer.loyaltyPoints += earned; await LoyaltyTransaction.create([{ business: business._id, customerId: customer._id, orderId: order._id, type: 'Earn', points: earned, balanceAfter: customer.loyaltyPoints, processedBy: actor.name }], { session }) } }
      customer.totalPurchases = round2((customer.totalPurchases || 0) + totalAmount)
      customer.outstandingBalance = round2((customer.outstandingBalance || 0) + balanceDue)
      await customer.save({ session })
    }
    for (const payment of payments.filter((p) => p.method === 'Gift Card' && p.amount > 0)) { const card = await GiftCard.findOne(scoped(businessId, { code: payment.reference.toUpperCase(), active: true })).session(session); assert(card && (!card.expiryDate || card.expiryDate >= new Date()), 'Gift card is invalid, expired or disabled.'); assert(!card.customerId || String(card.customerId) === String(customer?._id), 'This gift card belongs to another customer.'); assert(card.currentBalance >= payment.amount, 'Gift card balance is insufficient.'); card.currentBalance = round2(card.currentBalance - payment.amount); card.transactions.push({ type: 'Redeem', amount: payment.amount, balanceAfter: card.currentBalance, orderId: order._id, processedBy: actor.name, createdAt: new Date() }); await card.save({ session }) }
    if (coupon) { coupon.usageCount += 1; coupon.usages.push({ customerId: customer?._id || null, orderId: order._id, discount: couponDiscount, usedAt: new Date() }); await coupon.save({ session }) }
    if (appliedPromotion) { appliedPromotion.promotion.usageCount += 1; appliedPromotion.promotion.discountGranted = round2(appliedPromotion.promotion.discountGranted + appliedPromotion.amount); await appliedPromotion.promotion.save({ session }) }
    const invoice = order.toJSON()
    return { invoice: { ...invoice, business: business.toJSON() }, upiPaymentUri: business.settings?.upiId ? `upi://pay?pa=${encodeURIComponent(business.settings.upiId)}&pn=${encodeURIComponent(business.name)}&am=${balanceDue || totalAmount}&cu=INR&tn=${encodeURIComponent(number)}` : '' }
  })
}

  return runCheckoutTransaction().catch(async (err) => {
    // If a concurrent transaction just committed this exact idempotency key, catch the unique violation
    // (PostgreSQL 23505 with constraint 'uq_sales_orders_idempotency' or MongoDB duplicate key 11000)
    // and retrieve the committed record safely without failing the client.
    const isPgIdempotencyViolation =
      err?.code === '23505' &&
      (err?.constraint === 'uq_sales_orders_idempotency' ||
        (typeof err?.message === 'string' && err.message.includes('uq_sales_orders_idempotency')))
    const isMongoIdempotencyViolation =
      err?.code === 11000 &&
      (err?.keyPattern?.idempotencyKey ||
        (typeof err?.message === 'string' && err.message.includes('idempotencyKey')))

    if ((isPgIdempotencyViolation || isMongoIdempotencyViolation) && idempotencyKey) {
      const existing = await SalesOrder.findOne(scoped(businessId, { idempotencyKey }))
      if (existing) {
        if (existing.requestFingerprint && existing.requestFingerprint !== fingerprint) {
          throw ApiError.conflict('Idempotency key reused with a different checkout payload.')
        }
        const business = await Business.findById(toObjectId(businessId, 'business'))
        return {
          invoice: { ...existing.toJSON(), business: business?.toJSON ? business.toJSON() : business },
          upiPaymentUri: business?.settings?.upiId
            ? `upi://pay?pa=${encodeURIComponent(business.settings.upiId)}&pn=${encodeURIComponent(business.name)}&am=${existing.balanceDue || existing.totalAmount}&cu=INR&tn=${encodeURIComponent(existing.invoiceNumber || existing.orderNumber)}`
            : '',
          idempotentReplay: true,
        }
      }
      // If no matching order exists under this businessId and key, rethrow original error
      throw err
    }
    throw err
  })
}

export async function listInvoices(businessId, query = {}) {
  const filter = scoped(businessId, { channel: 'POS' })
  if (query.search) {
    const term = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    filter.$or = [{ invoiceNumber: new RegExp(term, 'i') }, { customerName: new RegExp(term, 'i') }]
  }

  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20))
  const skip = (page - 1) * limit

  const [docs, total] = await Promise.all([
    SalesOrder.find(filter).sort('-createdAt').skip(skip).limit(limit),
    SalesOrder.countDocuments(filter),
  ])

  const items = docs.map((doc) => doc.toJSON())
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

export async function listCatalog(businessId, query = {}) {
  const filter = scoped(businessId)
  if (query.search) {
    const term = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const rx = new RegExp(term, 'i')
    filter.$or = [{ name: rx }, { sku: rx }, { barcode: rx }, { 'variants.sku': rx }, { 'variants.barcode': rx }, { 'variants.size': rx }, { 'variants.color': rx }]
  }

  const page = Math.max(1, Number(query.page) || 1)
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50))
  const skip = (page - 1) * limit

  const [docs, total] = await Promise.all([
    Product.find(filter).sort('name').skip(skip).limit(limit),
    Product.countDocuments(filter),
  ])

  const items = docs.flatMap((doc) => {
    const product = doc.toJSON ? doc.toJSON() : doc
    const variants = Array.isArray(product.variants) ? product.variants : []
    if (!variants.some((variant) => variant.active !== false)) return [product]
    return variants.filter((variant) => variant.active !== false).map((variant) => ({
      ...product,
      variantId: String(variant._id || variant.id),
      sku: variant.sku,
      barcode: variant.barcode,
      size: variant.size,
      color: variant.color,
      currentStock: variant.currentStock,
      sellingPrice: variant.sellingPrice ?? product.sellingPrice,
      purchasePrice: variant.purchasePrice ?? product.purchasePrice,
    }))
  })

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

export async function getInvoice(businessId, id) {
  const [order, business] = await Promise.all([SalesOrder.findOne(scoped(businessId, { _id: toObjectId(id, 'invoice id'), channel: 'POS' })), Business.findById(toObjectId(businessId, 'business'))])
  if (!order) throw ApiError.notFound('POS invoice not found.')
  return { ...order.toJSON(), business: business.toJSON() }
}
