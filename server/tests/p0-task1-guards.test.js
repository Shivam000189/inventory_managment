import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_PERMISSIONS, INDUSTRY_ROLE_DEFINITIONS } from '../models/index.js'
import { requireModule, requirePermission } from '../middleware/auth.js'
import batchRoutes from '../routes/batchRoutes.js'
import prescriptionRoutes from '../routes/prescriptionRoutes.js'

function findRouteLayers(router) {
  return router.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
      stackLength: layer.route.stack.length,
    }))
}

test('Task 1: pharmacy batch and prescription permissions exist in catalog and role templates', () => {
  for (const perm of ['view_batches', 'manage_batches', 'dispose_batches', 'view_prescriptions', 'manage_prescriptions']) {
    assert.ok(DEFAULT_PERMISSIONS.includes(perm), `Missing ${perm} in DEFAULT_PERMISSIONS`)
  }
  const pharmacist = INDUSTRY_ROLE_DEFINITIONS.pharmacy.find((r) => r.roleId === 'ROLE-PHARMACIST')
  assert.ok(pharmacist.permissions.includes('view_batches'))
  assert.ok(pharmacist.permissions.includes('view_prescriptions'))
  assert.ok(pharmacist.permissions.includes('manage_prescriptions'))
  assert.ok(!pharmacist.permissions.includes('dispose_batches'))

  const stockist = INDUSTRY_ROLE_DEFINITIONS.pharmacy.find((r) => r.roleId === 'ROLE-PHARMA-STOCKIST')
  assert.ok(stockist.permissions.includes('view_batches'))
  assert.ok(stockist.permissions.includes('manage_batches'))
  assert.ok(stockist.permissions.includes('dispose_batches'))

  const clothingCashier = INDUSTRY_ROLE_DEFINITIONS.clothing.find((r) => r.roleId === 'ROLE-CLOTHING-CASHIER')
  assert.ok(!clothingCashier.permissions.includes('view_batches'))
  assert.ok(!clothingCashier.permissions.includes('view_prescriptions'))
})

test('Task 1: batchRoutes and prescriptionRoutes mount module and permission middleware', () => {
  const batchRoutesList = findRouteLayers(batchRoutes)
  assert.equal(batchRoutesList.length, 4)
  for (const r of batchRoutesList) {
    assert.ok(r.stackLength >= 2, `Batch route ${r.path} should include permission middleware`)
  }

  const rxRoutesList = findRouteLayers(prescriptionRoutes)
  assert.equal(rxRoutesList.length, 3)
  for (const r of rxRoutesList) {
    assert.ok(r.stackLength >= 2, `Prescription route ${r.path} should include permission middleware`)
  }
})

test('Task 1: requireModule rejects non-pharmacy business with 403 and requirePermission rejects missing permission with 403', () => {
  const clothingBusiness = { toJSON: () => ({ industry: 'clothing', businessType: 'clothing' }) }
  const req = { business: clothingBusiness, permissions: ['view_dashboard'] }

  assert.throws(() => requireModule('batches')(req, {}, () => {}), (err) => err.statusCode === 403)
  assert.throws(() => requireModule('prescriptions')(req, {}, () => {}), (err) => err.statusCode === 403)
  assert.throws(() => requirePermission('view_batches')(req, {}, () => {}), (err) => err.statusCode === 403)
})
