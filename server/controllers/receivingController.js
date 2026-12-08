import { asyncHandler } from '../utils/asyncHandler.js'
import { ok, created } from '../utils/respond.js'
import { receivingService } from '../services/receivingService.js'
import { notificationEvents } from '../services/notificationEvents.js'
import { extractIdempotencyKey } from '../utils/idempotency.js'

const actor = (req) => req.user.name || req.user.email

export const listController = asyncHandler(async (req, res) => {
  ok(res, await receivingService.listReceivings(req.businessId, req.query))
})
export const pendingController = asyncHandler(async (req, res) => {
  ok(res, await receivingService.pendingOrders(req.businessId))
})
export const createController = asyncHandler(async (req, res) => {
  const idempotencyKey = extractIdempotencyKey(req, { required: true, scope: 'receiving' })
  const result = await receivingService.createReceiving(req.businessId, req.body, actor(req), { idempotencyKey, req })
  if (result.replayed) {
    res.setHeader('Idempotent-Replay', 'true')
    return res.status(result.status).json({
      success: true,
      message: 'Receiving recorded. Accepted stock was added to inventory.',
      data: result.body,
    })
  }
  await notificationEvents.received(req.businessId, result.body)
  created(res, result.body, 'Receiving recorded. Accepted stock was added to inventory.')
})
