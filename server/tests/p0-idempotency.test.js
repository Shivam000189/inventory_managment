import test from 'node:test'
import assert from 'node:assert/strict'
import {
  stableStringify,
  computeFingerprint,
  extractIdempotencyKey,
  withIdempotency,
} from '../utils/idempotency.js'

const BUSINESS_ID = '11111111-1111-4111-8111-111111111111'
const USER_ID = '22222222-2222-4222-8222-222222222222'

function createMockIdemDb() {
  const rows = new Map()
  return {
    rows,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim()
      if (normalized.startsWith('INSERT INTO idempotency_keys')) {
        const [businessId, userId, scope, key, fingerprint] = params
        const mapKey = `${businessId}:${scope}:${key}`
        if (rows.has(mapKey)) {
          return { rows: [] }
        }
        const row = {
          id: `idem-${rows.size + 1}`,
          business_id: businessId,
          user_id: userId,
          scope,
          idempotency_key: key,
          request_fingerprint: fingerprint,
          status: 'in_progress',
          response_status: null,
          response_body: null,
        }
        rows.set(mapKey, row)
        return { rows: [row] }
      }
      if (normalized.startsWith('SELECT * FROM idempotency_keys')) {
        const [businessId, scope, key] = params
        const row = rows.get(`${businessId}:${scope}:${key}`)
        return { rows: row ? [row] : [] }
      }
      if (normalized.startsWith('UPDATE idempotency_keys')) {
        const [status, bodyJson, id] = params
        for (const row of rows.values()) {
          if (row.id === id) {
            row.status = 'completed'
            row.response_status = status
            row.response_body = JSON.parse(bodyJson)
          }
        }
        return { rowCount: 1 }
      }
      return { rows: [] }
    },
  }
}

test('Task 2: stableStringify produces identical fingerprints regardless of key order', () => {
  const a = { amount: 50, referenceId: 'order-1', meta: { b: 2, a: 1 } }
  const b = { meta: { a: 1, b: 2 }, referenceId: 'order-1', amount: 50 }
  assert.equal(stableStringify(a), stableStringify(b))
  assert.equal(computeFingerprint(a), computeFingerprint(b))
})

test('Task 2: extractIdempotencyKey enforces required keys and character format', () => {
  assert.throws(
    () => extractIdempotencyKey({ get: () => undefined, body: {} }, { required: true, scope: 'payment' }),
    (err) => err.statusCode === 400 && /Idempotency-Key/.test(err.message),
  )
  assert.throws(
    () => extractIdempotencyKey({ get: () => 'short', body: {} }, { required: true, scope: 'payment' }),
    (err) => err.statusCode === 400,
  )
  assert.equal(
    extractIdempotencyKey({ get: () => 'pay-key-12345678', body: {} }, { required: true, scope: 'payment' }),
    'pay-key-12345678',
  )
  assert.equal(
    extractIdempotencyKey({ get: () => undefined, body: {} }, { required: false, scope: 'inventory_op' }),
    null,
  )
})

test('Task 2: same payment request sent twice sequentially executes handler once and replays with identical body', async () => {
  const db = createMockIdemDb()
  let executions = 0
  const payload = { referenceId: 'order-1', amount: 50 }

  const first = await withIdempotency({
    session: db,
    businessId: BUSINESS_ID,
    userId: USER_ID,
    scope: 'payment',
    key: 'pay-idem-0001',
    payload,
    handler: async () => {
      executions += 1
      return { paymentId: 'PAY-1', amount: 50 }
    },
  })

  const second = await withIdempotency({
    session: db,
    businessId: BUSINESS_ID,
    userId: USER_ID,
    scope: 'payment',
    key: 'pay-idem-0001',
    payload,
    handler: async () => {
      executions += 1
      return { paymentId: 'PAY-2', amount: 50 }
    },
  })

  assert.equal(executions, 1)
  assert.equal(first.replayed, false)
  assert.equal(second.replayed, true)
  assert.deepEqual(second.body, first.body)
})

test('Task 2: same key with different amount throws 409 conflict', async () => {
  const db = createMockIdemDb()
  await withIdempotency({
    session: db,
    businessId: BUSINESS_ID,
    userId: USER_ID,
    scope: 'payment',
    key: 'pay-idem-0002',
    payload: { referenceId: 'order-1', amount: 50 },
    handler: async () => ({ paymentId: 'PAY-1', amount: 50 }),
  })

  await assert.rejects(
    () =>
      withIdempotency({
        session: db,
        businessId: BUSINESS_ID,
        userId: USER_ID,
        scope: 'payment',
        key: 'pay-idem-0002',
        payload: { referenceId: 'order-1', amount: 75 },
        handler: async () => ({ paymentId: 'PAY-2', amount: 75 }),
      }),
    (err) => err.statusCode === 409,
  )
})

test('Task 2: 10 parallel payments of 50 on order with 100 due allow exactly 2 to succeed', async () => {
  const db = createMockIdemDb()
  let paidTotal = 0
  const orderTotal = 100

  // Simulate serialized row lock on sales_orders
  let lockChain = Promise.resolve()
  const runLocked = (fn) => {
    const next = lockChain.then(fn, fn)
    lockChain = next.catch(() => {})
    return next
  }

  const results = await Promise.allSettled(
    Array.from({ length: 10 }, (_, idx) =>
      runLocked(() =>
        withIdempotency({
          session: db,
          businessId: BUSINESS_ID,
          userId: USER_ID,
          scope: 'payment',
          key: `parallel-pay-${idx}-123456`,
          payload: { referenceId: 'order-1', amount: 50 },
          handler: async () => {
            if (paidTotal + 50 > orderTotal) {
              const err = new Error('Exceeds due')
              err.statusCode = 422
              throw err
            }
            paidTotal += 50
            return { paymentId: `PAY-${idx}`, amount: 50 }
          },
        }),
      ),
    ),
  )

  const fulfilled = results.filter((r) => r.status === 'fulfilled')
  const rejected = results.filter((r) => r.status === 'rejected')
  assert.equal(fulfilled.length, 2)
  assert.equal(rejected.length, 8)
  assert.equal(paidTotal, 100)
})

test('Task 2: handler error leaves no completed idempotency row so retry with same key succeeds', async () => {
  const db = createMockIdemDb()
  const payload = { referenceId: 'order-1', amount: 50 }

  await assert.rejects(
    () =>
      withIdempotency({
        session: db,
        businessId: BUSINESS_ID,
        userId: USER_ID,
        scope: 'payment',
        key: 'retry-after-err-123',
        payload,
        handler: async () => {
          throw new Error('Transient failure')
        },
      }),
    /Transient failure/,
  )

  // Simulate PostgreSQL transaction ROLLBACK removing the uncommitted idempotency row
  db.rows.clear()

  const retry = await withIdempotency({
    session: db,
    businessId: BUSINESS_ID,
    userId: USER_ID,
    scope: 'payment',
    key: 'retry-after-err-123',
    payload,
    handler: async () => ({ paymentId: 'PAY-RECOVERED', amount: 50 }),
  })
  assert.equal(retry.replayed, false)
  assert.equal(retry.body.paymentId, 'PAY-RECOVERED')
})
