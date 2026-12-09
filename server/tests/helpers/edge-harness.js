import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { pathToFileURL } from 'node:url'

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..')
const FUNCTIONS_DIR = path.join(ROOT, 'supabase', 'functions')

/**
 * Creates a chainable mock Supabase client that records/serves queries from
 * an in-memory handler callback `onQuery({ table, op, filters, payload, singleMode, rpcName, rpcArgs })`.
 */
export function createMockSupabaseClient(onQuery) {
  function makeBuilder(table) {
    const state = {
      table,
      op: 'select',
      columns: '*',
      filters: [],
      payload: null,
      orderBy: null,
      limitCount: null,
      singleMode: null,
    }
    const builder = {
      select(cols = '*') {
        if (state.op === 'select') state.columns = cols
        return builder
      },
      insert(payload) {
        state.op = 'insert'
        state.payload = payload
        return builder
      },
      update(payload) {
        state.op = 'update'
        state.payload = payload
        return builder
      },
      upsert(payload, opts) {
        state.op = 'upsert'
        state.payload = payload
        state.upsertOpts = opts
        return builder
      },
      delete() {
        state.op = 'delete'
        return builder
      },
      eq(col, val) {
        state.filters.push({ type: 'eq', col, val })
        return builder
      },
      neq(col, val) {
        state.filters.push({ type: 'neq', col, val })
        return builder
      },
      in(col, vals) {
        state.filters.push({ type: 'in', col, val: vals })
        return builder
      },
      is(col, val) {
        state.filters.push({ type: 'is', col, val })
        return builder
      },
      ilike(col, val) {
        state.filters.push({ type: 'ilike', col, val })
        return builder
      },
      or(expr) {
        state.filters.push({ type: 'or', val: expr })
        return builder
      },
      order(col, opts) {
        state.orderBy = { col, opts }
        return builder
      },
      limit(n) {
        state.limitCount = n
        return builder
      },
      single() {
        state.singleMode = 'single'
        return builder
      },
      maybeSingle() {
        state.singleMode = 'maybeSingle'
        return builder
      },
      then(resolve, reject) {
        Promise.resolve(onQuery(state)).then(resolve, reject)
      },
    }
    return builder
  }

  return {
    from(table) {
      return makeBuilder(table)
    },
    async rpc(rpcName, rpcArgs) {
      return onQuery({ op: 'rpc', rpcName, rpcArgs })
    },
  }
}

/**
 * Transpiles `supabase/functions/_shared/*.ts` and optionally `supabase/functions/<fnName>/index.ts`
 * into an isolated temp directory using Node's built-in `stripTypeScriptTypes`, stubbing Deno & npm:@supabase/supabase-js.
 */
export async function loadEdgeModule({ fnName = null, env = {}, mockClient = null } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-test-'))
  const sharedOutDir = path.join(tmpDir, '_shared')
  fs.mkdirSync(sharedOutDir, { recursive: true })

  // Set up global Deno shim & mock supabase-js hook
  const defaultEnv = {
    SUPABASE_URL: 'https://test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    SUPABASE_JWT_SECRET: 'test-jwt-secret-must-be-at-least-32-chars!!',
    CLIENT_URL: 'http://localhost:5173',
    NODE_ENV: 'test',
    ...env,
  }

  let capturedServeHandler = null
  globalThis.Deno = {
    env: {
      get(key) {
        return Object.prototype.hasOwnProperty.call(defaultEnv, key) ? defaultEnv[key] : undefined
      },
    },
    serve(handler) {
      capturedServeHandler = handler
    },
  }
  globalThis.__EDGE_MOCK_CREATE_CLIENT__ = () => mockClient

  // Write a local shim for npm:@supabase/supabase-js@2
  const supaShimPath = path.join(tmpDir, 'supabase-shim.mjs')
  fs.writeFileSync(
    supaShimPath,
    `export function createClient() {
      if (globalThis.__EDGE_MOCK_CREATE_CLIENT__) return globalThis.__EDGE_MOCK_CREATE_CLIENT__();
      throw new Error('No mock Supabase client configured');
    }\n`,
  )
  const supaShimUrl = pathToFileURL(supaShimPath).href

  const bcryptUrl = import.meta.resolve('bcryptjs')
  const transformTs = (tsCode, relToRoot) => {
    let js = stripTypeScriptTypes(tsCode, { mode: 'strip' })
    // Rewrite npm:@supabase/supabase-js@2 or esm.sh supabase-js imports
    js = js.replace(/['"]npm:@supabase\/supabase-js[^'"]*['"]/g, JSON.stringify(supaShimUrl))
    js = js.replace(/['"]https:\/\/esm\.sh\/@supabase\/supabase-js[^'"]*['"]/g, JSON.stringify(supaShimUrl))
    // Rewrite npm:bcryptjs imports to local node_modules bcryptjs
    js = js.replace(/['"]npm:bcryptjs[^'"]*['"]/g, JSON.stringify(bcryptUrl))
    // Rewrite _shared/*.ts imports to .mjs
    js = js.replace(/(['"])(\.\.\/_shared\/[^'"]+)\.ts\1/g, '$1$2.mjs$1')
    js = js.replace(/(['"])(\.\/[^'"]+)\.ts\1/g, '$1$2.mjs$1')
    return js
  }

  // Transpile all files in _shared
  const sharedSrcDir = path.join(FUNCTIONS_DIR, '_shared')
  const sharedExports = {}
  for (const file of fs.readdirSync(sharedSrcDir)) {
    if (!file.endsWith('.ts')) continue
    const tsCode = fs.readFileSync(path.join(sharedSrcDir, file), 'utf8')
    const jsCode = transformTs(tsCode, '_shared')
    const outPath = path.join(sharedOutDir, file.replace(/\.ts$/, '.mjs'))
    fs.writeFileSync(outPath, jsCode)
  }

  // Import _shared modules with cache-busting query string
  const bust = `?t=${Date.now()}-${Math.random()}`
  for (const file of fs.readdirSync(sharedOutDir)) {
    if (!file.endsWith('.mjs')) continue
    const name = file.replace(/\.mjs$/, '')
    sharedExports[name] = await import(pathToFileURL(path.join(sharedOutDir, file)).href + bust)
  }

  let fnHandler = null
  if (fnName) {
    const fnDir = path.join(tmpDir, fnName)
    fs.mkdirSync(fnDir, { recursive: true })
    const fnSrc = fs.readFileSync(path.join(FUNCTIONS_DIR, fnName, 'index.ts'), 'utf8')
    const fnJs = transformTs(fnSrc, fnName)
    const fnOut = path.join(fnDir, 'index.mjs')
    fs.writeFileSync(fnOut, fnJs)
    await import(pathToFileURL(fnOut).href + bust)
    fnHandler = capturedServeHandler
  }

  return {
    shared: sharedExports,
    handler: fnHandler,
    cleanup() {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    },
  }
}
