import test from 'node:test'
import assert from 'node:assert/strict'
import { loadEdgeModule, createMockSupabaseClient } from './helpers/edge-harness.js'

const BIZ_ID = '11111111-1111-4111-8111-111111111111'
const USER_ID = '22222222-2222-4222-8222-222222222222'

function makeMockDb(overrides = {}) {
  const state = {
    user: {
      id: USER_ID,
      email: 'owner@test.com',
      name: 'Owner',
      role: 'owner',
      platform_role: 'user',
      business_id: BIZ_ID,
      status: 'active',
      token_version: 1,
      must_change_password: false,
      ...overrides.user,
    },
    business: {
      id: BIZ_ID,
      name: 'Test Pharmacy',
      industry: 'pharmacy',
      business_type: 'retail',
      status: 'active',
      owner_id: USER_ID,
      enabled_modules: [],
      settings: {},
      ...overrides.business,
    },
    member: {
      id: 'mem-1',
      business_id: BIZ_ID,
      account_id: USER_ID,
      role_id: 'ROLE-ADMIN',
      status: 'active',
      ...overrides.member,
    },
    role: {
      id: 'role-row-1',
      business_id: BIZ_ID,
      role_id: 'ROLE-ADMIN',
      name: 'Admin',
      permissions: ['view_dashboard', 'manage_users'],
      ...overrides.role,
    },
  }

  const client = createMockSupabaseClient(async (q) => {
    if (overrides.onQuery) {
      const custom = await overrides.onQuery(q, state)
      if (custom !== undefined) return custom
    }
    if (q.table === 'users' && q.op === 'select') {
      return { data: state.user, error: null }
    }
    if (q.table === 'businesses' && q.op === 'select') {
      return { data: state.business, error: null }
    }
    if (q.table === 'members' && q.op === 'select') {
      return { data: state.member, error: null }
    }
    if (q.table === 'roles' && q.op === 'select') {
      return { data: state.role, error: null }
    }
    return { data: null, error: null }
  })

  return { client, state }
}

async function signTestJwt(authMod, claimsOverrides = {}, ttlSeconds = 3600) {
  return authMod.signSupabaseJwt(
    {
      sub: USER_ID,
      email: 'owner@test.com',
      app_role: 'owner',
      business_id: BIZ_ID,
      platform_role: 'user',
      token_version: 1,
      ...claimsOverrides,
    },
    ttlSeconds,
  )
}

test('Edge _shared/auth: verifySupabaseJwt rejects expired, tampered, non-HS256, and malformed tokens', async () => {
  const { client } = makeMockDb()
  const mod = await loadEdgeModule({ mockClient: client })
  try {
    const { verifySupabaseJwt } = mod.shared.auth

    const validToken = await signTestJwt(mod.shared.auth)
    const verified = await verifySupabaseJwt(validToken)
    assert.equal(verified?.sub, USER_ID)

    // Expired JWT
    const expiredToken = await signTestJwt(mod.shared.auth, {}, -10)
    assert.equal(await verifySupabaseJwt(expiredToken), null)

    // Tampered signature
    const parts = validToken.split('.')
    const tampered = `${parts[0]}.${parts[1]}.tamperedSig`
    assert.equal(await verifySupabaseJwt(tampered), null)

    // alg !== HS256 (e.g. alg: none)
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
    assert.equal(await verifySupabaseJwt(`${noneHeader}.${parts[1]}.${parts[2]}`), null)

    // Malformed
    assert.equal(await verifySupabaseJwt('not-a-jwt'), null)
    assert.equal(await verifySupabaseJwt(''), null)
  } finally {
    mod.cleanup()
  }
})

test('Edge _shared/auth: authenticateRequest blocks inactive user, business, member, token_version mismatch, and role mismatch', async () => {
  const scenarios = [
    { name: 'inactive user', overrides: { user: { status: 'inactive' } } },
    { name: 'token_version mismatch', overrides: { user: { token_version: 2 } } },
    { name: 'inactive business', overrides: { business: { status: 'suspended' } } },
    { name: 'inactive member', overrides: { member: { status: 'inactive' } } },
    { name: 'owner without ROLE-ADMIN', overrides: { user: { role: 'owner' }, member: { role_id: 'ROLE-MANAGER' } } },
    { name: 'team member with ROLE-ADMIN', overrides: { user: { role: 'team' }, member: { role_id: 'ROLE-ADMIN' } } },
  ]

  for (const sc of scenarios) {
    const { client } = makeMockDb(sc.overrides)
    const mod = await loadEdgeModule({ mockClient: client })
    try {
      const token = await signTestJwt(mod.shared.auth)
      const req = new Request('https://test.supabase.co/functions/v1/transactions/products', {
        headers: { authorization: `Bearer ${token}` },
      })
      const ctx = await mod.shared.auth.authenticateRequest(req)
      assert.equal(ctx, null, `Expected authenticateRequest to return null for: ${sc.name}`)
    } finally {
      mod.cleanup()
    }
  }
})

test('Edge _shared/auth: must_change_password blocks non-auth endpoints and allows /auth/password', async () => {
  const { client } = makeMockDb({ user: { must_change_password: true } })
  const mod = await loadEdgeModule({ mockClient: client })
  try {
    const token = await signTestJwt(mod.shared.auth)

    const blockedReq = new Request('https://test.supabase.co/functions/v1/transactions/products', {
      headers: { authorization: `Bearer ${token}` },
    })
    assert.equal(await mod.shared.auth.authenticateRequest(blockedReq), null)

    const allowedReq = new Request('https://test.supabase.co/functions/v1/auth/password', {
      headers: { authorization: `Bearer ${token}` },
    })
    const ctx = await mod.shared.auth.authenticateRequest(allowedReq)
    assert.ok(ctx, 'Expected /auth/password to be allowed when must_change_password is true')
    assert.equal(ctx.mustChangePassword, true)
  } finally {
    mod.cleanup()
  }
})

test('Edge _shared/auth: RBAC helpers enforce permissions, modules, and DB-backed platform_role', async () => {
  const { client } = makeMockDb({
    user: { role: 'team', platform_role: 'user' },
    member: { role_id: 'ROLE-CASHIER' },
    role: { role_id: 'ROLE-CASHIER', permissions: ['process_pos_sale', 'view_dashboard'] },
  })
  const mod = await loadEdgeModule({ mockClient: client })
  try {
    // Even if JWT claims platform_role: 'super_admin', DB user.platform_role is 'user'
    const token = await signTestJwt(mod.shared.auth, { platform_role: 'super_admin' })
    const req = new Request('https://test.supabase.co/functions/v1/transactions/pos/checkout', {
      headers: { authorization: `Bearer ${token}` },
    })
    const ctx = await mod.shared.auth.authenticateRequest(req)
    assert.ok(ctx)

    const { requirePermission, requireAnyPermission, requireModule, requirePlatformRole } = mod.shared.auth
    assert.equal(requirePermission(ctx, 'process_pos_sale', req), null)
    assert.equal(requirePermission(ctx, 'manage_users', req)?.status, 403)
    assert.equal(requireAnyPermission(ctx, ['manage_users', 'process_pos_sale'], req), null)
    assert.equal(requireAnyPermission(ctx, ['manage_users', 'delete_product'], req)?.status, 403)
    assert.equal(requireModule(ctx, 'batches', req), null) // pharmacy enables batches
    assert.equal(requireModule(ctx, 'variants', req)?.status, 403) // pharmacy does not enable variants
    assert.equal(requirePlatformRole(ctx, 'super_admin', req)?.status, 403)
  } finally {
    mod.cleanup()
  }
})

test('Edge admin/index: blocks ROLE-ADMIN modification, manage_users escalation, and non-super_admin /platform access', async () => {
  const { client } = makeMockDb({
    user: { role: 'team', platform_role: 'user' },
    member: { role_id: 'ROLE-MANAGER' },
    role: { role_id: 'ROLE-MANAGER', permissions: ['manage_users', 'view_dashboard'] },
  })
  const mod = await loadEdgeModule({ fnName: 'admin', mockClient: client })
  try {
    const token = await signTestJwt(mod.shared.auth, { app_role: 'team' })

    // 1. Non-super_admin calling /admin/platform/businesses -> 403
    const platRes = await mod.handler(
      new Request('https://test.supabase.co/functions/v1/admin/platform/businesses', {
        method: 'GET',
        headers: { authorization: `Bearer ${token}` },
      }),
    )
    assert.equal(platRes.status, 403)

    // 2. Non-owner with manage_users trying to modify ROLE-ADMIN -> 403
    const roleAdminRes = await mod.handler(
      new Request('https://test.supabase.co/functions/v1/admin/users/roles/ROLE-ADMIN/permissions', {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ permissions: ['view_dashboard'] }),
      }),
    )
    assert.equal(roleAdminRes.status, 403)

    // 3. Non-owner trying to grant manage_users on another role -> 400
    const escalateRes = await mod.handler(
      new Request('https://test.supabase.co/functions/v1/admin/users/roles/ROLE-CASHIER/permissions', {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ permissions: ['view_dashboard', 'manage_users'] }),
      }),
    )
    assert.equal(escalateRes.status, 400)
    const escalateBody = await escalateRes.json()
    assert.match(escalateBody.message, /manage_users/i)
  } finally {
    mod.cleanup()
  }
})
