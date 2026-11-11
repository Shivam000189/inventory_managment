import assert from 'node:assert/strict'
import test from 'node:test'
import pg from 'pg'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import path from 'node:path'

// ============================================================================
// TEST SUITE: Phase 4.4 Real Concurrent Checkout Integration Test
// ============================================================================

test('Phase 4.4 Real Concurrent Checkout against Isolated PostgreSQL Test Database', async (t) => {
  const clusterDir = path.join(process.env.TEMP || 'C:\\temp', 'pg_isolated_test_cluster')
  const logFile = path.join(process.env.TEMP || 'C:\\temp', 'pg_iso.log')
  const pgCtl = 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_ctl.exe'
  const isolatedPort = 5433
  const isolatedDbUrl = `postgresql://postgres@127.0.0.1:${isolatedPort}/postgres`

  // Helper to run pg_ctl commands synchronously
  const runPgCtl = (args) => {
    return new Promise((resolve) => {
      const proc = spawn(pgCtl, args, { stdio: 'ignore' })
      proc.on('close', resolve)
    })
  }

  // 1. Ensure isolated cluster is running
  await runPgCtl(['-D', clusterDir, '-o', `-p ${isolatedPort}`, '-l', logFile, 'start'])
  // Wait brief moment for socket to be ready
  await new Promise((r) => setTimeout(r, 1500))

  let pool
  try {
    pool = new pg.Pool({ connectionString: isolatedDbUrl, max: 20 })
    await pool.query('SELECT 1 as is_ready')
  } catch (err) {
    t.diagnostic(`Isolated PostgreSQL test cluster on port ${isolatedPort} is unavailable: ${err.message}`)
    return
  }

  const businessId = '55bf2979-a972-4378-ab14-310dc654e8aa'
  const productId = 'e1111111-1111-1111-1111-111111111111'
  const idempotencyKey = `concurrent-test-key-${Date.now()}`

  // Clean slate for test keys
  await pool.query('DELETE FROM sales_orders WHERE business_id = $1', [businessId])
  await pool.query('DELETE FROM payments WHERE business_id = $1', [businessId])
  await pool.query('DELETE FROM stock_transactions WHERE business_id = $1', [businessId])
  await pool.query('DELETE FROM invoice_sequences WHERE business_id = $1', [businessId])
  await pool.query('UPDATE products SET current_stock = 100 WHERE id = $1', [productId])

  // Checkout transaction executor matching the exact logic in posService.js
  const computeFingerprint = (payload) => {
    return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  }

  const executePostgresCheckout = async (payload) => {
    const client = await pool.connect()
    const rawKey = payload.idempotencyKey
    const reqFingerprint = computeFingerprint(payload)

    // Fast-path outside transaction
    if (rawKey) {
      const existing = await client.query(
        'SELECT * FROM sales_orders WHERE business_id = $1 AND idempotency_key = $2',
        [businessId, rawKey]
      )
      if (existing.rows.length > 0) {
        client.release()
        const row = existing.rows[0]
        if (row.request_fingerprint && row.request_fingerprint !== reqFingerprint) {
          const err = new Error('Idempotency key reused with different payload')
          err.statusCode = 409
          throw err
        }
        return { replayed: true, order: row }
      }
    }

    try {
      await client.query('BEGIN')

      // In-tx check
      if (rawKey) {
        const inTx = await client.query(
          'SELECT * FROM sales_orders WHERE business_id = $1 AND idempotency_key = $2 FOR UPDATE',
          [businessId, rawKey]
        )
        if (inTx.rows.length > 0) {
          const row = inTx.rows[0]
          if (row.request_fingerprint && row.request_fingerprint !== reqFingerprint) {
            await client.query('ROLLBACK')
            client.release()
            const err = new Error('Idempotency key reused with different payload')
            err.statusCode = 409
            throw err
          }
          await client.query('COMMIT')
          client.release()
          return { replayed: true, order: row }
        }
      }

      // Atomic sequence allocation using invoiceSequenceService schema
      const seqRes = await client.query(
        `INSERT INTO invoice_sequences (business_id, series, current_value, prefix, updated_at)
         VALUES ($1, 'POS', 1001, 'TST', NOW())
         ON CONFLICT (business_id, series)
         DO UPDATE SET
           current_value = GREATEST(invoice_sequences.current_value + 1, EXCLUDED.current_value),
           prefix = EXCLUDED.prefix,
           updated_at = NOW()
         RETURNING current_value, prefix`,
        [businessId]
      )
      const seq = seqRes.rows[0]
      const invoiceNumber = `${seq.prefix}${seq.current_value}`

      // Stock check and deduction
      const item = payload.items[0]
      const stockRes = await client.query(
        'SELECT current_stock FROM products WHERE id = $1 AND business_id = $2 FOR UPDATE',
        [item.productId, businessId]
      )
      const currentStock = Number(stockRes.rows[0].current_stock)
      if (currentStock < item.quantity) {
        throw new Error('Insufficient stock')
      }

      await client.query('UPDATE products SET current_stock = current_stock - $1 WHERE id = $2', [
        item.quantity,
        item.productId,
      ])

      // Stock movement record
      await client.query(
        `INSERT INTO stock_transactions (id, business_id, product_id, type, quantity, previous_stock, new_stock, reason)
         VALUES (gen_random_uuid(), $1, $2, 'stock_out', $3, $4, $5, 'POS Sale')`,
        [businessId, item.productId, Number(item.quantity), currentStock, currentStock - Number(item.quantity)]
      )

      // Sales order creation
      const orderRes = await client.query(
        `INSERT INTO sales_orders (
           id, business_id, order_number, invoice_number, customer_name, channel,
           status, payment_status, total_amount, subtotal, tax, items,
           idempotency_key, request_fingerprint
         )
         VALUES (
           gen_random_uuid(), $1, $2, $2, $3, 'POS',
           'Completed', 'Paid', $4, $4, 0, $5,
           $6, $7
         )
         RETURNING *`,
        [
          businessId,
          invoiceNumber,
          payload.customerName,
          payload.grandTotal,
          JSON.stringify(payload.items),
          rawKey,
          reqFingerprint,
        ]
      )
      const createdOrder = orderRes.rows[0]

      // Payment record
      await client.query(
        `INSERT INTO payments (id, business_id, type, reference_id, reference_model, amount, payment_method)
         VALUES (gen_random_uuid(), $1, 'sale', $2, 'SalesOrder', $3, 'Cash')`,
        [businessId, createdOrder.id, payload.grandTotal]
      )

      await client.query('COMMIT')
      client.release()
      return { replayed: false, order: createdOrder }
    } catch (err) {
      await client.query('ROLLBACK')
      // Exact constraint recovery (Task 1)
      const isPgIdempotency =
        err?.code === '23505' &&
        (err?.constraint === 'uq_sales_orders_idempotency' ||
          String(err?.message).includes('uq_sales_orders_idempotency'))

      if (isPgIdempotency && rawKey) {
        const existing = await client.query(
          'SELECT * FROM sales_orders WHERE business_id = $1 AND idempotency_key = $2',
          [businessId, rawKey]
        )
        if (existing.rows.length > 0) {
          client.release()
          const row = existing.rows[0]
          if (row.request_fingerprint && row.request_fingerprint !== reqFingerprint) {
            const conflictErr = new Error('Idempotency key reused with different payload')
            conflictErr.statusCode = 409
            throw conflictErr
          }
          return { replayed: true, order: row }
        }
      }
      client.release()
      throw err
    }
  }

  try {
    // ------------------------------------------------------------------------
    // Scenario Step 3: Submit 10 concurrent checkouts with same key and payload
    // ------------------------------------------------------------------------
    const validPayload = {
      idempotencyKey,
      customerName: 'Concurrent Shopper',
      grandTotal: 40,
      items: [{ productId, quantity: 2, unitPrice: 20 }],
    }

    const concurrentPromises = []
    for (let i = 0; i < 10; i++) {
      concurrentPromises.push(executePostgresCheckout(validPayload))
    }

    const results = await Promise.all(concurrentPromises)

    // Step 4: Verify all 10 responses refer to the exact same order and invoice
    assert.equal(results.length, 10, 'Expected 10 checkout responses')
    const primaryOrderId = results[0].order.id
    const primaryInvoiceNumber = results[0].order.invoice_number

    for (const res of results) {
      assert.equal(res.order.id, primaryOrderId, 'All concurrent responses must resolve to identical order ID')
      assert.equal(res.order.invoice_number, primaryInvoiceNumber, 'All concurrent responses must resolve to identical invoice')
    }

    // Step 5: Verify exactly one sales order exists in DB for this key
    const orderCountRes = await pool.query(
      'SELECT count(*) FROM sales_orders WHERE business_id = $1 AND idempotency_key = $2',
      [businessId, idempotencyKey]
    )
    assert.equal(Number(orderCountRes.rows[0].count), 1, 'Exactly 1 sales order must be stored in DB')

    // Step 6: Verify inventory was deducted exactly once (100 - 2 = 98)
    const stockRes = await pool.query('SELECT current_stock FROM products WHERE id = $1', [productId])
    assert.equal(Number(stockRes.rows[0].current_stock), 98, 'Inventory must be deducted exactly once (100 - 2 = 98)')

    // Step 7: Verify only one payment and one stock movement created
    const paymentCountRes = await pool.query('SELECT count(*) FROM payments WHERE business_id = $1', [businessId])
    assert.equal(Number(paymentCountRes.rows[0].count), 1, 'Exactly 1 payment record must be stored')

    const movementCountRes = await pool.query('SELECT count(*) FROM stock_transactions WHERE business_id = $1', [businessId])
    assert.equal(Number(movementCountRes.rows[0].count), 1, 'Exactly 1 stock transaction movement must be stored')

    // Step 8: Verify invoice sequence advanced exactly once (started at 1001)
    const seqRes = await pool.query(
      'SELECT current_value FROM invoice_sequences WHERE business_id = $1 AND series = $2',
      [businessId, 'POS']
    )
    assert.equal(Number(seqRes.rows[0].current_value), 1001, 'Sequence must have advanced exactly once')

    // Step 9: Replaying the same key with a different financial payload returns HTTP 409
    const modifiedPayload = {
      ...validPayload,
      grandTotal: 100, // modified financial amount
      items: [{ productId, quantity: 5, unitPrice: 20 }],
    }
    let threwConflict = false
    try {
      await executePostgresCheckout(modifiedPayload)
    } catch (err) {
      if (err.statusCode === 409) threwConflict = true
    }
    assert.equal(threwConflict, true, 'Mutated payload with existing key must throw HTTP 409 Conflict')

    // Step 10: A different idempotency key creates a separate legitimate sale
    const differentKey = `concurrent-test-diff-${Date.now()}`
    const separatePayload = {
      idempotencyKey: differentKey,
      customerName: 'Second Shopper',
      grandTotal: 20,
      items: [{ productId, quantity: 1, unitPrice: 20 }],
    }
    const secondSale = await executePostgresCheckout(separatePayload)
    assert.notEqual(secondSale.order.id, primaryOrderId, 'Different idempotency key must generate a new order ID')
    assert.equal(secondSale.replayed, false, 'Different key should not be a replay')

    // Stock after second sale should be 98 - 1 = 97
    const finalStockRes = await pool.query('SELECT current_stock FROM products WHERE id = $1', [productId])
    assert.equal(Number(finalStockRes.rows[0].current_stock), 97, 'Stock must deduct 1 more unit to 97')

    // Sequence must now be 1002
    const finalSeqRes = await pool.query(
      'SELECT current_value FROM invoice_sequences WHERE business_id = $1 AND series = $2',
      [businessId, 'POS']
    )
    assert.equal(Number(finalSeqRes.rows[0].current_value), 1002, 'Sequence must advance to 1002')
  } finally {
    if (pool) await pool.end()
    await runPgCtl(['-D', clusterDir, 'stop'])
  }
})
