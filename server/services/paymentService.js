import { Payment, SalesOrder, PurchaseOrder } from '../models/index.js'
import { withTransaction } from '../config/db.js'
import { ApiError } from '../utils/ApiError.js'
import { withIdempotency } from '../utils/idempotency.js'
import { audit } from '../utils/audit.js'
import { toObjectId, toNumber, assert } from '../validators/assert.js'

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100

function scoped(businessId, extra = {}) {
  return { business: toObjectId(businessId, 'business'), ...extra }
}

const MODEL_BY_TYPE = { sale: SalesOrder, purchase: PurchaseOrder }
const REF_MODEL_BY_TYPE = { sale: 'SalesOrder', purchase: 'PurchaseOrder' }

export async function listPayments(businessId, query = {}) {
  const filter = scoped(businessId)
  if (query.type) filter.type = query.type
  const docs = await Payment.find(filter).sort('-createdAt')
  return docs.map((doc) => doc.toJSON())
}

export async function createPayment(businessId, payload, recordedBy, { idempotencyKey, req } = {}) {
  const bId = toObjectId(businessId, 'business')
  const userId = req?.auth?.userId || null

  return withTransaction(async (session) => {
    return withIdempotency({
      session,
      businessId: bId,
      userId,
      scope: 'payment',
      key: idempotencyKey,
      payload,
      responseStatus: 201,
      handler: async (tx) => {
        const type = payload.type === 'purchase' ? 'purchase' : 'sale'
        const orderId = toObjectId(payload.referenceId, 'order id')
        const table = type === 'purchase' ? 'purchase_orders' : 'sales_orders'

        // 1. Lock the target order row inside the transaction to serialize concurrent payments
        const orderRes = await tx.query(
          `SELECT * FROM ${table} WHERE business_id = $1 AND id = $2 FOR UPDATE`,
          [bId, orderId],
        )
        const orderRow = orderRes.rows[0]
        assert(orderRow, 'Select a valid order for this payment.')
        if (String(orderRow.status || '') === 'Cancelled') {
          throw new ApiError(422, 'Cannot record payment for a cancelled order.')
        }

        // 2. Re-compute paidSoFar inside the lock
        const paidRes = await tx.query(
          `SELECT COALESCE(SUM(amount), 0) AS total
           FROM payments
           WHERE business_id = $1 AND reference_id = $2 AND type = $3`,
          [bId, orderId, type],
        )
        const alreadyPaid = round2(paidRes.rows[0]?.total || 0)
        const totalAmount = round2(orderRow.total_amount || 0)
        const remainingDue = round2(Math.max(0, totalAmount - alreadyPaid))

        const amount = round2(toNumber(payload.amount, 'Amount', { min: 0.01 }))
        if (round2(alreadyPaid + amount) > round2(totalAmount + 0.001)) {
          throw new ApiError(422, `This payment exceeds the remaining due amount (${remainingDue.toFixed(2)}).`)
        }

        const paymentMethod = payload.paymentMethod || 'Cash'
        const paymentDate = payload.paymentDate || new Date().toISOString().slice(0, 10)
        const notes = String(payload.notes || '').trim()
        const txRef = String(payload.transactionReference || payload.reference || '').trim()
        const offerCode = String(payload.offerCode || '').trim()

        const insertRes = await tx.query(
          `INSERT INTO payments
             (business_id, type, reference_id, reference_model, amount, payment_method, payment_date, notes, recorded_by, transaction_reference, offer_code)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           RETURNING *`,
          [bId, type, orderId, REF_MODEL_BY_TYPE[type], amount, paymentMethod, paymentDate, notes, String(recordedBy || ''), txRef, offerCode],
        )
        const paymentRow = insertRes.rows[0]

        const totalPaid = round2(alreadyPaid + amount)
        const nextPaymentStatus = totalPaid >= totalAmount - 0.001 ? 'Paid' : 'Partially Paid'

        if (type === 'sale' && orderRow.channel === 'POS') {
          const prevSummary = Array.isArray(orderRow.payment_summary) ? orderRow.payment_summary : []
          const nextSummary = [...prevSummary, { method: paymentMethod, amount, reference: txRef }]
          const nextAmountPaid = round2(Math.min(totalAmount, totalPaid))
          const nextBalanceDue = round2(Math.max(0, totalAmount - totalPaid))

          await tx.query(
            `UPDATE sales_orders
             SET payment_status = $1,
                 amount_paid = $2,
                 balance_due = $3,
                 payment_summary = $4::jsonb,
                 updated_at = NOW()
             WHERE business_id = $5 AND id = $6`,
            [nextPaymentStatus, nextAmountPaid, nextBalanceDue, JSON.stringify(nextSummary), bId, orderId],
          )

          if (orderRow.customer_id) {
            await tx.query(
              `UPDATE customers
               SET outstanding_balance = GREATEST(0, outstanding_balance - $1),
                   updated_at = NOW()
               WHERE business_id = $2 AND id = $3`,
              [amount, bId, orderRow.customer_id],
            )
          }
        } else {
          await tx.query(
            `UPDATE ${table}
             SET payment_status = $1, updated_at = NOW()
             WHERE business_id = $2 AND id = $3`,
            [nextPaymentStatus, bId, orderId],
          )
        }

        const paymentJson = new Payment({ ...paymentRow, _id: paymentRow.id }).toJSON()
        await audit(tx, req, {
          action: 'payment.create',
          entity: 'payment',
          entityId: paymentJson.paymentId || paymentRow.id,
          before: { orderId, paidSoFar: alreadyPaid, paymentStatus: orderRow.payment_status },
          after: { paymentId: paymentJson.paymentId || paymentRow.id, amount, paymentStatus: nextPaymentStatus },
        })

        return paymentJson
      },
    })
  })
}

export const paymentService = { listPayments, createPayment }
