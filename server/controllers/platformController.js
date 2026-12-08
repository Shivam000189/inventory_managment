/**
 * platformController.js
 *
 * Express route handlers for the platform super-admin area.
 * Each controller wraps its service call in asyncHandler to propagate
 * errors to the centralized error-handling middleware.
 */

import { asyncHandler } from '../utils/asyncHandler.js'
import {
  fetchPlatformOverview,
  fetchPlatformBusinesses,
  fetchPlatformBusinessAdmins,
  createPlatformBusiness,
  setPlatformBusinessStatus,
  setPlatformBusinessAdminStatus,
} from '../services/platformService.js'
import {
  listSubscriptionPlans,
  createSubscriptionPlan,
  updateSubscriptionPlan,
  deleteSubscriptionPlan,
  updatePlanFeatures,
  listBusinessSubscriptions,
  assignBusinessSubscription,
  getPlatformSettings,
  updatePlatformSettings,
} from '../services/platformManagementService.js'
import { created, ok } from '../utils/respond.js'

// ---------------------------------------------------------------------------
// GET /api/platform/overview
// ---------------------------------------------------------------------------

export const overviewController = asyncHandler(async (_req, res) => {
  const data = await fetchPlatformOverview()
  res.json({ success: true, data })
})

// ---------------------------------------------------------------------------
// GET /api/platform/businesses
// ---------------------------------------------------------------------------

export const businessesController = asyncHandler(async (req, res) => {
  const result = await fetchPlatformBusinesses(req.query)
  res.json({ success: true, data: result })
})

export const createBusinessController = asyncHandler(async (req, res) => {
  const result = await createPlatformBusiness(req.user, req.body, req)
  created(res, result, 'Business and Business Admin created. Store the temporary password securely; it is shown only once.')
})

export const businessStatusController = asyncHandler(async (req, res) => {
  const result = await setPlatformBusinessStatus(req.user, req.params.businessId, req.body, req)
  ok(res, result, 'Business status updated.')
})

export const businessAdminStatusController = asyncHandler(async (req, res) => {
  const result = await setPlatformBusinessAdminStatus(req.user, req.params.userId, req.body, req)
  ok(res, result, 'Business Admin status updated.')
})

// ---------------------------------------------------------------------------
// GET /api/platform/business-admins
// ---------------------------------------------------------------------------

export const businessAdminsController = asyncHandler(async (req, res) => {
  const result = await fetchPlatformBusinessAdmins(req.query)
  res.json({ success: true, data: result })
})

// ---------------------------------------------------------------------------
// Subscriptions, Plans, Feature Control & Settings
// ---------------------------------------------------------------------------

export const plansListController = asyncHandler(async (_req, res) => {
  const result = await listSubscriptionPlans()
  ok(res, result)
})

export const planCreateController = asyncHandler(async (req, res) => {
  const result = await createSubscriptionPlan(req.user, req.body, req)
  created(res, result, 'Subscription plan created.')
})

export const planUpdateController = asyncHandler(async (req, res) => {
  const result = await updateSubscriptionPlan(req.user, req.params.planId, req.body, req)
  ok(res, result, 'Subscription plan updated.')
})

export const planDeleteController = asyncHandler(async (req, res) => {
  const result = await deleteSubscriptionPlan(req.user, req.params.planId, req)
  ok(res, result, 'Subscription plan deleted.')
})

export const planFeaturesUpdateController = asyncHandler(async (req, res) => {
  const result = await updatePlanFeatures(req.user, req.params.planId, req.body, req)
  ok(res, result, 'Plan feature access updated.')
})

export const subscriptionsListController = asyncHandler(async (req, res) => {
  const result = await listBusinessSubscriptions(req.query)
  ok(res, result)
})

export const subscriptionAssignController = asyncHandler(async (req, res) => {
  const result = await assignBusinessSubscription(req.user, req.params.businessId, req.body, req)
  ok(res, result, 'Business subscription updated.')
})

export const platformSettingsGetController = asyncHandler(async (req, res) => {
  const result = await getPlatformSettings(req.user)
  ok(res, result)
})

export const platformSettingsUpdateController = asyncHandler(async (req, res) => {
  const result = await updatePlatformSettings(req.user, req.body, req)
  ok(res, result, 'Platform settings updated.')
})
