import { getPgPool } from '../config/supabase.js'
import { escapeLike } from '../repositories/platformRepository.js'
import { insertPlatformAuditEvent } from './platformAuditService.js'
import { ApiError } from '../utils/ApiError.js'
import { assert, isEmail } from '../validators/assert.js'

const SUBSCRIPTION_STATUSES = new Set(['active', 'trialing', 'past_due', 'cancelled'])
const BILLING_CYCLES = new Set(['monthly', 'yearly'])

export const PLATFORM_FEATURE_CATALOG = [
  { key: 'dashboard', label: 'Overview Dashboard', category: 'Core' },
  { key: 'products', label: 'Product Catalog & SKUs', category: 'Core' },
  { key: 'inventory', label: 'Inventory & Stock Adjustments', category: 'Core' },
  { key: 'pos', label: 'POS Billing & Checkout', category: 'Sales & POS' },
  { key: 'sales', label: 'Sales Orders & Invoices', category: 'Sales & POS' },
  { key: 'returns', label: 'Returns & Refunds', category: 'Sales & POS' },
  { key: 'customers', label: 'Customers & Credit Ledger', category: 'Sales & POS' },
  { key: 'payments', label: 'Payments & UPI Reconciliation', category: 'Sales & POS' },
  { key: 'purchases', label: 'Purchase Orders', category: 'Supply Chain' },
  { key: 'receiving', label: 'GRN & Stock Receiving', category: 'Supply Chain' },
  { key: 'suppliers', label: 'Supplier Management', category: 'Supply Chain' },
  { key: 'reports', label: 'Reports & Analytics', category: 'Intelligence' },
  { key: 'team', label: 'Team & Role Management', category: 'Administration' },
  { key: 'settings', label: 'Business Settings & Tax/GST', category: 'Administration' },
  { key: 'batches', label: 'Batch & Lot Tracking', category: 'Industry Modules' },
  { key: 'expiry', label: 'Expiry Alerts & FEFO', category: 'Industry Modules' },
  { key: 'serialNumbers', label: 'Serial & IMEI Tracking', category: 'Industry Modules' },
  { key: 'warranties', label: 'Warranty Tracking', category: 'Industry Modules' },
  { key: 'variants', label: 'Size, Color & Variant Grid', category: 'Industry Modules' },
  { key: 'promotions', label: 'Promotions, Coupons & Loyalty', category: 'Industry Modules' },
  { key: 'bulkImport', label: 'Bulk CSV/Excel Import', category: 'Automation' },
]

const VALID_FEATURE_KEYS = new Set(PLATFORM_FEATURE_CATALOG.map((item) => item.key))

let schemaReadyPromise = null

export async function ensurePlatformManagementSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool = getPgPool()
      await pool.query(`
        CREATE TABLE IF NOT EXISTS subscription_plans (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          description TEXT NOT NULL DEFAULT '',
          monthly_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
          yearly_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
          currency TEXT NOT NULL DEFAULT 'INR',
          max_users INT NOT NULL DEFAULT 5,
          max_products INT NOT NULL DEFAULT 500,
          features TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
          highlights TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
          is_popular BOOLEAN NOT NULL DEFAULT FALSE,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE subscription_plans
          ADD COLUMN IF NOT EXISTS highlights TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

        CREATE TABLE IF NOT EXISTS business_subscriptions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          business_id UUID NOT NULL UNIQUE REFERENCES businesses(id) ON DELETE CASCADE,
          plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trialing', 'past_due', 'cancelled')),
          billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
          starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          ends_at TIMESTAMPTZ DEFAULT NULL,
          notes TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS platform_settings (
          id TEXT PRIMARY KEY DEFAULT 'default',
          platform_name TEXT NOT NULL DEFAULT 'StockRoom',
          support_email TEXT NOT NULL DEFAULT 'info@aflix.co.in',
          default_currency TEXT NOT NULL DEFAULT 'INR',
          default_trial_days INT NOT NULL DEFAULT 14,
          allow_self_signup BOOLEAN NOT NULL DEFAULT FALSE,
          maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `)

      const DEFAULT_LANDING_PLANS = [
        {
          name: 'Starter',
          slug: 'starter',
          description: 'Ideal for small businesses and single-warehouse teams.',
          monthlyPrice: 299,
          yearlyPrice: 2990,
          currency: 'INR',
          maxUsers: 3,
          maxProducts: 2500,
          features: ['dashboard', 'products', 'inventory', 'pos', 'sales', 'customers', 'settings'],
          highlights: [
            'Up to 2,500 active SKUs',
            '1 warehouse location',
            'Barcode & QR scanning',
            'Shopify & WooCommerce sync',
            'Low-stock email alerts',
          ],
          isPopular: false,
          isActive: true,
        },
        {
          name: 'Growth',
          slug: 'growth',
          description: 'Complete automation for growing multi-channel businesses.',
          monthlyPrice: 349,
          yearlyPrice: 3490,
          currency: 'INR',
          maxUsers: 15,
          maxProducts: 25000,
          features: ['dashboard', 'products', 'inventory', 'pos', 'sales', 'returns', 'customers', 'payments', 'purchases', 'receiving', 'suppliers', 'reports', 'team', 'settings', 'bulkImport'],
          highlights: [
            'Up to 25,000 active SKUs',
            'Up to 5 warehouse locations',
            'Automated purchase orders',
            'AI demand forecasting',
            'Batch / Lot tracking',
            'Priority support',
          ],
          isPopular: true,
          isActive: true,
        },
        {
          name: 'Enterprise',
          slug: 'enterprise',
          description: 'Advanced inventory control for large-scale businesses.',
          monthlyPrice: 399,
          yearlyPrice: 3990,
          currency: 'INR',
          maxUsers: 100,
          maxProducts: 100000,
          features: PLATFORM_FEATURE_CATALOG.map((f) => f.key),
          highlights: [
            'Unlimited SKUs',
            'Unlimited warehouses',
            'Custom ERP integrations',
            'RFID hardware integration',
            'Custom SLA',
            'Dedicated account manager',
          ],
          isPopular: false,
          isActive: true,
        },
      ]

      const { rows: countRows } = await pool.query('SELECT COUNT(*)::int AS count FROM subscription_plans')
      if (countRows[0].count === 0) {
        for (const plan of DEFAULT_LANDING_PLANS) {
          await pool.query(
            `INSERT INTO subscription_plans
               (name, slug, description, monthly_price, yearly_price, currency, max_users, max_products, features, highlights, is_popular, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [
              plan.name, plan.slug, plan.description, plan.monthlyPrice, plan.yearlyPrice,
              plan.currency, plan.maxUsers, plan.maxProducts, plan.features, plan.highlights,
              plan.isPopular, plan.isActive,
            ],
          )
        }
      } else {
        // Align unmodified legacy default seed (starter ₹999, pro ₹2499, enterprise ₹5999) to Landing Page plans
        const { rows: legacyPro } = await pool.query(
          `SELECT p.id, COUNT(bs.id)::int AS sub_count
           FROM subscription_plans p
           LEFT JOIN business_subscriptions bs ON bs.plan_id = p.id
           WHERE p.slug = 'pro' AND p.monthly_price = 2499
           GROUP BY p.id`,
        )
        if (legacyPro.length > 0 && legacyPro[0].sub_count === 0) {
          const [starterDef, growthDef, enterpriseDef] = DEFAULT_LANDING_PLANS
          await pool.query(
            `UPDATE subscription_plans
             SET name = $1, description = $2, monthly_price = $3, yearly_price = $4, max_products = $5, highlights = $6, is_popular = $7
             WHERE slug = 'starter' AND monthly_price = 999`,
            [starterDef.name, starterDef.description, starterDef.monthlyPrice, starterDef.yearlyPrice, starterDef.maxProducts, starterDef.highlights, starterDef.isPopular],
          )
          await pool.query(
            `UPDATE subscription_plans
             SET name = $1, slug = $2, description = $3, monthly_price = $4, yearly_price = $5, max_products = $6, highlights = $7, is_popular = $8
             WHERE slug = 'pro' AND monthly_price = 2499`,
            [growthDef.name, growthDef.slug, growthDef.description, growthDef.monthlyPrice, growthDef.yearlyPrice, growthDef.maxProducts, growthDef.highlights, growthDef.isPopular],
          )
          await pool.query(
            `UPDATE subscription_plans
             SET name = $1, description = $2, monthly_price = $3, yearly_price = $4, max_products = $5, highlights = $6, is_popular = $7
             WHERE slug = 'enterprise' AND monthly_price = 5999`,
            [enterpriseDef.name, enterpriseDef.description, enterpriseDef.monthlyPrice, enterpriseDef.yearlyPrice, enterpriseDef.maxProducts, enterpriseDef.highlights, enterpriseDef.isPopular],
          )
        }

        // Backfill empty highlights for any matching core slugs without overwriting custom edits
        for (const plan of DEFAULT_LANDING_PLANS) {
          await pool.query(
            `UPDATE subscription_plans
             SET highlights = $1
             WHERE slug = $2 AND (highlights IS NULL OR cardinality(highlights) = 0)`,
            [plan.highlights, plan.slug],
          )
        }
      }

      await pool.query(
        `INSERT INTO platform_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING`,
      )
    })().catch((err) => {
      schemaReadyPromise = null
      throw err
    })
  }
  await schemaReadyPromise
}

function mapPlanRow(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description || '',
    monthlyPrice: Number(row.monthly_price ?? 0),
    yearlyPrice: Number(row.yearly_price ?? 0),
    currency: row.currency || 'INR',
    maxUsers: Number(row.max_users ?? 5),
    maxProducts: Number(row.max_products ?? 500),
    features: Array.isArray(row.features) ? row.features : [],
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    isPopular: Boolean(row.is_popular),
    isActive: Boolean(row.is_active),
    subscriberCount: Number(row.subscriber_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function sanitizePlanPayload(body, isUpdate = false) {
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  assert(name.length >= 2 && name.length <= 80, 'Plan name must be between 2 and 80 characters.')

  const rawSlug = typeof body?.slug === 'string' && body.slug.trim() ? body.slug.trim() : name
  const slug = rawSlug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  assert(slug.length >= 2 && slug.length <= 60, 'Plan slug must contain at least 2 alphanumeric characters.')

  const description = typeof body?.description === 'string' ? body.description.trim().slice(0, 300) : ''
  const monthlyPrice = Number(body?.monthlyPrice ?? 0)
  const yearlyPrice = Number(body?.yearlyPrice ?? 0)
  assert(Number.isFinite(monthlyPrice) && monthlyPrice >= 0, 'Monthly price must be 0 or greater.')
  assert(Number.isFinite(yearlyPrice) && yearlyPrice >= 0, 'Yearly price must be 0 or greater.')

  const currency = typeof body?.currency === 'string' && /^[A-Za-z]{3}$/.test(body.currency.trim())
    ? body.currency.trim().toUpperCase()
    : 'INR'

  const maxUsers = Number(body?.maxUsers ?? 5)
  const maxProducts = Number(body?.maxProducts ?? 500)
  assert(Number.isInteger(maxUsers) && maxUsers >= 1 && maxUsers <= 100000, 'Max users must be an integer >= 1.')
  assert(Number.isInteger(maxProducts) && maxProducts >= 1 && maxProducts <= 10000000, 'Max products must be an integer >= 1.')

  const features = Array.isArray(body?.features)
    ? [...new Set(body.features.filter((f) => typeof f === 'string' && VALID_FEATURE_KEYS.has(f)))]
    : isUpdate
      ? undefined
      : ['dashboard', 'products', 'inventory', 'settings']

  const highlights = Array.isArray(body?.highlights)
    ? body.highlights
      .filter((h) => typeof h === 'string')
      .map((h) => h.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 12)
    : isUpdate
      ? undefined
      : []

  return {
    name,
    slug,
    description,
    monthlyPrice,
    yearlyPrice,
    currency,
    maxUsers,
    maxProducts,
    features,
    highlights,
    isPopular: Boolean(body?.isPopular),
    isActive: body?.isActive === undefined ? true : Boolean(body.isActive),
  }
}

export async function listSubscriptionPlans() {
  await ensurePlatformManagementSchema()
  const { rows } = await getPgPool().query(`
    SELECT
      p.*,
      COUNT(bs.id)::int AS subscriber_count
    FROM subscription_plans p
    LEFT JOIN business_subscriptions bs ON bs.plan_id = p.id
    GROUP BY p.id
    ORDER BY p.monthly_price ASC, p.created_at ASC
  `)
  return {
    plans: rows.map(mapPlanRow),
    featureCatalog: PLATFORM_FEATURE_CATALOG,
  }
}

export async function listPublicSubscriptionPlans() {
  await ensurePlatformManagementSchema()
  const { rows } = await getPgPool().query(`
    SELECT id, name, slug, description, monthly_price, yearly_price, currency, highlights, is_popular
    FROM subscription_plans
    WHERE is_active = TRUE
    ORDER BY monthly_price ASC, created_at ASC
    LIMIT 3
  `)
  return {
    plans: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description || '',
      monthlyPrice: Number(row.monthly_price ?? 0),
      yearlyPrice: Number(row.yearly_price ?? 0),
      currency: row.currency || 'INR',
      highlights: Array.isArray(row.highlights) ? row.highlights : [],
      isPopular: Boolean(row.is_popular),
    })),
  }
}

export async function createSubscriptionPlan(actor, body, req) {
  await ensurePlatformManagementSchema()
  const data = sanitizePlanPayload(body, false)
  const pool = getPgPool()
  const { rows: existing } = await pool.query('SELECT id FROM subscription_plans WHERE slug = $1', [data.slug])
  if (existing.length > 0) {
    throw ApiError.conflict(`A plan with slug "${data.slug}" already exists.`)
  }
  const { rows } = await pool.query(
    `INSERT INTO subscription_plans
       (name, slug, description, monthly_price, yearly_price, currency, max_users, max_products, features, highlights, is_popular, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *, 0::int AS subscriber_count`,
    [
      data.name, data.slug, data.description, data.monthlyPrice, data.yearlyPrice,
      data.currency, data.maxUsers, data.maxProducts, data.features, data.highlights,
      data.isPopular, data.isActive,
    ],
  )
  await insertPlatformAuditEvent(pool, {
    actorUserId: actor.id,
    action: 'plan.created',
    targetType: 'subscription_plan',
    targetId: rows[0].id,
    metadata: { name: data.name, slug: data.slug },
    req,
  })
  return mapPlanRow(rows[0])
}

export async function updateSubscriptionPlan(actor, planId, body, req) {
  await ensurePlatformManagementSchema()
  const data = sanitizePlanPayload(body, true)
  const pool = getPgPool()
  const { rows: existing } = await pool.query('SELECT * FROM subscription_plans WHERE id = $1', [planId])
  if (existing.length === 0) throw ApiError.notFound('Subscription plan not found.')

  const { rows: slugConflict } = await pool.query(
    'SELECT id FROM subscription_plans WHERE slug = $1 AND id <> $2',
    [data.slug, planId],
  )
  if (slugConflict.length > 0) {
    throw ApiError.conflict(`Another plan already uses slug "${data.slug}".`)
  }

  const nextFeatures = data.features !== undefined ? data.features : existing[0].features
  const nextHighlights = data.highlights !== undefined ? data.highlights : (existing[0].highlights || [])
  const { rows } = await pool.query(
    `UPDATE subscription_plans
     SET name = $1, slug = $2, description = $3, monthly_price = $4, yearly_price = $5,
         currency = $6, max_users = $7, max_products = $8, features = $9, highlights = $10,
         is_popular = $11, is_active = $12, updated_at = NOW()
     WHERE id = $13
     RETURNING *`,
    [
      data.name, data.slug, data.description, data.monthlyPrice, data.yearlyPrice,
      data.currency, data.maxUsers, data.maxProducts, nextFeatures, nextHighlights,
      data.isPopular, data.isActive, planId,
    ],
  )
  const { rows: subCount } = await pool.query(
    'SELECT COUNT(*)::int AS subscriber_count FROM business_subscriptions WHERE plan_id = $1',
    [planId],
  )
  await insertPlatformAuditEvent(pool, {
    actorUserId: actor.id,
    action: 'plan.updated',
    targetType: 'subscription_plan',
    targetId: planId,
    metadata: { name: data.name },
    req,
  })
  return mapPlanRow({ ...rows[0], subscriber_count: subCount[0].subscriber_count })
}

export async function deleteSubscriptionPlan(actor, planId, req) {
  await ensurePlatformManagementSchema()
  const pool = getPgPool()
  const { rows: existing } = await pool.query('SELECT id, name FROM subscription_plans WHERE id = $1', [planId])
  if (existing.length === 0) throw ApiError.notFound('Subscription plan not found.')

  const { rows: subs } = await pool.query(
    'SELECT COUNT(*)::int AS count FROM business_subscriptions WHERE plan_id = $1',
    [planId],
  )
  if (subs[0].count > 0) {
    throw ApiError.conflict('Cannot delete a plan with active business subscriptions. Reassign subscribers first.')
  }

  await pool.query('DELETE FROM subscription_plans WHERE id = $1', [planId])
  await insertPlatformAuditEvent(pool, {
    actorUserId: actor.id,
    action: 'plan.deleted',
    targetType: 'subscription_plan',
    targetId: planId,
    metadata: { name: existing[0].name },
    req,
  })
  return { id: planId, deleted: true }
}

export async function updatePlanFeatures(actor, planId, body, req) {
  await ensurePlatformManagementSchema()
  assert(Array.isArray(body?.features), 'features must be an array of feature keys.')
  const features = [...new Set(body.features.filter((f) => typeof f === 'string' && VALID_FEATURE_KEYS.has(f)))]
  const pool = getPgPool()
  const { rows } = await pool.query(
    `UPDATE subscription_plans
     SET features = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [features, planId],
  )
  if (rows.length === 0) throw ApiError.notFound('Subscription plan not found.')
  const { rows: subCount } = await pool.query(
    'SELECT COUNT(*)::int AS subscriber_count FROM business_subscriptions WHERE plan_id = $1',
    [planId],
  )
  await insertPlatformAuditEvent(pool, {
    actorUserId: actor.id,
    action: 'plan.features_updated',
    targetType: 'subscription_plan',
    targetId: planId,
    metadata: { featureCount: features.length },
    req,
  })
  return mapPlanRow({ ...rows[0], subscriber_count: subCount[0].subscriber_count })
}

export async function listBusinessSubscriptions(query = {}) {
  await ensurePlatformManagementSchema()
  const pool = getPgPool()
  const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(query.limit || '20'), 10) || 20))
  const offset = (page - 1) * limit
  const q = typeof query.q === 'string' ? query.q.trim() : ''
  const status = typeof query.status === 'string' ? query.status.trim() : ''
  const planId = typeof query.planId === 'string' ? query.planId.trim() : ''

  const params = []
  const where = []

  if (q) {
    params.push(`%${escapeLike(q)}%`)
    where.push(`(b.name ILIKE $${params.length} ESCAPE '\\' OR b.email ILIKE $${params.length} ESCAPE '\\' OR u.name ILIKE $${params.length} ESCAPE '\\' OR u.email ILIKE $${params.length} ESCAPE '\\')`)
  }
  if (status) {
    if (status === 'unassigned') {
      where.push('bs.id IS NULL')
    } else if (SUBSCRIPTION_STATUSES.has(status)) {
      params.push(status)
      where.push(`bs.status = $${params.length}`)
    }
  }
  if (planId) {
    params.push(planId)
    where.push(`bs.plan_id = $${params.length}`)
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const baseFrom = `
    FROM businesses b
    LEFT JOIN users u ON u.id = b.owner_id
    LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
    LEFT JOIN subscription_plans p ON p.id = bs.plan_id
    ${whereSql}
  `

  const { rows: countRows } = await pool.query(`SELECT COUNT(*)::int AS total ${baseFrom}`, params)
  const total = countRows[0].total

  const listParams = [...params, limit, offset]
  const { rows } = await pool.query(
    `SELECT
       b.id AS business_id,
       b.name AS business_name,
       b.industry AS business_industry,
       b.status AS business_status,
       b.email AS business_email,
       u.id AS owner_id,
       u.name AS owner_name,
       u.email AS owner_email,
       bs.id AS subscription_id,
       bs.status AS subscription_status,
       bs.billing_cycle,
       bs.starts_at,
       bs.ends_at,
       bs.notes,
       bs.updated_at AS subscription_updated_at,
       p.id AS plan_id,
       p.name AS plan_name,
       p.slug AS plan_slug,
       p.monthly_price,
       p.yearly_price,
       p.currency AS plan_currency
     ${baseFrom}
     ORDER BY bs.updated_at DESC NULLS LAST, b.created_at DESC
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams,
  )

  return {
    items: rows.map((row) => ({
      businessId: row.business_id,
      businessName: row.business_name,
      industry: row.business_industry,
      businessStatus: row.business_status,
      businessEmail: row.business_email || null,
      owner: row.owner_id ? { id: row.owner_id, name: row.owner_name, email: row.owner_email } : null,
      subscription: row.subscription_id
        ? {
            id: row.subscription_id,
            status: row.subscription_status,
            billingCycle: row.billing_cycle,
            startsAt: row.starts_at,
            endsAt: row.ends_at,
            notes: row.notes || '',
            updatedAt: row.subscription_updated_at,
            plan: {
              id: row.plan_id,
              name: row.plan_name,
              slug: row.plan_slug,
              monthlyPrice: Number(row.monthly_price ?? 0),
              yearlyPrice: Number(row.yearly_price ?? 0),
              currency: row.plan_currency || 'INR',
            },
          }
        : null,
    })),
    meta: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function assignBusinessSubscription(actor, businessId, body, req) {
  await ensurePlatformManagementSchema()
  const pool = getPgPool()
  const planId = typeof body?.planId === 'string' ? body.planId.trim() : ''
  const status = typeof body?.status === 'string' ? body.status.trim() : 'active'
  const billingCycle = typeof body?.billingCycle === 'string' ? body.billingCycle.trim() : 'monthly'
  const endsAt = body?.endsAt ? new Date(body.endsAt) : null
  const notes = typeof body?.notes === 'string' ? body.notes.trim().slice(0, 500) : ''

  assert(planId.length > 0, 'A subscription plan is required.')
  assert(SUBSCRIPTION_STATUSES.has(status), 'Invalid subscription status.')
  assert(BILLING_CYCLES.has(billingCycle), 'Invalid billing cycle.')
  if (endsAt !== null && Number.isNaN(endsAt.getTime())) {
    throw ApiError.badRequest('Invalid end date.')
  }

  const { rows: biz } = await pool.query('SELECT id, name FROM businesses WHERE id = $1', [businessId])
  if (biz.length === 0) throw ApiError.notFound('Business not found.')

  const { rows: plan } = await pool.query('SELECT id, name FROM subscription_plans WHERE id = $1', [planId])
  if (plan.length === 0) throw ApiError.notFound('Subscription plan not found.')

  const { rows } = await pool.query(
    `INSERT INTO business_subscriptions (business_id, plan_id, status, billing_cycle, starts_at, ends_at, notes)
     VALUES ($1, $2, $3, $4, NOW(), $5, $6)
     ON CONFLICT (business_id) DO UPDATE
     SET plan_id = EXCLUDED.plan_id,
         status = EXCLUDED.status,
         billing_cycle = EXCLUDED.billing_cycle,
         ends_at = EXCLUDED.ends_at,
         notes = EXCLUDED.notes,
         updated_at = NOW()
     RETURNING *`,
    [businessId, planId, status, billingCycle, endsAt ? endsAt.toISOString() : null, notes],
  )

  await insertPlatformAuditEvent(pool, {
    actorUserId: actor.id,
    action: 'business.subscription_updated',
    targetType: 'business',
    targetId: businessId,
    metadata: { planId, planName: plan[0].name, status, billingCycle },
    req,
  })

  return {
    id: rows[0].id,
    businessId,
    planId,
    status: rows[0].status,
    billingCycle: rows[0].billing_cycle,
    endsAt: rows[0].ends_at,
    notes: rows[0].notes,
  }
}

export async function getPlatformSettings(actor) {
  await ensurePlatformManagementSchema()
  const pool = getPgPool()
  const [{ rows: settingsRows }, { rows: userRows }] = await Promise.all([
    pool.query(`SELECT * FROM platform_settings WHERE id = 'default'`),
    pool.query('SELECT id, name, email FROM users WHERE id = $1', [actor.id]),
  ])
  const s = settingsRows[0] || {}
  const u = userRows[0] || { id: actor.id, name: actor.name, email: actor.email }

  return {
    profile: {
      id: u.id,
      name: u.name,
      email: u.email,
    },
    settings: {
      platformName: s.platform_name || 'StockRoom',
      supportEmail: s.support_email || 'info@aflix.co.in',
      defaultCurrency: s.default_currency || 'INR',
      defaultTrialDays: Number(s.default_trial_days ?? 14),
      allowSelfSignup: Boolean(s.allow_self_signup),
      maintenanceMode: Boolean(s.maintenance_mode),
      updatedAt: s.updated_at || null,
    },
  }
}

export async function updatePlatformSettings(actor, body, req) {
  await ensurePlatformManagementSchema()
  const pool = getPgPool()

  if (body?.profile) {
    const nextName = typeof body.profile.name === 'string' ? body.profile.name.trim() : ''
    assert(nextName.length >= 2 && nextName.length <= 120, 'Name must be between 2 and 120 characters.')
    await pool.query('UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2', [nextName, actor.id])
  }

  if (body?.settings) {
    const s = body.settings
    const platformName = typeof s.platformName === 'string' ? s.platformName.trim() : 'StockRoom'
    const supportEmail = typeof s.supportEmail === 'string' ? s.supportEmail.trim().toLowerCase() : 'info@aflix.co.in'
    const defaultCurrency = typeof s.defaultCurrency === 'string' && /^[A-Za-z]{3}$/.test(s.defaultCurrency.trim())
      ? s.defaultCurrency.trim().toUpperCase()
      : 'INR'
    const defaultTrialDays = Number(s.defaultTrialDays ?? 14)

    assert(platformName.length >= 2 && platformName.length <= 80, 'Platform name must be 2–80 characters.')
    assert(isEmail(supportEmail), 'Support email must be a valid email address.')
    assert(Number.isInteger(defaultTrialDays) && defaultTrialDays >= 0 && defaultTrialDays <= 365, 'Default trial days must be between 0 and 365.')

    await pool.query(
      `UPDATE platform_settings
       SET platform_name = $1, support_email = $2, default_currency = $3,
           default_trial_days = $4, allow_self_signup = $5, maintenance_mode = $6,
           updated_at = NOW()
       WHERE id = 'default'`,
      [
        platformName,
        supportEmail,
        defaultCurrency,
        defaultTrialDays,
        Boolean(s.allowSelfSignup),
        Boolean(s.maintenanceMode),
      ],
    )
  }

  await insertPlatformAuditEvent(pool, {
    actorUserId: actor.id,
    action: 'platform.settings_updated',
    targetType: 'platform_settings',
    targetId: 'default',
    metadata: { updatedProfile: Boolean(body?.profile), updatedSettings: Boolean(body?.settings) },
    req,
  })

  return getPlatformSettings(actor)
}

const LEAD_STATUSES = new Set(['new', 'contacted', 'qualified', 'converted', 'archived'])

async function ensureDemoLeadsTable(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS demo_leads (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'cta_banner',
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'converted', 'archived')),
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
}

function mapLeadRow(row) {
  return {
    id: row.id,
    email: row.email,
    source: row.source || 'cta_banner',
    status: row.status || 'new',
    notes: row.notes || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function createPublicDemoLead(body) {
  const pool = getPgPool()
  await ensureDemoLeadsTable(pool)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const source = typeof body?.source === 'string' && body.source.trim()
    ? body.source.trim().slice(0, 80)
    : 'cta_banner'
  assert(isEmail(email), 'Please enter a valid email address.')

  const { rows } = await pool.query(
    `INSERT INTO demo_leads (email, source, status)
     VALUES ($1, $2, 'new')
     RETURNING id, email, source, status, notes, created_at, updated_at`,
    [email, source],
  )
  return { lead: mapLeadRow(rows[0]) }
}

export async function listDemoLeads(query = {}) {
  const pool = getPgPool()
  await ensureDemoLeadsTable(pool)
  const page = Math.max(1, Number(query.page || 1) || 1)
  const limit = Math.min(100, Math.max(1, Number(query.limit || 20) || 20))
  const q = typeof query.q === 'string' ? query.q.trim() : ''
  const status = typeof query.status === 'string' ? query.status.trim() : ''

  const conditions = []
  const values = []

  if (status) {
    assert(LEAD_STATUSES.has(status), 'Invalid lead status filter.')
    values.push(status)
    conditions.push(`status = $${values.length}`)
  }
  if (q) {
    values.push(`%${escapeLike(q)}%`)
    const idx = values.length
    conditions.push(`(email ILIKE $${idx} ESCAPE '\\' OR source ILIKE $${idx} ESCAPE '\\' OR COALESCE(notes, '') ILIKE $${idx} ESCAPE '\\')`)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  const offset = (page - 1) * limit

  const [countRes, rowsRes] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS total FROM demo_leads ${whereClause}`, values),
    pool.query(
      `SELECT id, email, source, status, notes, created_at, updated_at
       FROM demo_leads
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset],
    ),
  ])

  const total = countRes.rows[0]?.total ?? 0
  return {
    items: rowsRes.rows.map(mapLeadRow),
    meta: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function updateDemoLead(leadId, body) {
  const pool = getPgPool()
  await ensureDemoLeadsTable(pool)
  const sets = ['updated_at = NOW()']
  const values = []

  if (body?.status !== undefined) {
    const nextStatus = String(body.status)
    assert(LEAD_STATUSES.has(nextStatus), 'Invalid lead status.')
    values.push(nextStatus)
    sets.push(`status = $${values.length}`)
  }
  if (body?.notes !== undefined) {
    values.push(body.notes ? String(body.notes).slice(0, 2000) : null)
    sets.push(`notes = $${values.length}`)
  }

  values.push(leadId)
  const { rows } = await pool.query(
    `UPDATE demo_leads
     SET ${sets.join(', ')}
     WHERE id = $${values.length}
     RETURNING id, email, source, status, notes, created_at, updated_at`,
    values,
  )
  if (!rows[0]) throw new ApiError(404, 'Lead not found.')
  return { lead: mapLeadRow(rows[0]) }
}

export async function deleteDemoLead(leadId) {
  const pool = getPgPool()
  await ensureDemoLeadsTable(pool)
  const { rowCount } = await pool.query('DELETE FROM demo_leads WHERE id = $1', [leadId])
  if (!rowCount) throw new ApiError(404, 'Lead not found.')
  return { id: leadId, deleted: true }
}
