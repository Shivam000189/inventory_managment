import crypto from 'node:crypto'
import { getPgPool } from '../config/supabase.js'
import { ApiError } from './ApiError.js'
import { toObjectId } from '../validators/assert.js'

const IDEM_KEY_REGEX = /^[A-Za-z0-9_\-:.]{8,128}$/

/** Recursively sorts object keys for deterministic JSON serialization. */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }
  const keys = Object.keys(value).sort()
  const entries = keys
    .filter((k) => value[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`)
  return `{${entries.join(',')}}`
}

export function computeFingerprint(payload) {
  return crypto.createHash('sha256').update(stableStringify(payload ?? {})).digest('hex')
}

export function extractIdempotencyKey(req, { required = true, scope = 'operation' } = {}) {
  const raw = req?.get?.('Idempotency-Key') ?? req?.headers?.['idempotency-key'] ?? req?.body?.idempotencyKey
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    if (required) {
      throw ApiError.badRequest('Idempotency-Key header is required.')
    }
    console.warn(`[Idempotency] Missing Idempotency-Key for optional scope "${scope}"`)
    return null
  }
  const key = String(raw).trim()
  if (!IDEM_KEY_REGEX.test(key)) {
    throw ApiError.badRequest('Idempotency-Key must be 8-128 characters using [A-Za-z0-9_-:.].')
  }
  return key
}

/**
 * Executes `handler(session)` inside the caller's PostgreSQL transaction with
 * idempotency guarantees backed by `idempotency_keys`.
 */
export async function withIdempotency({
  session,
  businessId,
  userId = null,
  scope,
  key,
  payload,
  responseStatus = 201,
  handler,
}) {
  if (!key) {
    const body = await handler(session)
    return { replayed: false, status: responseStatus, body }
  }

  if (!IDEM_KEY_REGEX.test(String(key))) {
    throw ApiError.badRequest('Idempotency-Key must be 8-128 characters using [A-Za-z0-9_-:.].')
  }

  const bId = toObjectId(businessId, 'business')
  const uId = userId ? toObjectId(userId, 'user') : null
  const fingerprint = computeFingerprint(payload)

  const insertRes = await session.query(
    `INSERT INTO idempotency_keys
       (business_id, user_id, scope, idempotency_key, request_fingerprint, status)
     VALUES ($1, $2, $3, $4, $5, 'in_progress')
     ON CONFLICT (business_id, scope, idempotency_key) DO NOTHING
     RETURNING *`,
    [bId, uId, scope, key, fingerprint],
  )

  if (insertRes.rows.length === 0) {
    const existingRes = await session.query(
      `SELECT * FROM idempotency_keys
       WHERE business_id = $1 AND scope = $2 AND idempotency_key = $3
       FOR UPDATE`,
      [bId, scope, key],
    )
    const existing = existingRes.rows[0]
    if (!existing) {
      throw ApiError.conflict('Request already in progress.')
    }
    if (existing.request_fingerprint !== fingerprint) {
      throw ApiError.conflict('Idempotency key reused with different request.')
    }
    if (existing.status === 'completed') {
      return {
        replayed: true,
        status: existing.response_status || responseStatus,
        body: existing.response_body,
      }
    }
    throw ApiError.conflict('Request already in progress.')
  }

  const idemRow = insertRes.rows[0]
  const body = await handler(session)

  await session.query(
    `UPDATE idempotency_keys
     SET status = 'completed', response_status = $1, response_body = $2::jsonb
     WHERE id = $3`,
    [responseStatus, JSON.stringify(body ?? null), idemRow.id],
  )

  return { replayed: false, status: responseStatus, body }
}

/** Deletes expired idempotency keys; intended to be called from a scheduled cron job. */
export async function purgeExpiredIdempotencyKeys() {
  const pool = getPgPool()
  const res = await pool.query('DELETE FROM idempotency_keys WHERE expires_at < NOW()')
  return res.rowCount || 0
}
