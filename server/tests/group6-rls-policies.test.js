import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations')

/**
 * Replays RLS DDL statements (ENABLE ROW LEVEL SECURITY, DROP POLICY, CREATE POLICY)
 * across all migrations in chronological filename order, including dynamic DO $$ ... $$ loops
 * used in 20261208000000_supabase_jwt_rls.sql.
 */
function replayRlsMigrations() {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  const rlsEnabled = new Set()
  // Map<tableName, Map<policyName, { table, name, command, role, raw }>>
  const activePolicies = new Map()

  const ensureTable = (tbl) => {
    const key = tbl.toLowerCase().replace(/^public\./, '').replace(/"/g, '')
    if (!activePolicies.has(key)) activePolicies.set(key, new Map())
    return key
  }

  const applyDrop = (tbl, policyName) => {
    const t = ensureTable(tbl)
    activePolicies.get(t).delete(policyName)
  }

  const applyCreate = (tbl, policyName, command, role, raw) => {
    const t = ensureTable(tbl)
    activePolicies.get(t).set(policyName, {
      table: t,
      name: policyName,
      command: command.toUpperCase(),
      role: role.toLowerCase(),
      raw,
    })
  }

  for (const file of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')

    // 1. Expand known FOREACH ... IN ARRAY ARRAY[...] DO $$ loops
    const doLoopRegex = /FOREACH\s+(\w+)\s+IN\s+ARRAY\s+ARRAY\s*\[([\s\S]*?)\]\s*LOOP([\s\S]*?)END\s+LOOP\s*;/gi
    let loopMatch
    while ((loopMatch = doLoopRegex.exec(sql)) !== null) {
      const [, , arrayBody, loopBody] = loopMatch
      const items = [...arrayBody.matchAll(/'([^']+)'/g)].map((m) => m[1])
      for (const item of items) {
        if (/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(loopBody)) {
          rlsEnabled.add(item.toLowerCase())
        }
        // Match EXECUTE format('DROP POLICY IF EXISTS "name_%s" ON public.%I;', ...)
        for (const dropM of loopBody.matchAll(/DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?"([^"]+)"\s+ON\s+(?:public\.)?%I/gi)) {
          const pName = dropM[1].replace(/%s/g, item)
          applyDrop(item, pName)
        }
        // Match EXECUTE format('CREATE POLICY "name_%s" ON public.%I FOR <CMD> TO <ROLE> ...', ...)
        for (const createM of loopBody.matchAll(
          /CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+(?:public\.)?%I\s+FOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\s+TO\s+([a-z_]+)/gi,
        )) {
          const pName = createM[1].replace(/%s/g, item)
          applyCreate(item, pName, createM[2], createM[3], createM[0])
        }
      }
    }

    // 2. Strip DO $$ ... $$ blocks so static regexes don't double-parse template strings inside DO blocks
    const staticSql = sql.replace(/DO\s+\$\$[\s\S]*?\$\$\s*;/gi, '')

    for (const rlsM of staticSql.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:public\.)?([a-z_"]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi)) {
      rlsEnabled.add(rlsM[1].toLowerCase().replace(/"/g, ''))
    }

    for (const dropM of staticSql.matchAll(
      /DROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?"([^"]+)"\s+ON\s+(?:public\.)?([a-z_"]+)/gi,
    )) {
      applyDrop(dropM[2], dropM[1])
    }

    for (const createM of staticSql.matchAll(
      /CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+(?:public\.)?([a-z_"]+)\s+FOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\s+TO\s+([a-z_,\s]+?)(?:\s+USING|\s+WITH\s+CHECK|\s*;)/gi,
    )) {
      const roles = createM[4].split(',').map((r) => r.trim().toLowerCase()).filter(Boolean)
      for (const role of roles) {
        applyCreate(createM[2], createM[1], createM[3], role, createM[0])
      }
    }
  }

  return { rlsEnabled, activePolicies, migrationCount: files.length }
}

const RESTRICTED_TABLES = ['roles', 'members', 'audit_logs', 'payments', 'refunds', 'sales_orders']

test('RLS static audit: sensitive tables have RLS enabled and NO FOR ALL TO authenticated policy', () => {
  const { rlsEnabled, activePolicies, migrationCount } = replayRlsMigrations()
  assert.ok(migrationCount >= 10, `Expected >=10 migrations, found ${migrationCount}`)

  for (const table of RESTRICTED_TABLES) {
    assert.ok(rlsEnabled.has(table), `Table ${table} must have ROW LEVEL SECURITY enabled`)
    const policies = activePolicies.get(table) || new Map()
    const broadAuthPolicies = [...policies.values()].filter(
      (p) => p.command === 'ALL' && p.role === 'authenticated',
    )
    assert.deepEqual(
      broadAuthPolicies,
      [],
      `Table ${table} must NOT have FOR ALL TO authenticated policy in final migration state, found: ${JSON.stringify(broadAuthPolicies)}`,
    )
  }
})

test('RLS static audit: system tables remain restricted to service_role (no authenticated policies)', () => {
  const { rlsEnabled, activePolicies } = replayRlsMigrations()
  const systemTables = ['users', 'platform_audit_events', 'idempotency_keys', 'invoice_sequences']

  for (const table of systemTables) {
    assert.ok(rlsEnabled.has(table), `System table ${table} must have RLS enabled`)
    const policies = activePolicies.get(table) || new Map()
    const authPolicies = [...policies.values()].filter((p) => p.role === 'authenticated' || p.role === 'anon' || p.role === 'public')
    assert.deepEqual(
      authPolicies,
      [],
      `System table ${table} must not grant policies to authenticated/anon/public: ${JSON.stringify(authPolicies)}`,
    )
  }
})
