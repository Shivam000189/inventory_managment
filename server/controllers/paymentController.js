import { asyncHandler } from '../utils/asyncHandler.js'
import { ok, created } from '../utils/respond.js'
import { paymentService } from '../services/paymentService.js'
import { notificationEvents } from '../services/notificationEvents.js'
import { extractIdempotencyKey } from '../utils/idempotency.js'

export const listController = asyncHandler(async (req, res) => {
  ok(res, await paymentService.listPayments(req.businessId, req.query))
})

export const createController = asyncHandler(async (req, res) => {
  const idempotencyKey = extractIdempotencyKey(req, { required: true, scope: 'payment' })
  const result = await paymentService.createPayment(
    req.businessId,
    req.body,
    req.user.name || req.user.email,
    { idempotencyKey, req },
  )
  if (result.replayed) {
    res.setHeader('Idempotent-Replay', 'true')
    return res.status(result.status).json({ success: true, message: 'Payment recorded.', data: result.body })
  }
  await notificationEvents.payment(req.businessId, result.body)
  created(res, result.body, 'Payment recorded.')
})
