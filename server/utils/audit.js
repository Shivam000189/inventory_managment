import { getPgPool } from '../config/supabase.js'
import { toObjectId } from '../validators/assert.js'

const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'csrfToken',
  'sr_session',
  'sr_csrf',
  'resetPasswordTokenHash',
  'reset_password_token_hash',
  'jwtSecret',
])

function redact(value) {
  if (value === null || value === undefined || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(redact)
  const out = {}
  for (const [k, v] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(k)) continue
    out[k] = redact(v)
  }
  return out
}

/**
 * Persists a business-scoped audit log entry.
 * Uses the active transaction `session` when provided so audit records commit atomically.
 */
export async function audit(session, req, { action, entity, entityId = null, before = null, after = null }) {
  const businessId = req?.businessId || req?.user?.business
  if (!businessId) return null

  const bId = toObjectId(businessId, 'business')
  const rawUserId = req?.auth?.userId || req?.user?._id || req?.user?.id || null
  const uId = rawUserId ? toObjectId(rawUserId, 'user') : null
  const ip = req?.ip || req?.headers?.['x-forwarded-for'] || null
  const requestId = req?.id || req?.headers?.['x-request-id'] || null

  const executor = session && typeof session.query === 'function' ? session : getPgPool()
  await executor.query(
    `INSERT INTO audit_logs
       (business_id, user_id, action, entity, entity_id, before, after, ip, request_id)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)`,
    [
      bId,
      uId,
      String(action),
      String(entity),
      entityId ? String(entityId) : null,
      before !== null && before !== undefined ? JSON.stringify(redact(before)) : null,
      after !== null && after !== undefined ? JSON.stringify(redact(after)) : null,
      ip ? String(ip) : null,
      requestId ? String(requestId) : null,
    ],
  )
  return true
}
