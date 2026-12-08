import test from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../app.js'

function getMiddlewareName(fn) {
  return fn?.displayName || fn?.name || 'anonymous'
}

function cleanMountPath(regexpSource) {
  if (!regexpSource) return ''
  return regexpSource
    .replace(/^\^\\\//, '/')
    .replace(/\\\/\?\(\?\=\\\/\|\$\)$/, '')
    .replace(/\\\//g, '/')
    .replace(/\$$/, '')
}

/**
 * Recursively walks Express 5 router stack and returns all endpoints with
 * their accumulated middleware names in execution order.
 */
export function collectRoutes(app) {
  const routes = []

  function walk(stack, prefix = '', inherited = []) {
    if (!Array.isArray(stack)) return
    const routerLevel = [...inherited]

    for (const layer of stack) {
      if (layer.route) {
        const routePath = `${prefix}${layer.route.path === '/' ? '' : layer.route.path}` || '/'
        const routeMiddlewares = layer.route.stack.map((s) => getMiddlewareName(s.handle))
        const allMiddlewares = [...routerLevel, ...routeMiddlewares]
        for (const [method, enabled] of Object.entries(layer.route.methods || {})) {
          if (enabled) {
            routes.push({
              method: method.toUpperCase(),
              path: routePath,
              middlewares: allMiddlewares,
            })
          }
        }
      } else if (layer.handle && Array.isArray(layer.handle.stack)) {
        const mount = layer.path || cleanMountPath(layer.regexp?.source)
        const nextPrefix = `${prefix}${mount === '/' ? '' : mount}`
        walk(layer.handle.stack, nextPrefix, routerLevel)
      } else if (typeof layer.handle === 'function') {
        routerLevel.push(getMiddlewareName(layer.handle))
      }
    }
  }

  const rootStack = app.router?.stack || app._router?.stack || []
  walk(rootStack, '', [])
  return routes
}

const PUBLIC_ALLOWLIST = new Set([
  'GET /',
  'GET /api/health',
  'GET /api/ready',
  'GET /api/product-imports/template',
  'POST /api/auth/login',
  'POST /api/auth/logout',
  'POST /api/auth/logout-all',
])

test('Task 3A: all /api routes enforce authentication, business isolation, platform role, and permissions', () => {
  const app = createApp()
  const routes = collectRoutes(app)
  assert.ok(routes.length > 50, `Expected >50 routes, found ${routes.length}`)

  for (const r of routes) {
    const sig = `${r.method} ${r.path}`
    const has = (prefix) => r.middlewares.some((m) => m === prefix || m.startsWith(`${prefix}(`))

    if (r.path.startsWith('/api') && !PUBLIC_ALLOWLIST.has(sig)) {
      assert.ok(has('authenticate'), `${sig} is missing authenticate (found: ${r.middlewares.join(', ')})`)
    }

    if (
      r.path.startsWith('/api') &&
      !PUBLIC_ALLOWLIST.has(sig) &&
      !r.path.startsWith('/api/platform') &&
      !r.path.startsWith('/api/auth')
    ) {
      assert.ok(has('requireBusiness'), `${sig} is missing requireBusiness`)
    }

    if (r.path.startsWith('/api/platform')) {
      assert.ok(has('requirePlatformRole'), `${sig} is missing requirePlatformRole`)
    }

    if (
      r.path.startsWith('/api') &&
      r.method !== 'GET' &&
      !PUBLIC_ALLOWLIST.has(sig) &&
      !r.path.startsWith('/api/auth') &&
      !r.path.startsWith('/api/platform') &&
      !r.path.startsWith('/api/notifications')
    ) {
      const hasAuthz = has('requirePermission') || has('requireAnyPermission') || has('requireModule')
      assert.ok(hasAuthz, `${sig} is missing permission/module guard (found: ${r.middlewares.join(', ')})`)
    }
  }
})
