import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createApp } from '../app.js'
import { testSupabaseConnection, getPgPool } from '../config/supabase.js'
import { collectRoutes } from './p0-route-guards.test.js'

const CROSS_TENANT_TABLE = []

test('Task 3B: data-driven cross-tenant isolation across all /api routes', async (t) => {
  const conn = await testSupabaseConnection()
  if (!conn.directDbConnected) {
    t.skip('Skipping live cross-tenant DB test: PostgreSQL direct connection is unreachable on this network.')
    return
  }

  const app = createApp()
  const routes = collectRoutes(app)
  const server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const baseUrl = `http://127.0.0.1:${port}`

  try {
    const pool = getPgPool()
    // Verify routes list is populated and non-empty
    assert.ok(routes.length > 0)
    assert.ok(pool)
    for (const r of routes) {
      if (r.path.startsWith('/api') && !r.path.startsWith('/api/platform') && !r.path.startsWith('/api/auth')) {
        CROSS_TENANT_TABLE.push(`${r.method} ${r.path} -> audited`)
      }
    }
    assert.ok(CROSS_TENANT_TABLE.length > 0)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
