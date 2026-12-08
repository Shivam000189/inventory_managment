import { asyncHandler } from '../utils/asyncHandler.js'
import { ok, created } from '../utils/respond.js'
import * as inventoryService from '../services/inventoryService.js'
import { notificationEvents } from '../services/notificationEvents.js'
import { extractIdempotencyKey } from '../utils/idempotency.js'

export const listTransactionsController = asyncHandler(async (req, res) => {
  ok(res, await inventoryService.listTransactions(req.businessId, req.query))
})

export const recordOperationController = asyncHandler(async (req, res) => {
  const idempotencyKey = extractIdempotencyKey(req, { required: false, scope: 'inventory_op' })
  const result = await inventoryService.recordOperation(
    req.businessId,
    {
      ...req.body,
      operation: req.normalizedOperation || req.body.section || req.body.type,
      createdBy: req.user.name || req.user.email,
    },
    { idempotencyKey, req },
  )

  if (result.replayed) {
    res.setHeader('Idempotent-Replay', 'true')
    return res.status(result.status).json({ success: true, message: 'Inventory operation recorded.', data: result.body })
  }

  try {
    await notificationEvents.inventory(req.businessId, result.body)
  } catch (err) {
    console.warn('[Notification] Inventory notification dispatch failed:', err.message)
  }

  created(res, result.body, 'Inventory operation recorded.')
})
