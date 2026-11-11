import assert from 'node:assert/strict'
import test from 'node:test'
import {
  sanitizePrefix,
  formatInvoiceNumber,
  getNextInvoiceNumber,
  getInvoiceSequenceStatus,
} from '../services/invoiceSequenceService.js'
import { parseHistoricalNumber, seedSequenceWatermarks } from '../scripts/seed-sequence-watermarks.js'
import { getPgPool } from '../config/supabase.js'

// ==========================================
// TEST SUITE: Phase 4.2 Comprehensive Integration & Sequence Suite
// ==========================================

test('1. Sequence Semantics: First allocation uses configured starting number', async () => {
  const store = new Map()
  const mockClient = {
    async query(sql, params) {
      if (sql.includes('SELECT settings FROM businesses')) {
        return { rows: [{ settings: { invoicePrefix: 'INV', startingInvoiceNumber: 1001 } }] }
      }
      if (sql.includes('INSERT INTO invoice_sequences')) {
        const [businessId, series, startVal, prefix] = params
        const key = `${businessId}:${series}`
        const existing = store.get(key)
        if (!existing) {
          store.set(key, { currentValue: startVal, prefix })
          return { rows: [{ current_value: startVal, prefix }] }
        } else {
          const nextVal = Math.max(existing.currentValue + 1, startVal)
          existing.currentValue = nextVal
          return { rows: [{ current_value: nextVal, prefix }] }
        }
      }
      return { rows: [] }
    },
  }

  const res = await getNextInvoiceNumber(mockClient, 'biz-init', { series: 'POS' })
  assert.equal(res.sequenceValue, 1001)
  assert.equal(res.invoiceNumber, 'INV1001')
})

test('2. Sequence Semantics: Subsequent allocations increment by 1', async () => {
  const store = new Map()
  const mockClient = {
    async query(sql, params) {
      if (sql.includes('SELECT settings FROM businesses')) {
        return { rows: [{ settings: { invoicePrefix: 'INV', startingInvoiceNumber: 1001 } }] }
      }
      if (sql.includes('INSERT INTO invoice_sequences')) {
        const [businessId, series, startVal, prefix] = params
        const key = `${businessId}:${series}`
        const existing = store.get(key)
        if (!existing) {
          store.set(key, { currentValue: startVal, prefix })
          return { rows: [{ current_value: startVal, prefix }] }
        } else {
          const nextVal = Math.max(existing.currentValue + 1, startVal)
          existing.currentValue = nextVal
          return { rows: [{ current_value: nextVal, prefix }] }
        }
      }
      return { rows: [] }
    },
  }

  await getNextInvoiceNumber(mockClient, 'biz-subseq', { series: 'POS' })
  const second = await getNextInvoiceNumber(mockClient, 'biz-subseq', { series: 'POS' })
  const third = await getNextInvoiceNumber(mockClient, 'biz-subseq', { series: 'POS' })

  assert.equal(second.sequenceValue, 1002)
  assert.equal(third.sequenceValue, 1003)
})

test('3. Sequence Semantics: Increasing starting number advances sequence to new value', async () => {
  let storedVal = 1005
  const mockClient = {
    async query(sql, params) {
      if (sql.includes('INSERT INTO invoice_sequences')) {
        const [,, startVal, prefix] = params
        storedVal = Math.max(storedVal + 1, startVal)
        return { rows: [{ current_value: storedVal, prefix }] }
      }
      return { rows: [] }
    },
  }

  // Admin updates startingInvoiceNumber to 5000 in Settings
  const res = await getNextInvoiceNumber(mockClient, 'biz-adv', {
    series: 'POS',
    prefix: 'INV',
    startingNumber: 5000,
  })

  assert.equal(res.sequenceValue, 5000)
  assert.equal(res.invoiceNumber, 'INV5000')
})

test('4. Sequence Semantics: Lowering starting number preserves high watermark and never regresses', async () => {
  let storedVal = 5002
  const mockClient = {
    async query(sql, params) {
      if (sql.includes('INSERT INTO invoice_sequences')) {
        const [,, startVal, prefix] = params
        storedVal = Math.max(storedVal + 1, startVal)
        return { rows: [{ current_value: storedVal, prefix }] }
      }
      return { rows: [] }
    },
  }

  // Admin erroneously enters starting number = 1000 after sequence is at 5002
  const res = await getNextInvoiceNumber(mockClient, 'biz-adv', {
    series: 'POS',
    prefix: 'INV',
    startingNumber: 1000,
  })

  // Must increment to 5003, NOT move backwards to 1000
  assert.equal(res.sequenceValue, 5003)
  assert.equal(res.invoiceNumber, 'INV5003')
})

test('5. Sequence Semantics: Changing prefix updates prefix string without resetting sequence', async () => {
  let storedVal = 1010
  let storedPrefix = 'INV'

  const mockClient = {
    async query(sql, params) {
      if (sql.includes('INSERT INTO invoice_sequences')) {
        const [,,, prefix] = params
        storedVal += 1
        storedPrefix = prefix
        return { rows: [{ current_value: storedVal, prefix: storedPrefix }] }
      }
      return { rows: [] }
    },
  }

  const res = await getNextInvoiceNumber(mockClient, 'biz-prefix', {
    series: 'POS',
    prefix: 'RETAIL-',
    startingNumber: 1000,
  })

  assert.equal(res.sequenceValue, 1011)
  assert.equal(res.invoiceNumber, 'RETAIL-1011')
})

test('6. Historical Parser: Reliably parses diverse historical numbers and formats', () => {
  assert.deepEqual(parseHistoricalNumber('1001'), { num: 1001, prefix: '' })
  assert.deepEqual(parseHistoricalNumber('001001'), { num: 1001, prefix: '' })
  assert.deepEqual(parseHistoricalNumber('INV1001'), { num: 1001, prefix: 'INV' })
  assert.deepEqual(parseHistoricalNumber('INV-2024-001001'), { num: 1001, prefix: 'INV-2024-' })
  assert.deepEqual(parseHistoricalNumber('SO-505'), { num: 505, prefix: 'SO-' })
  assert.equal(parseHistoricalNumber('INVALID_NO_DIGITS'), null)
  assert.equal(parseHistoricalNumber(''), null)
  assert.equal(parseHistoricalNumber(null), null)
})

test('7. Migration Re-run Safety: seedSequenceWatermarks is idempotent and non-destructive', async () => {
  const result = await seedSequenceWatermarks()
  assert.ok(result.sequencesUpdated >= 0)

  // Re-run second time to confirm idempotency
  const result2 = await seedSequenceWatermarks()
  assert.equal(result.sequencesUpdated, result2.sequencesUpdated)
})

test('8. Real PostgreSQL Concurrency & Unique Constraints (Live Pool)', async () => {
  const pool = getPgPool()
  const testBusinessId = '55bf2979-a972-4378-ab14-310dc654e8aa' // existing seed business
  const series = 'TEST_CONCURRENT'

  // Clean test series record if exists
  await pool.query(
    'DELETE FROM invoice_sequences WHERE business_id = $1 AND series = $2',
    [testBusinessId, series]
  )

  // Run 10 parallel atomic allocations across separate PostgreSQL queries
  const promises = []
  for (let i = 0; i < 10; i++) {
    promises.push(
      getNextInvoiceNumber(pool, testBusinessId, {
        series,
        prefix: 'TST',
        startingNumber: 2001,
      })
    )
  }

  const results = await Promise.all(promises)
  const numbers = results.map((r) => r.invoiceNumber)

  assert.equal(numbers.length, 10)
  assert.equal(new Set(numbers).size, 10, 'All 10 allocations against live PostgreSQL must be unique')
  assert.equal(numbers.includes('TST2001'), true)
  assert.equal(numbers.includes('TST2010'), true)

  // Cleanup test series
  await pool.query(
    'DELETE FROM invoice_sequences WHERE business_id = $1 AND series = $2',
    [testBusinessId, series]
  )
})

