import bcrypt from 'npm:bcryptjs@3.0.3';
import { handleCors, jsonOk, jsonError } from '../_shared/cors.ts';
import { getSupabaseAdmin, signSupabaseJwt, authenticateRequest } from '../_shared/auth.ts';

const DUMMY_HASH = bcrypt.hashSync('a-string-no-one-will-guess-0000', 10);

const DEFAULT_PERMISSIONS = [
  'view_inventory', 'create_product', 'edit_product', 'delete_product',
  'stock_in', 'stock_out', 'create_order', 'view_reports', 'manage_users',
  'manage_customers', 'manage_suppliers', 'manage_purchase_orders',
  'manage_payments', 'process_pos_sale', 'view_returns', 'create_returns',
  'complete_returns', 'view_batches', 'manage_batches', 'dispose_batches',
  'view_prescriptions', 'manage_prescriptions',
];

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

  const permissions =
    roleRow?.permissions ||
    (userRow.role === 'owner' && userRow.platform_role === 'super_admin' ? DEFAULT_PERMISSIONS : []);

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

  const url = new URL(req.url);
  const subPath = url.pathname.replace(/^\/functions\/v1\/auth/, '').replace(/^\/auth/, '') || '/';
  const admin = getSupabaseAdmin();

  try {
    if (req.method === 'POST' && subPath === '/login') {
      const body = await req.json().catch(() => ({}));
      const email = String(body.email || '').toLowerCase().trim();
      const password = String(body.password || '');
      if (!email || !password) {
        return jsonError('Email and password are required.', 400);
      }

      const { data: user } = await admin.from('users').select('*').eq('email', email).maybeSingle();
      if (!user) {
        await bcrypt.compare(password, DUMMY_HASH);
        return jsonError('Invalid email or password.', 401);
      }

      if (user.lock_until && new Date(user.lock_until).getTime() > Date.now()) {
        return jsonError('Too many attempts. Try again later.', 429);
      }

      const matches = await bcrypt.compare(password, user.password || '');
      if (!matches) {
        const attempts = (user.failed_login_attempts || 0) + 1;
        const lockUntil = attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
        await admin
          .from('users')
          .update({ failed_login_attempts: attempts, lock_until: lockUntil })
          .eq('id', user.id);
        return jsonError(lockUntil ? 'Too many attempts. Try again later.' : 'Invalid email or password.', lockUntil ? 429 : 401);
      }

      await admin
        .from('users')
        .update({ failed_login_attempts: 0, lock_until: null })
        .eq('id', user.id);

      const session = await buildSession(user);
      return jsonOk(session);
    }

    if (req.method === 'GET' && subPath === '/me') {
      const auth = await authenticateRequest(req);
      if (!auth) return jsonError('Unauthorized', 401);
      const session = await buildSession(auth.user);
      return jsonOk(session);
    }

    if (req.method === 'POST' && subPath === '/logout') {
      return jsonOk({ loggedOut: true });
    }

    if (req.method === 'POST' && subPath === '/logout-all') {
      const auth = await authenticateRequest(req);
      if (!auth) return jsonError('Unauthorized', 401);
      await admin
        .from('users')
        .update({ token_version: (auth.user.token_version ?? 0) + 1 })
        .eq('id', auth.user.id);
      return jsonOk({ loggedOutAll: true });
    }

    if (req.method === 'PATCH' && subPath === '/password') {
      const auth = await authenticateRequest(req);
      if (!auth) return jsonError('Unauthorized', 401);
      const body = await req.json().catch(() => ({}));
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (!currentPassword || !newPassword || newPassword.length < 8) {
        return jsonError('Current password and a strong new password (8+ chars) are required.', 400);
      }
      const matches = await bcrypt.compare(currentPassword, auth.user.password || '');
      if (!matches) return jsonError('Current password is incorrect.', 401);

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

      if (error || !updated) return jsonError('Failed to update password.', 500);
      const session = await buildSession(updated);
      return jsonOk(session);
    }

    return jsonError(`Unknown auth route: ${req.method} ${subPath}`, 404);
  } catch (err) {
    if (err instanceof Error && err.message === 'UNAUTHORIZED') {
      return jsonError('Invalid email or password.', 401);
    }
    console.error('[auth edge function error]', err);
    return jsonError('Internal server error', 500);
  }
});
