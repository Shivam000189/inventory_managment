import { getPgPool } from '../config/supabase.js'
import { objectIdToUuid } from '../utils/mongoSupabaseMapper.js'
import { ApiError } from '../utils/ApiError.js'

/**
 * Standardize prefix: uppercase alphanumeric and hyphens only, fallback to 'INV'
 */
export function sanitizePrefix(rawPrefix, fallback = 'INV') {
  if (!rawPrefix) return fallback
  const cleaned = String(rawPrefix).replace(/[^A-Za-z0-9-]/g, '').toUpperCase()
  return cleaned || fallback
}

/**
 * Formats sequence value into standard invoice number.
 * e.g. prefix="INV", seq=1001 -> "INV1001" or if prefix ends with '-' "INV-1001"
 * For Indian GST / POS invoice formatting:
 * standard convention is `${prefix}${seq}` (or `${prefix}-${seq}` if prefix has hyphen)
 */
export function formatInvoiceNumber(prefix, seq) {
  const p = sanitizePrefix(prefix, 'INV')
  return `${p}${seq}`
}

/**
 * Atomically generates the next sequence value and formatted invoice number
 * for a business within an active PostgreSQL transaction (or standalone pool query).
 *
 * Concurrency Safety:
 * Uses PostgreSQL `INSERT ... ON CONFLICT (business_id, series) DO UPDATE ... RETURNING current_value`
 * which performs an atomic row lock and increment on the sequence row.
 * Two concurrent transactions will cleanly queue on the row lock, guaranteeing zero duplicate numbers.
 *
 * @param {object} client - pg client (from withTransaction) or pool
 * @param {string} businessId - Business ID (ObjectId or UUID)
 * @param {object} [options]
 * @param {string} [options.series='POS'] - Series identifier (e.g. 'POS', 'ORDER')
 * @param {string} [options.prefix] - Prefix override; defaults to business setting or 'INV'
 * @param {number} [options.startingNumber] - Starting invoice number if row does not exist
 * @returns {Promise<{ invoiceNumber: string, sequenceValue: number, prefix: string }>}
 */
export async function getNextInvoiceNumber(client, businessId, options = {}) {
  const businessUuid = objectIdToUuid(businessId) || String(businessId)
  if (!businessUuid) {
    throw new ApiError(400, 'Invalid business ID for invoice sequence allocation.')
  }

  const series = String(options.series || 'POS').toUpperCase().trim()
  const dbClient = client || getPgPool()

  // 1. Fetch business settings to determine configured prefix & starting number
  let businessPrefix = options.prefix
  let startingNumber = options.startingNumber

  if (businessPrefix === undefined || startingNumber === undefined) {
    const bRes = await dbClient.query(
      'SELECT settings FROM businesses WHERE id = $1',
      [businessUuid]
    )
    const settings = bRes.rows[0]?.settings || {}
    if (businessPrefix === undefined) {
      businessPrefix = settings.invoicePrefix || 'INV'
    }
    if (startingNumber === undefined) {
      startingNumber = Number(settings.startingInvoiceNumber) || 1001
    }
  }

  const cleanPrefix = sanitizePrefix(businessPrefix, 'INV')
  const startVal = Math.max(1, Number(startingNumber) || 1001)

  // 2. Atomic UPSERT with RETURNING current_value
  // If no record exists for (business_id, series), initialize with startVal.
  // If record exists:
  // - If the configured startVal is higher than current_value, advance sequence to startVal.
  // - Otherwise, sequentially increment current_value by 1.
  // - Never decrease sequence value if an admin enters a lower startVal.
  // - Prefix updates to the latest configured prefix without resetting the counter.
  // Both paths execute with row-level locking guaranteed by Postgres engine.
  const query = `
    INSERT INTO invoice_sequences (business_id, series, current_value, prefix, updated_at)
    VALUES ($1, $2, $3, $4, NOW())
    ON CONFLICT (business_id, series)
    DO UPDATE SET
      current_value = GREATEST(invoice_sequences.current_value + 1, EXCLUDED.current_value),
      prefix = EXCLUDED.prefix,
      updated_at = NOW()
    RETURNING current_value, prefix;
  `

  const result = await dbClient.query(query, [
    businessUuid,
    series,
    startVal,
    cleanPrefix,
  ])

  if (!result.rows || result.rows.length === 0) {
    throw new ApiError(500, 'Failed to allocate sequence number for invoice.')
  }

  const row = result.rows[0]
  const sequenceValue = Number(row.current_value)
  const activePrefix = row.prefix || cleanPrefix
  const invoiceNumber = formatInvoiceNumber(activePrefix, sequenceValue)

  return {
    invoiceNumber,
    sequenceValue,
    prefix: activePrefix,
    series,
  }
}

/**
 * Returns the current sequence status without incrementing.
 */
export async function getInvoiceSequenceStatus(client, businessId, series = 'POS') {
  const businessUuid = objectIdToUuid(businessId) || String(businessId)
  const dbClient = client || getPgPool()
  const res = await dbClient.query(
    'SELECT current_value, prefix, updated_at FROM invoice_sequences WHERE business_id = $1 AND series = $2',
    [businessUuid, String(series).toUpperCase().trim()]
  )
  if (!res.rows.length) return null
  return {
    sequenceValue: Number(res.rows[0].current_value),
    prefix: res.rows[0].prefix,
    updatedAt: res.rows[0].updated_at,
  }
}

