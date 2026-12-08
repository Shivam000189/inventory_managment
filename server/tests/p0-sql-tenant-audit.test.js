import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const SCHEMA_PATH = path.join(ROOT, 'supabase', 'schema.sql')
const SERVICES_DIR = path.join(ROOT, 'server', 'services')
const REPOS_DIR = path.join(ROOT, 'server', 'repositories')

function getTenantTables() {
  const sql = fs.readFileSync(SCHEMA_PATH, 'utf8')
  const tables = []
  const tableRegex = /CREATE TABLE IF NOT EXISTS\s+([a-z_]+)\s*\(([\s\S]*?)\);/gi
  let match
  while ((match = tableRegex.exec(sql)) !== null) {
    const [, name, body] = match
    if (/\bbusiness_id\b/i.test(body)) {
      tables.push(name)
    }
  }
  return tables
}

// Explicit allowlist for true cross-tenant or system-level SQL statements
const ALLOWLIST = [
  { file: 'platformRepository.js', reason: 'Super-admin cross-tenant platform queries' },
  { file: 'platformManagementService.js', reason: 'Super-admin cross-tenant platform management' },
  { file: 'platformService.js', reason: 'Super-admin cross-tenant platform queries' },
  { file: 'userService.js', reason: 'Super-admin or account-id-scoped update after business join check' },
  { file: 'customerService.js', reason: 'Scheduled 2-week customer purge supports optional businessId' },
]

test('Task 3C: SQL statements on tenant tables include business_id scoping', () => {
  const tenantTables = getTenantTables()
  assert.ok(tenantTables.length >= 20, `Expected >=20 tenant tables, got ${tenantTables.length}`)

  const dirs = [SERVICES_DIR, REPOS_DIR].filter((d) => fs.existsSync(d))
  const suspects = []

  for (const dir of dirs) {
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.js')) continue
      if (ALLOWLIST.some((a) => a.file === entry)) continue

      const content = fs.readFileSync(path.join(dir, entry), 'utf8')
      const templateRegex = /`([\s\S]*?)`/g
      let tMatch
      while ((tMatch = templateRegex.exec(content)) !== null) {
        const stmt = tMatch[1]
        if (!/\b(SELECT|UPDATE|DELETE)\b/i.test(stmt)) continue
        for (const tbl of tenantTables) {
          const hit = new RegExp(`\\b(?:FROM|UPDATE|DELETE\\s+FROM)\\s+${tbl}\\b`, 'i').test(stmt)
          if (hit && !/\bbusiness_id\b/i.test(stmt)) {
            suspects.push({ file: entry, table: tbl, snippet: stmt.replace(/\s+/g, ' ').slice(0, 100) })
          }
        }
      }
    }
  }

  assert.deepEqual(
    suspects,
    [],
    `Found SQL queries on tenant tables missing business_id:\n${JSON.stringify(suspects, null, 2)}`,
  )
})
