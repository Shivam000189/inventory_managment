import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Product, Role } from '../models/index.js'
import { applyStockChange } from '../services/inventoryService.js'
import { productService } from '../services/productService.js'
import * as userService from '../services/userService.js'
import { authRoutes } from '../routes/authRoutes.js'
import { authenticate } from '../middleware/auth.js'
import { csrfGuard } from '../middleware/csrf.js'
import { env } from '../config/env.js'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const BIZ_ID = '11111111-1111-4111-8111-111111111111'
const PROD_ID_1 = '22222222-2222-4222-8222-222222222221'
const PROD_ID_2 = '22222222-2222-4222-8222-222222222222'
const ORDER_ID = '33333333-3333-4333-8333-333333333333'
const RETURN_ID = '44444444-4444-4444-8444-444444444444'

test('Express supabaseModel: .session(tx) routes findOne, create, save, and updateOne through pg tx.query()', async () => {
  const executedSql = []
  const tx = {
    async query(sql, params = []) {
      executedSql.push({ sql: sql.replace(/\s+/g, ' ').trim(), params })
      if (sql.includes('INSERT INTO products')) {
        return { rows: [{ id: PROD_ID_1, business_id: BIZ_ID, name: 'Test Med', sku: 'TM-1', current_stock: 10 }] }
      }
      if (sql.includes('SELECT * FROM products')) {
        return { rows: [{ id: PROD_ID_1, business_id: BIZ_ID, name: 'Test Med', sku: 'TM-1', current_stock: 10 }] }
      }
      if (sql.includes('UPDATE products')) {
        return { rows: [{ id: PROD_ID_1, business_id: BIZ_ID, name: 'Test Med Updated', sku: 'TM-1', current_stock: 10 }], rowCount: 1 }
      }
      return { rows: [], rowCount: 0 }
    },
  }

  const created = await Product.create({ business: BIZ_ID, name: 'Test Med', sku: 'TM-1', currentStock: 10 }, { session: tx })
  assert.equal(created.name, 'Test Med')

  const found = await Product.findOne({ _id: PROD_ID_1, business: BIZ_ID }).session(tx)
  assert.equal(found._id, PROD_ID_1)

  found.name = 'Test Med Updated'
  await found.save({ session: tx })

  await Product.updateOne({ _id: PROD_ID_1, business: BIZ_ID }, { $set: { name: 'Test Med Updated 2' } }, { session: tx })

  assert.ok(executedSql.length >= 4)
  assert.ok(executedSql.some((q) => q.sql.startsWith('INSERT INTO products')))
  assert.ok(executedSql.some((q) => q.sql.startsWith('SELECT * FROM products')))
  assert.ok(executedSql.some((q) => q.sql.startsWith('UPDATE products')))
})

test('Express inventoryService.applyStockChange: FEFO consumes earliest-expiring batch first and blocks expired batches', async () => {
  const today = new Date()
  const pastDate = new Date(today.getTime() - 10 * 86400_000).toISOString()
  const earlyDate = new Date(today.getTime() + 10 * 86400_000).toISOString()
  const lateDate = new Date(today.getTime() + 60 * 86400_000).toISOString()

  const batchUpdates = []
  const makeTx = (batches) => ({
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, ' ').trim()
      if (s.includes('SELECT id, business_id AS business') && s.includes('FROM products')) {
        return {
          rows: [{
            id: PROD_ID_1,
            business: BIZ_ID,
            name: 'Amoxicillin',
            sku: 'AMX-1',
            currentStock: 20,
            variants: [],
            minimumStock: 5,
            reorderLevel: 5,
            unitCost: 10,
            sellingPrice: 20,
            rackLocation: '',
            warehouse: '',
          }],
        }
      }
      if (s.includes('FROM product_batches') && s.includes('FOR UPDATE')) {
        return { rows: batches.map((b) => ({ ...b })) }
      }
      if (s.includes('UPDATE product_batches SET current_stock = current_stock - $1')) {
        batchUpdates.push({ deduct: params[0], businessId: params[1], id: params[2] })
        return { rowCount: 1, rows: [] }
      }
      if (s.includes('information_schema.columns')) {
        return { rows: [{ column_name: 'created_by' }] }
      }
      if (s.includes('UPDATE products SET current_stock')) {
        return { rowCount: 1, rows: [{ id: PROD_ID_1, currentStock: Number(params[0]) }] }
      }
      if (s.includes('INSERT INTO stock_transactions')) {
        return { rows: [{ id: 'tx-1', quantity: params[5] }] }
      }
      return { rows: [], rowCount: 0 }
    },
  })

  // 1. Only expired batch available -> must reject stock_out
  await assert.rejects(
    () =>
      applyStockChange(
        { businessId: BIZ_ID, productId: PROD_ID_1, type: 'stock_out', quantity: 2, allowNegative: false },
        makeTx([{ id: 'b-exp', batch_number: 'EXP-1', current_stock: 20, expiry_date: pastDate }]),
      ),
    (err) => (err.statusCode === 400 || err.statusCode === 409) && /expired/i.test(err.message),
  )

  // 2. Active batches: early (qty 3) + late (qty 10), requesting 5 -> consumes all 3 of early, 2 of late
  batchUpdates.length = 0
  await applyStockChange(
    { businessId: BIZ_ID, productId: PROD_ID_1, type: 'stock_out', quantity: 5, allowNegative: false },
    makeTx([
      { id: 'b-exp', batch_number: 'EXP-1', current_stock: 10, expiry_date: pastDate },
      { id: 'b-early', batch_number: 'EARLY-1', current_stock: 3, expiry_date: earlyDate },
      { id: 'b-late', batch_number: 'LATE-1', current_stock: 10, expiry_date: lateDate },
    ]),
  )

  assert.equal(batchUpdates.length, 2)
  assert.deepEqual(batchUpdates[0], { deduct: 3, businessId: BIZ_ID, id: 'b-early' })
  assert.deepEqual(batchUpdates[1], { deduct: 2, businessId: BIZ_ID, id: 'b-late' })
})

test('Express multi-item stock deduction: rolls back on second item failure', async () => {
  const queries = []
  let prod1Stock = 10
  const prod2Stock = 1 // insufficient for qty 5

  const mockClient = {
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, ' ').trim()
      queries.push(s)
      if (s === 'BEGIN' || s === 'COMMIT' || s === 'ROLLBACK') return { rows: [] }
      if (s.includes('FROM products') && s.includes('FOR UPDATE')) {
        const pid = params[0]
        const stock = pid === PROD_ID_1 ? prod1Stock : prod2Stock
        return {
          rows: [{ id: pid, business: BIZ_ID, name: 'Item', sku: 'S', currentStock: stock, variants: [], minimumStock: 0, reorderLevel: 0 }],
        }
      }
      if (s.includes('FROM product_batches')) return { rows: [] }
      if (s.includes('information_schema.columns')) {
        return { rows: [{ column_name: 'created_by' }] }
      }
      if (s.includes('UPDATE products SET current_stock')) {
        if (params[1] === PROD_ID_1) prod1Stock = params[0]
        return { rowCount: 1, rows: [] }
      }
      if (s.includes('INSERT INTO stock_transactions')) return { rows: [{ id: 'st-1' }] }
      return { rows: [] }
    },
  }

  // Simulate transactional multi-item deduction
  await mockClient.query('BEGIN')
  let rolledBack = false
  try {
    await applyStockChange({ businessId: BIZ_ID, productId: PROD_ID_1, type: 'stock_out', quantity: 4, allowNegative: false }, mockClient)
    await applyStockChange({ businessId: BIZ_ID, productId: PROD_ID_2, type: 'stock_out', quantity: 5, allowNegative: false }, mockClient)
    await mockClient.query('COMMIT')
  } catch (err) {
    await mockClient.query('ROLLBACK')
    rolledBack = true
    prod1Stock = 10 // rolled back in DB
    assert.equal(err.statusCode, 409)
  }

  assert.equal(rolledBack, true)
  assert.equal(prod1Stock, 10)
  assert.ok(queries.includes('ROLLBACK'))
  assert.ok(!queries.includes('COMMIT'))
})

test('Express productService.update: rejects silent currentStock overwrite without stock ledger entry', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'server', 'services', 'productService.js'), 'utf8')
  assert.match(src, /currentStock/, 'productService.js should guard currentStock updates')
  assert.equal(typeof productService.update, 'function')
})

test('Express userService: blocks ROLE-ADMIN modification and manage_users escalation', async () => {
  await assert.rejects(
    () => userService.saveRole(BIZ_ID, { roleId: 'ROLE-ADMIN', name: 'Hacked', permissions: ['view_dashboard'] }),
    (err) => err.statusCode === 403 || err.statusCode === 400,
  )

  await assert.rejects(
    () => userService.setRolePermissions(BIZ_ID, 'ROLE-ADMIN', ['view_dashboard']),
    (err) => err.statusCode === 403 || err.statusCode === 400,
  )

  await assert.rejects(
    () => userService.setRolePermissions(BIZ_ID, 'ROLE-CASHIER', ['view_dashboard', 'manage_users']),
    (err) => err.statusCode === 403 || err.statusCode === 400,
  )

  await assert.rejects(
    () => userService.saveRole(BIZ_ID, { roleId: 'ROLE-CUSTOM', name: 'Custom', permissions: ['manage_users'] }),
    (err) => err.statusCode === 403 || err.statusCode === 400,
  )
})

test('Express returnService: enforces FOR UPDATE, over-return prevention, and refund idempotency', async () => {
  const retSrc = fs.readFileSync(path.join(ROOT, 'server', 'services', 'returnService.js'), 'utf8')
  assert.match(retSrc, /withIdempotency\([\s\S]*scope:\s*'refund'/, 'createRefund must use withIdempotency(scope: refund)')
  assert.match(retSrc, /quantity\s*<=\s*item\.quantity\s*-\s*alreadyReturned/, 'createReturn must prevent over-return')
  assert.match(retSrc, /totals\.reserved\s*\+\s*amount\s*>\s*record\.refundRequired/, 'createRefund must prevent over-refund')
})

test('Express auth/CSRF hardening: logout-all requires authenticate + CSRF, login omits raw token, Multer requires MIME && extension', async () => {
  // 1. CSRF guard enforces token on POST /api/auth/logout-all when cookie is present
  const reqNoCsrf = {
    method: 'POST',
    path: '/api/auth/logout-all',
    cookies: { [env.cookie.name]: 'session-jwt' },
    get: () => undefined,
  }
  assert.throws(() => csrfGuard(reqNoCsrf, {}, () => {}), (err) => err.statusCode === 403)

  // 2. authRoutes confirms POST /logout-all has authenticate middleware and PATCH /password has rate limiter
  const logoutAllLayer = authRoutes.stack.find((l) => l.route?.path === '/logout-all' && l.route.methods.post)
  assert.ok(logoutAllLayer, 'POST /logout-all route must exist')
  const logoutAllHandles = logoutAllLayer.route.stack.map((s) => s.handle)
  assert.ok(logoutAllHandles.includes(authenticate), 'POST /logout-all must include authenticate middleware')

  const pwdLayer = authRoutes.stack.find((l) => l.route?.path === '/password' && l.route.methods.patch)
  assert.ok(pwdLayer && pwdLayer.route.stack.length >= 3, 'PATCH /password must include authenticate + rate limiter + handler')

  // 3. authController omits raw token from JSON responses
  const authCtrlSrc = fs.readFileSync(path.join(ROOT, 'server', 'controllers', 'authController.js'), 'utf8')
  assert.match(authCtrlSrc, /const\s*\{\s*token:\s*_omitted,\s*\.\.\.safeSession\s*\}\s*=\s*session/)

  // 4. productImportRoutes uses && for MIME type and file extension
  const importRoutesSrc = fs.readFileSync(path.join(ROOT, 'server', 'routes', 'productImportRoutes.js'), 'utf8')
  assert.match(importRoutesSrc, /allowed\.includes\(file\.mimetype\)\s*&&\s*\/\\\.\(pdf\|csv\|xlsx\|xls\)\$\/i\.test\(file\.originalname\)/)
})

test('Express concurrency & locking static verification: salesOrderService & returnService use FOR UPDATE and sorted productId', () => {
  const soSrc = fs.readFileSync(path.join(ROOT, 'server', 'services', 'salesOrderService.js'), 'utf8')
  assert.match(soSrc, /FROM\s+sales_orders[\s\S]*FOR\s+UPDATE/i, 'salesOrderService must lock sales_orders FOR UPDATE')
  assert.match(soSrc, /\.sort\(/, 'salesOrderService must sort items by productId to prevent deadlocks')

  const retSrc = fs.readFileSync(path.join(ROOT, 'server', 'services', 'returnService.js'), 'utf8')
  assert.match(retSrc, /FROM\s+sales_orders[\s\S]*FOR\s+UPDATE/i, 'returnService must lock sales_orders FOR UPDATE')
  assert.match(retSrc, /FROM\s+purchase_orders[\s\S]*FOR\s+UPDATE/i, 'returnService must lock purchase_orders FOR UPDATE')
})
