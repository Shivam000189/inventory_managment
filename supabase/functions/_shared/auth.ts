import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { jsonError } from './cors.ts';

export const DEFAULT_PERMISSIONS = [
  'view_dashboard',
  'view_inventory',
  'create_product',
  'edit_product',
  'delete_product',
  'stock_in',
  'stock_out',
  'create_order',
  'process_pos_sale',
  'override_pos_price',
  'view_reports',
  'manage_users',
  'view_returns',
  'create_returns',
  'complete_returns',
  'process_refunds',
  'adjust_refunds',
  'cancel_returns',
  'view_variants',
  'manage_variants',
  'view_replenishment',
  'manage_replenishment',
  'manage_promotions',
  'manage_loyalty',
  'manage_coupons',
  'manage_gift_cards',
  'view_clothing_reports',
  'manage_cashier_shift',
  'manage_suppliers',
  'manage_customers',
  'manage_purchase_orders',
  'manage_payments',
  'view_batches',
  'manage_batches',
  'dispose_batches',
  'view_prescriptions',
  'manage_prescriptions',
] as const;

const CORE_MODULES = [
  'dashboard',
  'products',
  'inventory',
  'purchases',
  'sales',
  'suppliers',
  'customers',
  'payments',
  'reports',
  'team',
  'settings',
];

const INDUSTRY_MODULES: Record<string, string[]> = {
  other: [...CORE_MODULES],
  pharmacy: [...CORE_MODULES, 'pos', 'batches', 'expiry', 'prescriptions'],
  clothing: [
    ...CORE_MODULES,
    'pos',
    'categories',
    'sizes',
    'colors',
    'variants',
    'variantGrid',
    'replenishment',
    'promotions',
    'loyalty',
    'coupons',
    'giftCards',
    'cashierShifts',
    'clothingReports',
  ],
  electronics: [...CORE_MODULES, 'pos', 'categories', 'serialNumbers', 'warranties'],
  grocery: [...CORE_MODULES, 'pos', 'categories', 'expiry', 'offers'],
  hardware: [...CORE_MODULES, 'pos', 'categories'],
  automobile: [...CORE_MODULES, 'pos', 'categories', 'serialNumbers', 'warranties'],
  wholesale: [...CORE_MODULES, 'bulkOrders', 'bulkPricing', 'creditSales'],
  retail: [...CORE_MODULES, 'pos', 'categories'],
  restaurant: [...CORE_MODULES, 'pos', 'expiry'],
  manufacturing: [
    ...CORE_MODULES,
    'rawMaterials',
    'billOfMaterials',
    'production',
    'finishedGoods',
    'productionTracking',
  ],
};

const BUSINESS_TYPE_MODULES: Record<string, string[]> = {
  retail: ['pos'],
  wholesale: ['bulkOrders', 'bulkPricing', 'creditSales', 'payments'],
  retailwholesale: ['pos', 'bulkOrders', 'bulkPricing', 'creditSales', 'payments'],
  manufacturing: [
    'rawMaterials',
    'billOfMaterials',
    'production',
    'finishedGoods',
    'productionTracking',
  ],
  service: [],
  other: [],
};

function normalizeConfigValue(value: unknown, fallback = 'other'): string {
  const s = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!s) return fallback;
  if (s.includes('pharma') || s.includes('pharam') || s.includes('medic') || s.includes('chemist') || s.includes('drug') || s.includes('health')) return 'pharmacy';
  if (s.includes('cloth') || s.includes('apparel') || s.includes('garment') || s.includes('fashion') || s.includes('textile')) return 'clothing';
  if (s.includes('electr') || s.includes('gadget') || s.includes('mobile') || s.includes('tech')) return 'electronics';
  if (s.includes('groc') || s.includes('supermarket') || s.includes('food') || s.includes('kirana') || s.includes('beverage')) return 'grocery';
  if (s.includes('hardw') || s.includes('tool') || s.includes('sanitary') || s.includes('paint')) return 'hardware';
  if (s.includes('auto') || s.includes('motor') || s.includes('vehicle') || s.includes('car')) return 'automobile';
  if (s.includes('manufactur') || s.includes('factory') || s.includes('product')) return 'manufacturing';
  if (s.includes('whole') || s.includes('distribut') || s.includes('b2b')) return 'wholesale';
  return s;
}

export function resolveEnabledModules(business: Record<string, any> | null): string[] {
  if (!business) return [];
  const industry = normalizeConfigValue(business.industry);
  const businessType = normalizeConfigValue(business.business_type ?? business.businessType);
  const indMods = INDUSTRY_MODULES[industry] || INDUSTRY_MODULES.other;
  const typeMods = BUSINESS_TYPE_MODULES[businessType] || BUSINESS_TYPE_MODULES.other;
  const extra = Array.isArray(business.enabled_modules ?? business.enabledModules)
    ? (business.enabled_modules ?? business.enabledModules)
    : [];
  const disabled = new Set<string>(
    Array.isArray(business.settings?.disabledModules) ? business.settings.disabledModules : [],
  );
  return Array.from(new Set([...indMods, ...typeMods, ...extra])).filter((m) => !disabled.has(m));
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Edge Function environment.');
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export interface JwtClaims {
  sub: string;
  role: 'authenticated';
  aud: 'authenticated';
  email: string;
  app_role: string;
  business_id: string | null;
  platform_role: string;
  token_version: number;
  iat: number;
  exp: number;
}

export interface AuthContext {
  claims: JwtClaims;
  user: Record<string, any>;
  business: Record<string, any> | null;
  member: Record<string, any> | null;
  role: Record<string, any> | null;
  roleId: string | null;
  permissions: string[];
  enabledModules: string[];
  mustChangePassword: boolean;
}

export async function signSupabaseJwt(
  claims: Omit<JwtClaims, 'role' | 'aud' | 'iat' | 'exp'>,
  ttlSeconds = 60 * 60 * 12,
): Promise<string> {
  const secret = Deno.env.get('SUPABASE_JWT_SECRET') || Deno.env.get('JWT_SECRET') || '';
  if (!secret) throw new Error('Missing SUPABASE_JWT_SECRET in Edge Function secrets.');

  const now = Math.floor(Date.now() / 1000);
  const fullClaims: JwtClaims = {
    ...claims,
    role: 'authenticated',
    aud: 'authenticated',
    iat: now,
    exp: now + ttlSeconds,
  };

  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(JSON.stringify(fullClaims));
  const data = `${header}.${payload}`;
  const key = await getHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  return `${data}.${base64UrlEncode(sig)}`;
}

export async function verifySupabaseJwt(token: string): Promise<JwtClaims | null> {
  try {
    const secret = Deno.env.get('SUPABASE_JWT_SECRET') || Deno.env.get('JWT_SECRET') || '';
    if (!secret || !token) return null;

    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(headerB64)));
    if (!header || typeof header !== 'object' || header.alg !== 'HS256') {
      return null;
    }

    const key = await getHmacKey(secret);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlDecode(sigB64),
      new TextEncoder().encode(`${headerB64}.${payloadB64}`),
    );
    if (!valid) return null;

    const claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(payloadB64))) as JwtClaims;
    if (!claims || typeof claims !== 'object') return null;
    if (typeof claims.sub !== 'string' || !claims.sub.trim()) return null;
    if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) return null;
    if (claims.exp <= Math.floor(Date.now() / 1000)) return null;

    return claims;
  } catch {
    return null;
  }
}

export async function authenticateRequest(req: Request): Promise<AuthContext | null> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;

  const claims = await verifySupabaseJwt(token);
  if (!claims?.sub) return null;

  const admin = getSupabaseAdmin();
  const { data: user, error } = await admin.from('users').select('*').eq('id', claims.sub).maybeSingle();
  if (error || !user || (user.status || 'active') !== 'active') return null;
  if ((user.token_version ?? 0) !== (claims.token_version ?? 0)) return null;

  const mustChangePassword = Boolean(user.must_change_password);
  if (mustChangePassword) {
    const pathname = new URL(req.url).pathname;
    const isAllowed = /\/auth\/(me|password|logout|logout-all)\/?$/.test(pathname);
    if (!isAllowed) return null;
  }

  let business: Record<string, any> | null = null;
  let member: Record<string, any> | null = null;
  let role: Record<string, any> | null = null;
  let permissions: string[] = [];
  let enabledModules: string[] = [];

  if (user.business_id) {
    const { data: biz, error: bizErr } = await admin
      .from('businesses')
      .select('*')
      .eq('id', user.business_id)
      .maybeSingle();
    if (bizErr || !biz || (biz.status || 'active') !== 'active') return null;
    business = biz;
    enabledModules = resolveEnabledModules(biz);

    const { data: mem, error: memErr } = await admin
      .from('members')
      .select('*')
      .eq('business_id', user.business_id)
      .eq('account_id', user.id)
      .maybeSingle();
    if (memErr || !mem || mem.status !== 'active') return null;
    if (user.role === 'owner' && mem.role_id !== 'ROLE-ADMIN') return null;
    if (user.role === 'team' && mem.role_id === 'ROLE-ADMIN') return null;
    member = mem;

    const { data: roleRow, error: roleErr } = await admin
      .from('roles')
      .select('*')
      .eq('business_id', user.business_id)
      .eq('role_id', mem.role_id)
      .maybeSingle();
    if (roleErr || !roleRow) return null;
    role = roleRow;

    const rolePerms = Array.isArray(roleRow.permissions) ? roleRow.permissions : [];
    permissions =
      mem.role_id === 'ROLE-ADMIN'
        ? Array.from(new Set([...rolePerms, ...DEFAULT_PERMISSIONS]))
        : rolePerms;
  }

  return {
    claims,
    user,
    business,
    member,
    role,
    roleId: member?.role_id || null,
    permissions,
    enabledModules,
    mustChangePassword,
  };
}

export function requirePermission(
  auth: AuthContext,
  permission: string,
  req?: Request,
): Response | null {
  if (!auth.permissions.includes(permission)) {
    return jsonError(`Missing required permission: ${permission}.`, 403, undefined, req);
  }
  return null;
}

export function requireAnyPermission(
  auth: AuthContext,
  permissions: string[],
  req?: Request,
): Response | null {
  if (!permissions.some((permission) => auth.permissions.includes(permission))) {
    return jsonError(
      `Missing required permission: ${permissions.join(' or ')}.`,
      403,
      undefined,
      req,
    );
  }
  return null;
}

export function requireModule(
  auth: AuthContext,
  module: string,
  req?: Request,
): Response | null {
  if (!auth.business || !auth.enabledModules.includes(module)) {
    return jsonError(`The ${module} module is not enabled for this business.`, 403, undefined, req);
  }
  return null;
}

/**
 * Authorization derives exclusively from `auth.user.platform_role` loaded from DB,
 * never from JWT claims or request headers/body.
 */
export function requirePlatformRole(
  auth: AuthContext,
  role: 'super_admin' | 'user',
  req?: Request,
): Response | null {
  if ((auth.user.platform_role || 'user') !== role) {
    return jsonError('Forbidden: insufficient platform role.', 403, undefined, req);
  }
  return null;
}
