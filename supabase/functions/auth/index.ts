import bcrypt from 'npm:bcryptjs@3.0.3';
import { handleCors, jsonOk, jsonError } from '../_shared/cors.ts';
import {
  DEFAULT_PERMISSIONS,
  getSupabaseAdmin,
  signSupabaseJwt,
  authenticateRequest,
} from '../_shared/auth.ts';

const DUMMY_HASH = bcrypt.hashSync('a-string-no-one-will-guess-0000', 10);

const MAX_FAILED_LOGINS = 8;
const LOCK_DURATION_MS = 15 * 60 * 1000;

// In-memory rate limiting (per isolate) complementing the DB-backed account lockout.
const RATE_WINDOW_MS = 15 * 60 * 1000;
const AUTH_IP_MAX = 60;
const CREDENTIAL_FAIL_MAX = 10;

interface RateEntry {
  count: number;
  resetAt: number;
}

const ipRateMap = new Map<string, RateEntry>();
const credentialFailMap = new Map<string, RateEntry>();

function pruneRateMap(map: Map<string, RateEntry>, now: number) {
  if (map.size < 500) return;
  for (const [k, v] of map.entries()) {
    if (v.resetAt <= now) map.delete(k);
  }
}

function getClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || req.headers.get('cf-connecting-ip')?.trim() || 'unknown';
}

function isRateLimited(map: Map<string, RateEntry>, key: string, max: number, increment: boolean): boolean {
  const now = Date.now();
  pruneRateMap(map, now);
  const existing = map.get(key);
  if (!existing || existing.resetAt <= now) {
    if (increment) {
      map.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    }
    return false;
  }
  if (existing.count >= max) return true;
  if (increment) {
    existing.count += 1;
  }
  return false;
}

function recordFailedCredential(key: string): boolean {
  return isRateLimited(credentialFailMap, key, CREDENTIAL_FAIL_MAX, true);
}

function clearFailedCredential(key: string): void {
  credentialFailMap.delete(key);
}

const MAX_PASSWORD_BYTES = 72;
const MIN_PASSWORD_LENGTH = 8;
const PASSPHRASE_LENGTH = 12;

const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', 'passw0rd', 'p@ssw0rd', 'p@ssword',
  '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'qwertyuiop',
  'iloveyou', 'welcome1', 'admin123', 'letmein1', 'football1', 'monkey12',
  'abc12345', 'changeme', 'stockroom', 'stockroom1', 'inventory', 'business1',
]);

function isLowVariety(password: string): boolean {
  if (/^(.)\1+$/.test(password)) return true;
  const sequences = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const lower = password.toLowerCase();
  return sequences.includes(lower) || sequences.split('').reverse().join('').includes(lower);
}

function validateStrongPassword(password: string, email?: string): string | null {
  const value = String(password || '');
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `Your password must contain at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (new TextEncoder().encode(value).length > MAX_PASSWORD_BYTES) {
    return `Your password must be at most ${MAX_PASSWORD_BYTES} characters.`;
  }
  if (COMMON_PASSWORDS.has(value.toLowerCase())) {
    return 'That password is too common. Choose something harder to guess.';
  }
  if (isLowVariety(value)) {
    return 'That password is too predictable. Choose something harder to guess.';
  }
  const localPart = String(email || '').split('@')[0]?.toLowerCase();
  if (localPart && localPart.length >= 3 && value.toLowerCase().includes(localPart)) {
    return 'Your password should not contain your email address.';
  }
  const classes = [
    /[a-z]/.test(value),
    /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;
  if (value.length < PASSPHRASE_LENGTH && classes < 3) {
    return 'Use a longer password, or mix upper- and lower-case letters, numbers, and a symbol.';
  }
  return null;
}

function sanitizeUser(u: Record<string, any>) {
  return {
    id: u.id,
    _id: u.id,
    name: u.name || '',
    email: u.email,
    role: u.role || 'owner',
    platformRole: u.platform_role || 'user',
    business: u.business_id || null,
    businessId: u.business_id || null,
    status: u.status || 'active',
    mustChangePassword: Boolean(u.must_change_password),
    onboarding: u.onboarding || null,
    createdAt: u.created_at,
  };
}

function sanitizeBusiness(b: Record<string, any> | null) {
  if (!b) return null;
  return {
    id: b.id,
    _id: b.id,
    name: b.name,
    industry: b.industry,
    businessType: b.business_type,
    phone: b.phone || '',
    email: b.email || '',
    address: b.address || '',
    city: b.city || '',
    state: b.state || '',
    country: b.country || 'India',
    currency: b.currency || 'INR',
    gstin: b.gstin || '',
    enabledModules: b.enabled_modules || [],
    settings: b.settings || {},
    status: b.status || 'active',
    createdAt: b.created_at,
  };
}

async function buildSession(userRow: Record<string, any>) {
  const admin = getSupabaseAdmin();
  if ((userRow.status || 'active') !== 'active') {
    throw new Error('UNAUTHORIZED');
  }

  let businessRow: Record<string, any> | null = null;
  if (userRow.business_id) {
    const { data } = await admin.from('businesses').select('*').eq('id', userRow.business_id).maybeSingle();
    if (!data || (data.status || 'active') !== 'active') {
      throw new Error('UNAUTHORIZED');
    }
    businessRow = data;
  }

  let memberRow: Record<string, any> | null = null;
  let roleRow: Record<string, any> | null = null;
  if (userRow.business_id) {
    const { data: member } = await admin
      .from('members')
      .select('*')
      .eq('business_id', userRow.business_id)
      .eq('account_id', userRow.id)
      .maybeSingle();

    if (!member || member.status !== 'active') {
      throw new Error('UNAUTHORIZED');
    }
    if (userRow.role === 'owner' && member.role_id !== 'ROLE-ADMIN') {
      throw new Error('UNAUTHORIZED');
    }
    if (userRow.role === 'team' && member.role_id === 'ROLE-ADMIN') {
      throw new Error('UNAUTHORIZED');
    }
    memberRow = member;

    const { data: role } = await admin
      .from('roles')
      .select('*')
      .eq('business_id', userRow.business_id)
      .eq('role_id', member.role_id)
      .maybeSingle();
    roleRow = role;
  }

  const rolePerms = Array.isArray(roleRow?.permissions) ? roleRow.permissions : [];
  const permissions =
    memberRow?.role_id === 'ROLE-ADMIN'
      ? Array.from(new Set([...rolePerms, ...DEFAULT_PERMISSIONS]))
      : roleRow?.permissions ||
        (userRow.role === 'owner' && userRow.platform_role === 'super_admin'
          ? [...DEFAULT_PERMISSIONS]
          : []);

  const account = {
    ...sanitizeUser(userRow),
    roleId: memberRow?.role_id || null,
    roleName: roleRow?.name || null,
    permissions,
  };

  const token = await signSupabaseJwt({
    sub: userRow.id,
    email: userRow.email,
    app_role: userRow.role || 'owner',
    business_id: userRow.business_id || null,
    platform_role: userRow.platform_role || 'user',
    token_version: userRow.token_version ?? 0,
  });

  return {
    token,
    accessToken: token,
    account,
    user: account,
    business: sanitizeBusiness(businessRow),
  };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const ok = (data: unknown, status = 200) => jsonOk(data, status, req);
  const errResp = (message: string, status = 400, details?: unknown) =>
    jsonError(message, status, details, req);

  const url = new URL(req.url);
  const subPath = url.pathname.replace(/^\/functions\/v1\/auth/, '').replace(/^\/auth/, '') || '/';
  const admin = getSupabaseAdmin();

  try {
    if (req.method === 'POST' && subPath === '/login') {
      const clientIp = getClientIp(req);
      if (isRateLimited(ipRateMap, `ip:${clientIp}`, AUTH_IP_MAX, true)) {
        return errResp('Too many attempts. Try again later.', 429);
      }

      const body = await req.json().catch(() => ({}));
      const email = String(body.email || '').toLowerCase().trim();
      const password = String(body.password || '');
      if (!email || !password) {
        return errResp('Email and password are required.', 400);
      }

      const credKey = `cred:${clientIp}:${email}`;
      if (isRateLimited(credentialFailMap, credKey, CREDENTIAL_FAIL_MAX, false)) {
        return errResp('Too many attempts. Try again in a few minutes.', 429);
      }

      const { data: user } = await admin.from('users').select('*').eq('email', email).maybeSingle();
      if (!user) {
        await bcrypt.compare(password, DUMMY_HASH);
        recordFailedCredential(credKey);
        return errResp('Invalid email or password.', 401);
      }

      if (user.lock_until && new Date(user.lock_until).getTime() > Date.now()) {
        return errResp('Too many attempts. Try again later.', 429);
      }

      const matches = await bcrypt.compare(password, user.password || '');
      if (!matches) {
        const attempts = (Number(user.failed_login_attempts) || 0) + 1;
        const isLockedOut = attempts >= MAX_FAILED_LOGINS;
        const lockUntil = isLockedOut
          ? new Date(Date.now() + LOCK_DURATION_MS).toISOString()
          : null;
        await admin
          .from('users')
          .update({
            failed_login_attempts: isLockedOut ? 0 : attempts,
            lock_until: lockUntil,
          })
          .eq('id', user.id);
        recordFailedCredential(credKey);
        return errResp(
          lockUntil ? 'Too many attempts. Try again later.' : 'Invalid email or password.',
          lockUntil ? 429 : 401,
        );
      }

      if ((user.status || 'active') !== 'active') {
        return errResp('Invalid email or password.', 401);
      }

      clearFailedCredential(credKey);
      if (user.failed_login_attempts || user.lock_until) {
        await admin
          .from('users')
          .update({ failed_login_attempts: 0, lock_until: null })
          .eq('id', user.id);
      }

      const session = await buildSession(user);
      return ok(session);
    }

    if (req.method === 'GET' && subPath === '/me') {
      const auth = await authenticateRequest(req);
      if (!auth) return errResp('Unauthorized', 401);
      const session = await buildSession(auth.user);
      return ok(session);
    }

    if (req.method === 'POST' && subPath === '/logout') {
      const auth = await authenticateRequest(req);
      if (auth) {
        await admin
          .from('users')
          .update({ token_version: (auth.user.token_version ?? 0) + 1 })
          .eq('id', auth.user.id);
      }
      return ok({ loggedOut: true });
    }

    if (req.method === 'POST' && subPath === '/logout-all') {
      const auth = await authenticateRequest(req);
      if (!auth) return errResp('Unauthorized', 401);
      await admin
        .from('users')
        .update({ token_version: (auth.user.token_version ?? 0) + 1 })
        .eq('id', auth.user.id);
      return ok({ loggedOutAll: true });
    }

    if (req.method === 'PATCH' && subPath === '/password') {
      const auth = await authenticateRequest(req);
      if (!auth) return errResp('Unauthorized', 401);
      const body = await req.json().catch(() => ({}));
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (!currentPassword || !newPassword) {
        return errResp('Current password and new password are required.', 400);
      }
      const matches = await bcrypt.compare(currentPassword, auth.user.password || '');
      if (!matches) return errResp('Current password is incorrect.', 401);

      const policyError = validateStrongPassword(newPassword, auth.user.email);
      if (policyError) {
        return errResp(policyError, 400);
      }

      const nextHash = await bcrypt.hash(newPassword, 10);
      const { data: updated, error } = await admin
        .from('users')
        .update({
          password: nextHash,
          must_change_password: false,
          token_version: (auth.user.token_version ?? 0) + 1,
          failed_login_attempts: 0,
          lock_until: null,
        })
        .eq('id', auth.user.id)
        .select('*')
        .single();

      if (error || !updated) return errResp('Failed to update password.', 500);
      const session = await buildSession(updated);
      return ok(session);
    }

    return errResp(`Unknown auth route: ${req.method} ${subPath}`, 404);
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return errResp('Invalid email or password.', 401);
    }
    console.error('[auth edge function error]', err);
    return errResp('Internal server error', 500);
  }
});
