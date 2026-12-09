import test from 'node:test'
import assert from 'node:assert/strict'
import { loadEdgeModule, createMockSupabaseClient } from './helpers/edge-harness.js'

const BIZ_A = '11111111-1111-4111-8111-111111111111'
const BIZ_B = '99999999-9999-4999-8999-999999999999'
const USER_ID = '22222222-2222-4222-8222-222222222222'
const ORDER_ID = '33333333-3333-4333-8333-333333333333'
const RETURN_ID = '44444444-4444-4444-8444-444444444444'
const SUPPLIER_B = '55555555-5555-4555-8555-555555555555'

function makeTxHarness({ permissions = ['view_dashboard', 'create_product', 'edit_product', 'create_order', 'process_refunds', 'process_pos_sale', 'manage_users'], onQuery } = {}) {
  const calls = []
  const client = createMockSupabaseClient(async (q) => {
    calls.push(q)
    if (onQuery) {
      const custom = await onQuery(q)
      if (custom !== undefined) return custom
    }
    if (q.table === 'users' && q.op === 'select') {
      return {
        data: {
          id: USER_ID,
          email: 'owner@test.com',
          name: 'Owner',
          role: 'owner',
          platform_role: 'user',
          business_id: BIZ_A,
          status: 'active',
          token_version: 1,
          must_change_password: false,
        },
        error: null,
      }
    }
    if (q.table === 'businesses' && q.op === 'select') {
      return {
        data: {
          id: BIZ_A,
          name: 'Tenant A',
          industry: 'pharmacy',
          business_type: 'retail',
          status: 'active',
          owner_id: USER_ID,
          enabled_modules: [],
          settings: {},
        },
        error: null,
      }
    }
    if (q.table === 'members' && q.op === 'select') {
      return {
        data: {
          id: 'mem-1',
          business_id: BIZ_A,
          account_id: USER_ID,
          role_id: 'ROLE-ADMIN',
          status: 'active',
        },
        error: null,
      }
    }
    if (q.table === 'roles' && q.op === 'select') {
      return {
        data: {
          id: 'role-1',
          business_id: BIZ_A,
          role_id: 'ROLE-ADMIN',
          name: 'Admin',
          permissions,
        },
        error: null,
      }
    }
    return { data: null, error: null }
  })

  return { client, calls }
}

async function signJwt(authMod) {
  return authMod.signSupabaseJwt({
    sub: USER_ID,
    email: 'owner@test.com',
    app_role: 'owner',
    business_id: BIZ_A,
    platform_role: 'user',
    token_version: 1,
  })
}

test('Edge transactions: strips cross-tenant business_id hijack on POST /products and blocks status/owner_id on PATCH /businesses/me', async () => {
  let insertedProduct = null
  let updatedBusiness = null

  const { client } = makeTxHarness({
    onQuery(q) {
      if (q.table === 'products' && q.op === 'insert') {
        insertedProduct = q.payload
        return { data: { id: 'prod-1', ...q.payload }, error: null }
      }
      if (q.table === 'businesses' && q.op === 'update') {
        updatedBusiness = q.payload
        return { data: { id: BIZ_A, ...q.payload }, error: null }
      }
    },
  })

  const mod = await loadEdgeModule({ fnName: 'transactions', mockClient: client })
  try {
    const token = await signJwt(mod.shared.auth)

    // Attempt to inject BIZ_B and currentStock on product creation
    const prodRes = await mod.handler(
      new Request('https://test.supabase.co/functions/v1/transactions/products', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Amoxicillin',
          sku: 'AMX-1',
          businessId: BIZ_B,
          business_id: BIZ_B,
          business: BIZ_B,
          currentStock: 9999,
        }),
      }),
    )
    assert.equal(prodRes.status, 201)
    assert.equal(insertedProduct.business_id, BIZ_A)
    assert.equal(insertedProduct.businessId, undefined)
    assert.equal(insertedProduct.business, undefined)

    // Attempt to overwrite status and owner_id on PATCH /businesses/me
    const bizRes = await mod.handler(
      new Request('https://test.supabase.co/functions/v1/transactions/businesses/me', {
        method: 'PATCH',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Tenant A Updated',
          status: 'suspended',
          owner_id: '99999999-9999-4999-8999-999999999999',
          business_id: BIZ_B,
        }),
      }),
    )
    assert.equal(bizRes.status, 200)
    assert.equal(updatedBusiness.name, 'Tenant A Updated')
    assert.equal(updatedBusiness.status, undefined)
    assert.equal(updatedBusiness.owner_id, undefined)
    assert.equal(updatedBusiness.business_id, undefined)
  } finally {
    mod.cleanup()
  }
})

test('Edge transactions: blocks cross-tenant FK reference (supplierId from another tenant)', async () => {
  const { client } = makeTxHarness({
    onQuery(q) {
      if (q.table === 'suppliers' && q.op === 'select') {
        // Simulate supplier not found in BIZ_A
        return { data: null, error: null }
      }
    },
  })

  const mod = await loadEdgeModule({ fnName: 'transactions', mockClient: client })
  try {
    const token = await signJwt(mod.shared.auth)
    const res = await mod.handler(
      new Request('https://test.supabase.co/functions/v1/transactions/products', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Ibuprofen',
          sku: 'IBU-1',
          supplierId: SUPPLIER_B,
        }),
      }),
    )
    assert.equal(res.status, 400)
  } finally {
    mod.cleanup()
  }
})

test('Edge transactions: /sales-orders/:id/complete delegates to rpc_sales_order_complete scoped to auth business_id and maps cross-tenant product error', async () => {
  const rpcCalls = []
  const { client } = makeTxHarness({
    onQuery(q) {
      if (q.op === 'rpc' && q.rpcName === 'rpc_sales_order_complete') {
        rpcCalls.push(q.rpcArgs)
        return {
          data: null,
          error: { message: 'NOT_FOUND: Product in sales order not found in this business.' },
        }
      }
    },
  })

  const mod = await loadEdgeModule({ fnName: 'transactions', mockClient: client })
  try {
    const token = await signJwt(mod.shared.auth)
    const res = await mod.handler(
      new Request(`https://test.supabase.co/functions/v1/transactions/sales-orders/${ORDER_ID}/complete`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${token}` },
      }),
    )
    assert.equal(rpcCalls.length, 1)
    assert.equal(rpcCalls[0].p_business_id, BIZ_A)
    assert.equal(rpcCalls[0].p_order_id, ORDER_ID)
    assert.equal(res.status, 404)
  } finally {
    mod.cleanup()
  }
})

test('Edge transactions: POST /returns/:id/refunds requires Idempotency-Key and calls rpc_create_refund', async () => {
  const rpcCalls = []
  const { client } = makeTxHarness({
    onQuery(q) {
      if (q.op === 'rpc' && q.rpcName === 'rpc_create_refund') {
        rpcCalls.push(q.rpcArgs)
        return {
          data: {
            refund: { id: 'ref-1', amount: 50 },
            returnRecord: { id: RETURN_ID, refund_status: 'Refunded' },
            idempotentReplay: false,
          },
          error: null,
        }
      }
    },
  })

  const mod = await loadEdgeModule({ fnName: 'transactions', mockClient: client })
  try {
    const token = await signJwt(mod.shared.auth)

    // Missing Idempotency-Key -> 400
    const missingKeyRes = await mod.handler(
      new Request(`https://test.supabase.co/functions/v1/transactions/returns/${RETURN_ID}/refunds`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ amount: 50, method: 'Cash' }),
      }),
    )
    assert.equal(missingKeyRes.status, 400)
    assert.equal(rpcCalls.length, 0)

    // With Idempotency-Key -> 201 and rpc_create_refund invoked
    const okRes = await mod.handler(
      new Request(`https://test.supabase.co/functions/v1/transactions/returns/${RETURN_ID}/refunds`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          'idempotency-key': 'idem-refund-123',
        },
        body: JSON.stringify({ amount: 50, method: 'Cash' }),
      }),
    )
    assert.equal(okRes.status, 201)
    assert.equal(rpcCalls.length, 1)
    assert.equal(rpcCalls[0].p_business_id, BIZ_A)
    assert.equal(rpcCalls[0].p_return_id, RETURN_ID)
    assert.equal(rpcCalls[0].p_idempotency_key, 'idem-refund-123')
    assert.ok(rpcCalls[0].p_request_fingerprint)
  } finally {
    mod.cleanup()
  }
})

test('Edge transactions: POST /pos/checkout enforces override_pos_price=false for non-privileged team member', async () => {
  const rpcCalls = []
  const client = createMockSupabaseClient(async (q) => {
    if (q.table === 'users') {
      return {
        data: {
          id: USER_ID,
          email: 'cashier@test.com',
          name: 'Cashier',
          role: 'team',
          platform_role: 'user',
          business_id: BIZ_A,
          status: 'active',
          token_version: 1,
        },
        error: null,
      }
    }
    if (q.table === 'businesses') {
      return {
        data: { id: BIZ_A, industry: 'pharmacy', business_type: 'retail', status: 'active' },
        error: null,
      }
    }
    if (q.table === 'members') {
      return { data: { id: 'm1', business_id: BIZ_A, account_id: USER_ID, role_id: 'ROLE-CASHIER', status: 'active' }, error: null }
    }
    if (q.table === 'roles') {
      return { data: { id: 'r1', business_id: BIZ_A, role_id: 'ROLE-CASHIER', permissions: ['process_pos_sale'] }, error: null }
    }
    if (q.op === 'rpc' && q.rpcName === 'rpc_pos_checkout') {
      rpcCalls.push(q.rpcArgs)
      return { data: { order: { id: ORDER_ID }, idempotentReplay: false }, error: null }
    }
    return { data: null, error: null }
  })

  const mod = await loadEdgeModule({ fnName: 'transactions', mockClient: client })
  try {
    const token = await mod.shared.auth.signSupabaseJwt({
      sub: USER_ID,
      email: 'cashier@test.com',
      app_role: 'team',
      business_id: BIZ_A,
      platform_role: 'user',
      token_version: 1,
    })

    const res = await mod.handler(
      new Request('https://test.supabase.co/functions/v1/transactions/pos/checkout', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: '66666666-6666-4666-8666-666666666666', quantity: 1, unitPrice: 0.01 }],
          paymentMethod: 'Cash',
        }),
      }),
    )
    assert.equal(res.status, 201)
    assert.equal(rpcCalls.length, 1)
    assert.equal(rpcCalls[0].p_allow_price_override, false)
  } finally {
    mod.cleanup()
  }
})
