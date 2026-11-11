import { getPgPool } from '../config/supabase.js'

/**
 * Historical invoice and order sequence parser.
 * Supports patterns:
 * - Direct numbers: "1001", "001001"
 * - Hyphenated / Delimited: "INV-1001", "SO-1001", "INV-20261110-001001"
 * - Prefix-attached: "INV1001", "SO1001"
 */
export function parseHistoricalNumber(raw) {
  if (!raw || typeof raw !== 'string') return null
  const str = raw.trim()
  if (!str) return null

  // 1. Direct integer
  if (/^\d+$/.test(str)) {
    return { num: parseInt(str, 10), prefix: '' }
  }

  // 2. Trailing numeric digits after non-digits
  const match = str.match(/^(.*?)(\d+)$/)
  if (match) {
    const prefix = match[1]
    const num = parseInt(match[2], 10)
    return { num, prefix }
  }

  return null
}

/**
 * Safely seeds existing sequence high watermarks into invoice_sequences.
 * Requirements:
 * - Scans existing sales_orders for highest numeric values per business and series.
 * - Handles both POS channel and Order channel.
 * - Uses GREATEST to never decrement an existing sequence.
 * - Idempotent and safe to run multiple times.
 */
export async function seedSequenceWatermarks() {
  const pool = getPgPool()
  console.log('[Migration] Starting sequence watermark seeding for existing businesses...')

  // 1. Query all sales_orders grouped by business_id and channel
  const ordersRes = await pool.query(`
    SELECT business_id, channel, order_number, invoice_number
    FROM sales_orders
    ORDER BY created_at ASC;
  `)

  console.log(`[Migration] Found ${ordersRes.rows.length} existing sales order record(s) in database.`)

  const businessMaxValues = new Map() // key: `${business_id}:${series}` -> { maxVal, prefix, unparseableCount }

  for (const row of ordersRes.rows) {
    const businessId = row.business_id
    const channel = row.channel || 'Order'
    const series = channel === 'POS' ? 'POS' : 'SO'
    const key = `${businessId}:${series}`

    if (!businessMaxValues.has(key)) {
      businessMaxValues.set(key, {
        businessId,
        series,
        maxVal: 0,
        prefix: series === 'POS' ? 'INV' : 'SO-',
        unparseableCount: 0,
      })
    }

    const state = businessMaxValues.get(key)
    const candidates = [row.invoice_number, row.order_number].filter(Boolean)

    let parsedAny = false
    for (const cand of candidates) {
      const parsed = parseHistoricalNumber(cand)
      if (parsed && !isNaN(parsed.num)) {
        if (parsed.num > state.maxVal) {
          state.maxVal = parsed.num
          if (parsed.prefix) state.prefix = parsed.prefix
        }
        parsedAny = true
      }
    }

    if (!parsedAny && candidates.length > 0) {
      state.unparseableCount += 1
      console.warn(`[Migration] Unparseable historical number for business ${businessId} (${series}):`, candidates)
    }
  }

  // 2. Also ensure every existing business from `businesses` table has a default sequence record
  const bizRes = await pool.query('SELECT id, settings FROM businesses')
  for (const biz of bizRes.rows) {
    const bId = biz.id
    const settings = biz.settings || {}
    const startNum = Number(settings.startingInvoiceNumber) || 1001
    const invPrefix = settings.invoicePrefix || 'INV'

    // POS series
    const posKey = `${bId}:POS`
    if (!businessMaxValues.has(posKey)) {
      businessMaxValues.set(posKey, {
        businessId: bId,
        series: 'POS',
        maxVal: Math.max(0, startNum - 1),
        prefix: invPrefix,
        unparseableCount: 0,
      })
    }

    // SO series
    const soKey = `${bId}:SO`
    if (!businessMaxValues.has(soKey)) {
      businessMaxValues.set(soKey, {
        businessId: bId,
        series: 'SO',
        maxVal: 1000,
        prefix: 'SO-',
        unparseableCount: 0,
      })
    }
  }

  // 3. Atomically upsert sequence high watermarks into invoice_sequences
  let upsertedCount = 0
  for (const entry of businessMaxValues.values()) {
    const query = `
      INSERT INTO invoice_sequences (business_id, series, current_value, prefix, updated_at)
      VALUES ($1, $2, $3, $4, NOW())
      ON CONFLICT (business_id, series)
      DO UPDATE SET
        current_value = GREATEST(invoice_sequences.current_value, EXCLUDED.current_value),
        updated_at = NOW();
    `
    await pool.query(query, [entry.businessId, entry.series, entry.maxVal, entry.prefix])
    upsertedCount += 1
  }

  console.log(`✓ [Migration] Successfully ensured/seeded ${upsertedCount} sequence entries across businesses.`)
  return {
    ordersChecked: ordersRes.rows.length,
    sequencesUpdated: upsertedCount,
  }
}

if (process.argv[1]?.endsWith('seed-sequence-watermarks.js')) {
  seedSequenceWatermarks()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Migration] Failed:', err)
      process.exit(1)
    })
}

