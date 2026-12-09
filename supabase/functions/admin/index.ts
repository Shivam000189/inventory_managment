import bcrypt from 'npm:bcryptjs@3.0.3';
import { handleCors, jsonOk, jsonError } from '../_shared/cors.ts';
import {
  DEFAULT_PERMISSIONS,
  getSupabaseAdmin,
  authenticateRequest,
  requireModule,
  requirePermission,
  requirePlatformRole,
  type AuthContext,
} from '../_shared/auth.ts';

const PLATFORM_FEATURE_CATALOG = [
  { key: 'dashboard', label: 'Overview Dashboard', category: 'Core' },
  { key: 'products', label: 'Product Catalog & SKUs', category: 'Core' },
  { key: 'inventory', label: 'Inventory & Stock Adjustments', category: 'Core' },
  { key: 'pos', label: 'POS Billing & Checkout', category: 'Sales & POS' },
  { key: 'sales', label: 'Sales Orders & Invoices', category: 'Sales & POS' },
  { key: 'returns', label: 'Returns & Refunds', category: 'Sales & POS' },
  { key: 'customers', label: 'Customers & Credit Ledger', category: 'Sales & POS' },
  { key: 'payments', label: 'Payments & UPI Reconciliation', category: 'Sales & POS' },
  { key: 'purchases', label: 'Purchase Orders', category: 'Supply Chain' },
  { key: 'receiving', label: 'GRN & Stock Receiving', category: 'Supply Chain' },
  { key: 'suppliers', label: 'Supplier Management', category: 'Supply Chain' },
  { key: 'reports', label: 'Reports & Analytics', category: 'Intelligence' },
  { key: 'team', label: 'Team & Role Management', category: 'Administration' },
  { key: 'settings', label: 'Business Settings & Tax/GST', category: 'Administration' },
  { key: 'batches', label: 'Batch & Lot Tracking', category: 'Industry Modules' },
  { key: 'expiry', label: 'Expiry Alerts & FEFO', category: 'Industry Modules' },
  { key: 'prescriptions', label: 'Prescription Management', category: 'Industry Modules' },
  { key: 'bulkImport', label: 'Bulk CSV/Excel Import', category: 'Automation' },
];

const VALID_FEATURE_KEYS = new Set(PLATFORM_FEATURE_CATALOG.map((item) => item.key));
const SECRET_FIELD = /password|token|secret|hash|credential|cookie/i;

function generateTempPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_';
  const all = upper + lower + digits + symbols;

  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);

  const chars: string[] = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < length; i++) {
    chars.push(all[bytes[i] % all.length]);
  }
  // Fisher-Yates shuffle using additional random bytes
  const shuffleBytes = new Uint8Array(length);
  crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffleBytes[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function stripSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSensitive);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !SECRET_FIELD.test(key))
      .map(([key, item]) => [key, stripSensitive(item)]),
  );
}

async function writePlatformAuditEvent(
  admin: ReturnType<typeof getSupabaseAdmin>,
  req: Request,
  auth: AuthContext,
  event: {
    action: string;
    targetType?: string | null;
    targetId?: string | null;
    businessId?: string | null;
    metadata?: Record<string, unknown>;
  },
) {
  try {
    const xff = req.headers.get('x-forwarded-for');
    const ipAddress = xff
      ? xff.split(',')[0].trim()
      : req.headers.get('x-real-ip')?.trim() || req.headers.get('cf-connecting-ip')?.trim() || null;

    await admin.from('platform_audit_events').insert({
      actor_user_id: auth.user.id,
      action: event.action,
      target_type: event.targetType || null,
      target_id: event.targetId || null,
      business_id: event.businessId || null,
      metadata: stripSensitive(event.metadata || {}),
      request_id: req.headers.get('x-request-id') || null,
      ip_address: ipAddress,
      user_agent: (req.headers.get('user-agent') || '').slice(0, 512) || null,
    });
  } catch (err) {
    console.error('[admin] failed to write platform_audit_events:', err);
  }
}

function sanitizeFeatures(features: unknown): string[] {
  if (!Array.isArray(features)) return [];
  return Array.from(
    new Set(features.filter((k): k is string => typeof k === 'string' && VALID_FEATURE_KEYS.has(k))),
  );
}

function sanitizeHighlights(highlights: unknown): string[] {
  if (!Array.isArray(highlights)) return [];
  return highlights
    .filter((h): h is string => typeof h === 'string')
    .map((h) => h.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, 12);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function mapPlanRow(row: any, subscriberCount = 0) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description || '',
    monthlyPrice: Number(row.monthly_price ?? 0),
    yearlyPrice: Number(row.yearly_price ?? 0),
    currency: row.currency || 'INR',
    maxUsers: Number(row.max_users ?? 5),
    maxProducts: Number(row.max_products ?? 500),
    features: sanitizeFeatures(row.features),
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
    isPopular: Boolean(row.is_popular),
    isActive: row.is_active !== false,
    subscriberCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function resolveSafeTeamRole(
  admin: ReturnType<typeof getSupabaseAdmin>,
  businessId: string,
  requestedRole: unknown,
): Promise<{ roleId: string | null; error: string | null }> {
  const requested = String(requestedRole || 'ROLE-SALESPERSON').trim();
  if (!requested || requested === 'ROLE-ADMIN') {
    return { roleId: null, error: 'Select a valid team role that is not a Business Admin role.' };
  }
  const { data: roles, error } = await admin
    .from('roles')
    .select('role_id, name, permissions')
    .eq('business_id', businessId);
  if (error) {
    console.error('[admin] resolveSafeTeamRole error:', error);
    return { roleId: null, error: 'Unable to validate role.' };
  }
  const match = (roles || []).find(
    (r: any) => r.role_id === requested || r.name === requested,
  );
  if (!match || match.role_id === 'ROLE-ADMIN') {
    return { roleId: null, error: 'Select a valid team role that is not a Business Admin role.' };
  }
  if (Array.isArray(match.permissions) && match.permissions.includes('manage_users')) {
    return { roleId: null, error: 'Select a valid team role that is not a Business Admin role.' };
  }
  return { roleId: match.role_id, error: null };
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const ok = (data: unknown, status = 200) => jsonOk(data, status, req);
  const errResp = (message: string, status = 400, details?: unknown) =>
    jsonError(message, status, details, req);

  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/admin/, '').replace(/^\/admin/, '') || '/';

  // Public plans endpoint for Landing Page pricing
  if (req.method === 'GET' && path === '/public/plans') {
    try {
      const admin = getSupabaseAdmin();
      const { data, error } = await admin
        .from('subscription_plans')
        .select('id, name, slug, description, monthly_price, yearly_price, currency, highlights, is_popular')
        .eq('is_active', true)
        .order('monthly_price', { ascending: true })
        .limit(3);
      if (error) {
        console.error('[admin] public plans query error:', error);
        return errResp('Unable to load public plans.', 500);
      }
      return ok({
        plans: (data || []).map((row: any) => ({
          id: row.id,
          name: row.name,
          slug: row.slug,
          description: row.description || '',
          monthlyPrice: Number(row.monthly_price ?? 0),
          yearlyPrice: Number(row.yearly_price ?? 0),
          currency: row.currency || 'INR',
          highlights: Array.isArray(row.highlights) ? row.highlights : [],
          isPopular: Boolean(row.is_popular),
        })),
      });
    } catch (err) {
      console.error('[admin] public plans error:', err);
      return errResp('Unable to load public plans.', 500);
    }
  }

  // Public lead capture endpoint for Landing Page Demo Request
  if (req.method === 'POST' && path === '/public/leads') {
    try {
      const body = await req.json().catch(() => ({}));
      const email = String(body.email || '').trim().toLowerCase();
      const source = String(body.source || 'cta_banner').trim().slice(0, 80) || 'cta_banner';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return errResp('Please enter a valid email address.', 400);
      }
      const admin = getSupabaseAdmin();
      const { data, error } = await admin
        .from('demo_leads')
        .insert({ email, source, status: 'new' })
        .select('id, email, source, status, notes, created_at, updated_at')
        .single();
      if (error || !data) {
        console.error('[admin] public lead insert error:', error);
        return errResp('Unable to submit demo request.', 500);
      }
      return ok(
        {
          lead: {
            id: data.id,
            email: data.email,
            source: data.source,
            status: data.status,
            notes: data.notes || null,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          },
        },
        201,
      );
    } catch (err) {
      console.error('[admin] public lead error:', err);
      return errResp('Unable to submit demo request.', 500);
    }
  }

  const auth = await authenticateRequest(req);
  if (!auth) return errResp('Unauthorized', 401);

  const admin = getSupabaseAdmin();
  const businessId = auth.user.business_id;

  try {
    // --- TEAM / USERS ---
    if (path.startsWith('/users')) {
      if (!businessId) return errResp('No active business workspace.', 403);

      const modDeny = requireModule(auth, 'team', req);
      if (modDeny) return modDeny;
      const permDeny = requirePermission(auth, 'manage_users', req);
      if (permDeny) return permDeny;

      if (req.method === 'GET' && path === '/users') {
        const { data, error } = await admin
          .from('members')
          .select('*, account:users(id, name, email, role, status, created_at)')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false });
        if (error) {
          console.error('[admin] list users error:', error);
          return errResp('Unable to load team members.', 500);
        }
        return ok(
          (data || []).map((m: any) => ({
            id: m.id,
            accountId: m.account_id,
            name: m.account?.name || m.name || '',
            email: m.account?.email || m.email || '',
            role: m.account?.role || 'team',
            roleId: m.role_id,
            status: m.status,
            createdAt: m.created_at,
          })),
        );
      }

      if (req.method === 'POST' && path === '/users') {
        const body = await req.json().catch(() => ({}));
        const name = String(body.name || '').trim();
        const email = String(body.email || '').toLowerCase().trim();
        if (!name || name.length > 120) {
          return errResp('Name is required and must be at most 120 characters.', 400);
        }
        if (!email || !isValidEmail(email)) {
          return errResp('A valid email address is required.', 400);
        }

        const { roleId, error: roleErr } = await resolveSafeTeamRole(
          admin,
          businessId,
          body.roleId || body.role,
        );
        if (roleErr || !roleId) return errResp(roleErr || 'Invalid role.', 400);

        const { data: existingUser } = await admin
          .from('users')
          .select('id')
          .eq('email', email)
          .maybeSingle();
        if (existingUser) {
          return errResp('An account with this email already exists.', 409);
        }

        const tempPassword = body.password
          ? String(body.password)
          : generateTempPassword(16);
        const hash = await bcrypt.hash(tempPassword, 10);

        const { data: userRow, error: userErr } = await admin
          .from('users')
          .insert({
            name,
            email,
            password: hash,
            role: 'team',
            platform_role: 'user',
            business_id: businessId,
            status: 'active',
            must_change_password: true,
          })
          .select('*')
          .single();
        if (userErr || !userRow) {
          console.error('[admin] create user error:', userErr);
          return errResp('Unable to create user account.', 400);
        }

        const { data: member, error: memErr } = await admin
          .from('members')
          .insert({
            business_id: businessId,
            account_id: userRow.id,
            name: userRow.name,
            email: userRow.email,
            role_id: roleId,
            status: 'active',
          })
          .select('*')
          .single();
        if (memErr || !member) {
          console.error('[admin] create member error:', memErr);
          await admin.from('users').delete().eq('id', userRow.id);
          return errResp('Unable to create team membership.', 400);
        }
        return ok(
          {
            ...member,
            email: userRow.email,
            name: userRow.name,
            ...(!body.password ? { temporaryPassword: tempPassword } : {}),
          },
          201,
        );
      }

      if ((req.method === 'PUT' || req.method === 'PATCH') && path.match(/^\/users\/[^/]+$/)) {
        const id = decodeURIComponent(path.replace('/users/', ''));
        const body = await req.json().catch(() => ({}));

        const { data: targetMember, error: findErr } = await admin
          .from('members')
          .select('*, account:users(id, role, status, token_version)')
          .eq('business_id', businessId)
          .eq('id', id)
          .maybeSingle();
        if (findErr || !targetMember || targetMember.role_id === 'ROLE-ADMIN' || targetMember.account?.role !== 'team') {
          return errResp('Team member not found.', 404);
        }

        const memberUpdates: Record<string, unknown> = {};
        if (body.roleId !== undefined || body.role !== undefined) {
          const { roleId, error: roleErr } = await resolveSafeTeamRole(
            admin,
            businessId,
            body.roleId ?? body.role,
          );
          if (roleErr || !roleId) return errResp(roleErr || 'Invalid role.', 400);
          memberUpdates.role_id = roleId;
        }
        if (body.status !== undefined) {
          const nextStatus = String(body.status);
          if (!['active', 'inactive'].includes(nextStatus)) {
            return errResp('Status must be active or inactive.', 400);
          }
          memberUpdates.status = nextStatus;
        }
        if (body.name !== undefined) {
          const name = String(body.name).trim();
          if (!name || name.length > 120) {
            return errResp('Name must be between 1 and 120 characters.', 400);
          }
          memberUpdates.name = name;
        }

        if (Object.keys(memberUpdates).length === 0) {
          return ok(targetMember);
        }

        const { data, error } = await admin
          .from('members')
          .update(memberUpdates)
          .eq('business_id', businessId)
          .eq('id', id)
          .select('*')
          .single();
        if (error) {
          console.error('[admin] update member error:', error);
          return errResp('Unable to update team member.', 400);
        }

        if (memberUpdates.status === 'inactive') {
          await admin
            .from('users')
            .update({
              status: 'inactive',
              deactivated_at: new Date().toISOString(),
              deactivated_by: auth.user.id,
              token_version: (targetMember.account?.token_version ?? 0) + 1,
            })
            .eq('id', targetMember.account_id)
            .eq('business_id', businessId);
        } else if (memberUpdates.status === 'active') {
          await admin
            .from('users')
            .update({
              status: 'active',
              deactivated_at: null,
              deactivated_by: null,
            })
            .eq('id', targetMember.account_id)
            .eq('business_id', businessId);
        }
        if (memberUpdates.name) {
          await admin
            .from('users')
            .update({ name: memberUpdates.name })
            .eq('id', targetMember.account_id)
            .eq('business_id', businessId);
        }

        return ok(data);
      }

      if (req.method === 'PATCH' && path.match(/^\/users\/[^/]+\/status$/)) {
        const accountId = decodeURIComponent(path.split('/')[2]);
        const body = await req.json().catch(() => ({}));
        const nextStatus = String(body.status || '');
        if (!['active', 'inactive'].includes(nextStatus)) {
          return errResp('Status must be active or inactive.', 400);
        }

        const { data: targetMember, error: findErr } = await admin
          .from('members')
          .select('id, role_id, account:users(id, role, status, token_version)')
          .eq('business_id', businessId)
          .eq('account_id', accountId)
          .maybeSingle();
        if (
          findErr ||
          !targetMember ||
          targetMember.role_id === 'ROLE-ADMIN' ||
          targetMember.account?.role !== 'team'
        ) {
          return errResp('Team member not found.', 404);
        }

        await admin
          .from('members')
          .update({ status: nextStatus })
          .eq('business_id', businessId)
          .eq('account_id', accountId);

        const userUpdates: Record<string, unknown> = { status: nextStatus };
        if (nextStatus === 'inactive') {
          userUpdates.deactivated_at = new Date().toISOString();
          userUpdates.deactivated_by = auth.user.id;
          userUpdates.token_version = (targetMember.account?.token_version ?? 0) + 1;
        } else {
          userUpdates.deactivated_at = null;
          userUpdates.deactivated_by = null;
        }

        const { data, error } = await admin
          .from('users')
          .update(userUpdates)
          .eq('business_id', businessId)
          .eq('id', accountId)
          .select('id, name, email, status')
          .single();
        if (error) {
          console.error('[admin] update user status error:', error);
          return errResp('Unable to update member status.', 400);
        }
        return ok(data);
      }

      if (req.method === 'DELETE' && path.match(/^\/users\/[^/]+$/)) {
        const id = decodeURIComponent(path.replace('/users/', ''));

        const { data: targetMember, error: findErr } = await admin
          .from('members')
          .select('id, account_id, role_id, account:users(id, role, token_version)')
          .eq('business_id', businessId)
          .eq('id', id)
          .maybeSingle();
        if (
          findErr ||
          !targetMember ||
          targetMember.role_id === 'ROLE-ADMIN' ||
          targetMember.account?.role !== 'team'
        ) {
          return errResp('Team member not found.', 404);
        }

        const { error: userErr } = await admin
          .from('users')
          .update({
            status: 'inactive',
            deactivated_at: new Date().toISOString(),
            deactivated_by: auth.user.id,
            token_version: (targetMember.account?.token_version ?? 0) + 1,
          })
          .eq('id', targetMember.account_id)
          .eq('business_id', businessId);
        if (userErr) {
          console.error('[admin] deactivate user on delete error:', userErr);
          return errResp('Unable to remove team member.', 400);
        }

        const { error } = await admin
          .from('members')
          .delete()
          .eq('business_id', businessId)
          .eq('id', id);
        if (error) {
          console.error('[admin] delete member error:', error);
          return errResp('Unable to remove team member.', 400);
        }
        return ok({ deleted: true, id });
      }

      if (req.method === 'GET' && path === '/users/roles/all') {
        const { data, error } = await admin
          .from('roles')
          .select('*')
          .eq('business_id', businessId)
          .order('name');
        if (error) {
          console.error('[admin] list roles error:', error);
          return errResp('Unable to load roles.', 500);
        }
        return ok(data || []);
      }

      if (req.method === 'POST' && path === '/users/roles') {
        const body = await req.json().catch(() => ({}));
        const roleId = String(body.roleId || `ROLE-${Date.now().toString().slice(-4)}`).trim();
        if (roleId === 'ROLE-ADMIN') {
          return errResp('Cannot modify the Business Admin role.', 403);
        }
        const permissions = Array.isArray(body.permissions) ? body.permissions : [];
        if (permissions.includes('manage_users')) {
          return errResp('Cannot assign manage_users permission to a non-admin role.', 400);
        }

        const { data, error } = await admin
          .from('roles')
          .upsert(
            {
              business_id: businessId,
              role_id: roleId,
              name: String(body.name || 'Custom Role').trim(),
              permissions,
            },
            { onConflict: 'business_id,role_id' },
          )
          .select('*')
          .single();
        if (error) {
          console.error('[admin] save role error:', error);
          return errResp('Unable to save role.', 400);
        }
        return ok(data, 201);
      }

      if (req.method === 'PATCH' && path.match(/^\/users\/roles\/[^/]+\/permissions$/)) {
        const roleId = decodeURIComponent(path.split('/')[3]);
        if (roleId === 'ROLE-ADMIN') {
          return errResp('Cannot modify the Business Admin role.', 403);
        }
        const body = await req.json().catch(() => ({}));
        if (!Array.isArray(body.permissions)) {
          return errResp('permissions must be an array.', 400);
        }
        if (body.permissions.includes('manage_users')) {
          return errResp('Cannot assign manage_users permission to a non-admin role.', 400);
        }

        const { data, error } = await admin
          .from('roles')
          .update({ permissions: body.permissions })
          .eq('business_id', businessId)
          .eq('role_id', roleId)
          .select('*')
          .single();
        if (error) {
          console.error('[admin] update role permissions error:', error);
          return errResp('Unable to update role permissions.', 400);
        }
        return ok(data);
      }
    }

    // --- PLATFORM SUPER ADMIN ---
    if (path.startsWith('/platform')) {
      const platformDeny = requirePlatformRole(auth, 'super_admin', req);
      if (platformDeny) return platformDeny;

      // Overview
      if (req.method === 'GET' && path === '/platform/overview') {
        const [{ data: bizList }, { data: adminList }, { data: teamList }] = await Promise.all([
          admin.from('businesses').select('id, status, created_at'),
          admin.from('users').select('id, status').eq('role', 'owner').neq('platform_role', 'super_admin'),
          admin.from('users').select('id, status').eq('role', 'team'),
        ]);
        const businesses = bizList || [];
        const admins = adminList || [];
        const team = teamList || [];
        const monthStart = new Date();
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);

        return ok({
          businesses: {
            total: businesses.length,
            active: businesses.filter((b: any) => (b.status || 'active') === 'active').length,
            suspended: businesses.filter((b: any) => b.status === 'suspended').length,
            deactivated: businesses.filter((b: any) => b.status === 'deactivated').length,
            createdThisMonth: businesses.filter(
              (b: any) => b.created_at && new Date(b.created_at) >= monthStart,
            ).length,
          },
          businessAdmins: {
            total: admins.length,
            active: admins.filter((a: any) => (a.status || 'active') === 'active').length,
            inactive: admins.filter((a: any) => (a.status || 'active') !== 'active').length,
          },
          salespeople: {
            total: team.length,
            active: team.filter((t: any) => (t.status || 'active') === 'active').length,
            pending: team.filter((t: any) => t.status === 'pending').length,
            inactive: team.filter((t: any) => t.status === 'inactive' || t.status === 'disabled').length,
          },
        });
      }

      // List Businesses
      if (req.method === 'GET' && path === '/platform/businesses') {
        const page = Math.max(1, Number(url.searchParams.get('page') || 1));
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 20)));
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const status = url.searchParams.get('status') || '';
        const industry = url.searchParams.get('industry') || '';

        const [{ data: bizRows, error }, { data: ownerRows }] = await Promise.all([
          admin.from('businesses').select('*').order('created_at', { ascending: false }),
          admin.from('users').select('id, name, email, status, business_id').eq('role', 'owner'),
        ]);
        if (error) {
          console.error('[admin] list businesses error:', error);
          return errResp('Unable to load businesses.', 500);
        }

        const ownerByBiz = new Map<string, any>();
        for (const o of ownerRows || []) {
          if (o.business_id) ownerByBiz.set(o.business_id, o);
        }

        let items = (bizRows || []).map((b: any) => {
          const owner = ownerByBiz.get(b.id);
          return {
            id: b.id,
            name: b.name,
            industry: b.industry,
            businessType: b.business_type,
            status: b.status || 'active',
            email: b.email || null,
            phone: b.phone || null,
            city: b.city || null,
            state: b.state || null,
            country: b.country || null,
            createdAt: b.created_at,
            businessAdmin: owner
              ? { id: owner.id, name: owner.name, email: owner.email, status: owner.status || 'active' }
              : null,
          };
        });

        if (q) {
          items = items.filter(
            (b: any) =>
              b.name?.toLowerCase().includes(q) ||
              b.email?.toLowerCase().includes(q) ||
              b.businessAdmin?.email?.toLowerCase().includes(q),
          );
        }
        if (status) items = items.filter((b: any) => b.status === status);
        if (industry) items = items.filter((b: any) => b.industry === industry);

        const total = items.length;
        const start = (page - 1) * limit;
        return ok({
          items: items.slice(start, start + limit),
          meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
        });
      }

      // Create Business
      if (req.method === 'POST' && path === '/platform/businesses') {
        const body = await req.json().catch(() => ({}));
        const name = String(body.name || '').trim();
        const industry = String(body.industry || 'other').trim();
        const businessType = String(body.businessType || 'retail').trim();
        const adminEmail = String(body.adminEmail || '').trim().toLowerCase();
        const adminName = String(body.adminName || '').trim() || 'Business Admin';
        if (!name || !adminEmail || !isValidEmail(adminEmail)) {
          return errResp('Business name and a valid adminEmail are required.', 400);
        }

        const tempPassword = body.adminPassword
          ? String(body.adminPassword)
          : generateTempPassword(16);
        const passwordHash = await bcrypt.hash(tempPassword, 10);

        const { data: owner, error: ownerErr } = await admin
          .from('users')
          .insert({
            name: adminName,
            email: adminEmail,
            password: passwordHash,
            role: 'owner',
            platform_role: 'user',
            status: 'active',
            must_change_password: true,
          })
          .select('*')
          .single();
        if (ownerErr || !owner) {
          console.error('[admin] create business owner error:', ownerErr);
          return errResp('Unable to create business administrator account.', 400);
        }

        const { data: biz, error: bizErr } = await admin
          .from('businesses')
          .insert({
            name,
            industry,
            business_type: businessType,
            owner_id: owner.id,
            phone: body.phone || '',
            email: body.email || adminEmail,
            address: body.address || '',
            city: body.city || '',
            state: body.state || '',
            country: body.country || 'India',
            currency: body.currency || 'INR',
            status: 'active',
          })
          .select('*')
          .single();
        if (bizErr || !biz) {
          console.error('[admin] create business error:', bizErr);
          await admin.from('users').delete().eq('id', owner.id);
          return errResp('Unable to create business.', 400);
        }

        await admin.from('users').update({ business_id: biz.id }).eq('id', owner.id);
        await admin.from('roles').insert({
          business_id: biz.id,
          role_id: 'ROLE-ADMIN',
          name: 'Admin',
          permissions: [...DEFAULT_PERMISSIONS],
        });
        await admin.from('members').insert({
          business_id: biz.id,
          account_id: owner.id,
          name: owner.name,
          email: owner.email,
          role_id: 'ROLE-ADMIN',
          status: 'active',
        });

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'business.created',
          targetType: 'business',
          targetId: biz.id,
          businessId: biz.id,
          metadata: { name: biz.name, industry: biz.industry, businessType: biz.business_type, adminEmail: owner.email },
        });

        return ok(
          {
            business: {
              id: biz.id,
              name: biz.name,
              industry: biz.industry,
              businessType: biz.business_type,
              status: 'active',
            },
            businessAdmin: {
              id: owner.id,
              name: owner.name,
              email: owner.email,
              status: 'active',
            },
            temporaryPassword: tempPassword,
          },
          201,
        );
      }

      // Update Business Status
      if (req.method === 'PATCH' && path.match(/^\/platform\/businesses\/[^/]+\/status$/)) {
        const id = decodeURIComponent(path.split('/')[3]);
        const body = await req.json().catch(() => ({}));
        const nextStatus = String(body.status || '');
        if (!['active', 'suspended', 'deactivated'].includes(nextStatus)) {
          return errResp('Invalid business status.', 400);
        }

        const { data, error } = await admin
          .from('businesses')
          .update({ status: nextStatus })
          .eq('id', id)
          .select('*')
          .single();
        if (error || !data) {
          console.error('[admin] update business status error:', error);
          return errResp('Unable to update business status.', 400);
        }

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'business.status_changed',
          targetType: 'business',
          targetId: id,
          businessId: id,
          metadata: { status: nextStatus },
        });

        return ok({ business: data });
      }

      // List Business Admins
      if (req.method === 'GET' && path === '/platform/business-admins') {
        const page = Math.max(1, Number(url.searchParams.get('page') || 1));
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 20)));
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const status = url.searchParams.get('status') || '';
        const industry = url.searchParams.get('industry') || '';

        const [{ data: users, error }, { data: bizRows }] = await Promise.all([
          admin
            .from('users')
            .select('id, name, email, role, status, business_id, created_at')
            .eq('role', 'owner')
            .neq('platform_role', 'super_admin')
            .order('created_at', { ascending: false }),
          admin.from('businesses').select('id, name, industry, status'),
        ]);
        if (error) {
          console.error('[admin] list business admins error:', error);
          return errResp('Unable to load business administrators.', 500);
        }

        const bizMap = new Map<string, any>((bizRows || []).map((b: any) => [b.id, b]));
        let items = (users || []).map((u: any) => {
          const b = u.business_id ? bizMap.get(u.business_id) : null;
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            status: u.status || 'active',
            createdAt: u.created_at,
            business: b
              ? { id: b.id, name: b.name, industry: b.industry, status: b.status || 'active' }
              : null,
          };
        });

        if (q) {
          items = items.filter(
            (a: any) =>
              a.name?.toLowerCase().includes(q) ||
              a.email?.toLowerCase().includes(q) ||
              a.business?.name?.toLowerCase().includes(q),
          );
        }
        if (status) items = items.filter((a: any) => a.status === status);
        if (industry) items = items.filter((a: any) => a.business?.industry === industry);

        const total = items.length;
        const start = (page - 1) * limit;
        return ok({
          items: items.slice(start, start + limit),
          meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
        });
      }

      // Update Business Admin Status
      if (req.method === 'PATCH' && path.match(/^\/platform\/business-admins\/[^/]+\/status$/)) {
        const id = decodeURIComponent(path.split('/')[3]);
        const body = await req.json().catch(() => ({}));
        const nextStatus = String(body.status || '');
        if (!['active', 'inactive', 'suspended'].includes(nextStatus)) {
          return errResp('Invalid status.', 400);
        }

        const { data: existing } = await admin
          .from('users')
          .select('id, token_version, business_id, platform_role')
          .eq('id', id)
          .maybeSingle();
        if (!existing || existing.platform_role === 'super_admin') {
          return errResp('Business administrator not found.', 404);
        }

        const updates: Record<string, unknown> = { status: nextStatus };
        if (nextStatus !== 'active') {
          updates.token_version = (existing.token_version ?? 0) + 1;
        }

        const { data, error } = await admin
          .from('users')
          .update(updates)
          .eq('id', id)
          .select('id, name, email, status')
          .single();
        if (error || !data) {
          console.error('[admin] update business admin status error:', error);
          return errResp('Unable to update business administrator status.', 400);
        }

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'business_admin.status_changed',
          targetType: 'user',
          targetId: id,
          businessId: existing.business_id || null,
          metadata: { status: nextStatus },
        });

        return ok({ businessAdmin: data });
      }

      // Plans
      if (req.method === 'GET' && path === '/platform/plans') {
        const [{ data: planRows, error }, { data: subRows }] = await Promise.all([
          admin.from('subscription_plans').select('*').order('monthly_price'),
          admin.from('business_subscriptions').select('plan_id'),
        ]);
        if (error) {
          console.error('[admin] list plans error:', error);
          return errResp('Unable to load subscription plans.', 500);
        }
        const counts = new Map<string, number>();
        for (const s of subRows || []) counts.set(s.plan_id, (counts.get(s.plan_id) || 0) + 1);
        return ok({
          plans: (planRows || []).map((p: any) => mapPlanRow(p, counts.get(p.id) || 0)),
          featureCatalog: PLATFORM_FEATURE_CATALOG,
        });
      }

      if (req.method === 'POST' && path === '/platform/plans') {
        const body = await req.json().catch(() => ({}));
        const slug = String(body.slug || body.name || 'plan')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
        const { data, error } = await admin
          .from('subscription_plans')
          .insert({
            name: body.name,
            slug,
            description: body.description || '',
            monthly_price: Number(body.monthlyPrice ?? 0),
            yearly_price: Number(body.yearlyPrice ?? 0),
            currency: body.currency || 'INR',
            max_users: Number(body.maxUsers ?? 5),
            max_products: Number(body.maxProducts ?? 500),
            features: sanitizeFeatures(body.features),
            highlights: sanitizeHighlights(body.highlights),
            is_popular: Boolean(body.isPopular),
            is_active: body.isActive !== false,
          })
          .select('*')
          .single();
        if (error || !data) {
          console.error('[admin] create plan error:', error);
          return errResp('Unable to create subscription plan.', 400);
        }

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'plan.created',
          targetType: 'subscription_plan',
          targetId: data.id,
          metadata: { name: data.name, slug: data.slug },
        });

        return ok(mapPlanRow(data), 201);
      }

      if (req.method === 'PUT' && path.match(/^\/platform\/plans\/[^/]+$/)) {
        const id = decodeURIComponent(path.split('/')[3]);
        const body = await req.json().catch(() => ({}));
        const { data, error } = await admin
          .from('subscription_plans')
          .update({
            ...(body.name !== undefined ? { name: body.name } : {}),
            ...(body.description !== undefined ? { description: body.description } : {}),
            ...(body.monthlyPrice !== undefined ? { monthly_price: Number(body.monthlyPrice) } : {}),
            ...(body.yearlyPrice !== undefined ? { yearly_price: Number(body.yearlyPrice) } : {}),
            ...(body.currency !== undefined ? { currency: body.currency } : {}),
            ...(body.maxUsers !== undefined ? { max_users: Number(body.maxUsers) } : {}),
            ...(body.maxProducts !== undefined ? { max_products: Number(body.maxProducts) } : {}),
            ...(body.features !== undefined ? { features: sanitizeFeatures(body.features) } : {}),
            ...(body.highlights !== undefined ? { highlights: sanitizeHighlights(body.highlights) } : {}),
            ...(body.isPopular !== undefined ? { is_popular: Boolean(body.isPopular) } : {}),
            ...(body.isActive !== undefined ? { is_active: Boolean(body.isActive) } : {}),
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error || !data) {
          console.error('[admin] update plan error:', error);
          return errResp('Unable to update subscription plan.', 400);
        }

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'plan.updated',
          targetType: 'subscription_plan',
          targetId: id,
          metadata: { name: data.name },
        });

        return ok(mapPlanRow(data));
      }

      if (req.method === 'DELETE' && path.match(/^\/platform\/plans\/[^/]+$/)) {
        const id = decodeURIComponent(path.split('/')[3]);
        const { error } = await admin.from('subscription_plans').delete().eq('id', id);
        if (error) {
          console.error('[admin] delete plan error:', error);
          return errResp('Unable to delete subscription plan.', 400);
        }

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'plan.deleted',
          targetType: 'subscription_plan',
          targetId: id,
        });

        return ok({ id, deleted: true });
      }

      if (req.method === 'PUT' && path.match(/^\/platform\/plans\/[^/]+\/features$/)) {
        const id = decodeURIComponent(path.split('/')[3]);
        const body = await req.json().catch(() => ({}));
        const nextFeatures = sanitizeFeatures(body.features);
        const { data, error } = await admin
          .from('subscription_plans')
          .update({ features: nextFeatures })
          .eq('id', id)
          .select('*')
          .single();
        if (error || !data) {
          console.error('[admin] update plan features error:', error);
          return errResp('Unable to update plan features.', 400);
        }

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'plan.features_updated',
          targetType: 'subscription_plan',
          targetId: id,
          metadata: { features: nextFeatures },
        });

        return ok(mapPlanRow(data));
      }

      // Business Subscriptions
      if (req.method === 'GET' && path === '/platform/subscriptions') {
        const page = Math.max(1, Number(url.searchParams.get('page') || 1));
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 20)));
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const status = url.searchParams.get('status') || '';
        const planId = url.searchParams.get('planId') || '';

        const [{ data: bizRows, error }, { data: ownerRows }, { data: subRows }, { data: planRows }] =
          await Promise.all([
            admin.from('businesses').select('*').order('created_at', { ascending: false }),
            admin.from('users').select('id, name, email, business_id').eq('role', 'owner'),
            admin.from('business_subscriptions').select('*'),
            admin.from('subscription_plans').select('*'),
          ]);
        if (error) {
          console.error('[admin] list subscriptions error:', error);
          return errResp('Unable to load business subscriptions.', 500);
        }

        const ownerByBiz = new Map<string, any>();
        for (const o of ownerRows || []) if (o.business_id) ownerByBiz.set(o.business_id, o);
        const subByBiz = new Map<string, any>((subRows || []).map((s: any) => [s.business_id, s]));
        const planMap = new Map<string, any>((planRows || []).map((p: any) => [p.id, p]));

        let items = (bizRows || []).map((b: any) => {
          const owner = ownerByBiz.get(b.id);
          const sub = subByBiz.get(b.id);
          const plan = sub ? planMap.get(sub.plan_id) : null;
          return {
            businessId: b.id,
            businessName: b.name,
            industry: b.industry,
            businessStatus: b.status || 'active',
            businessEmail: b.email || null,
            owner: owner ? { id: owner.id, name: owner.name, email: owner.email } : null,
            subscription:
              sub && plan
                ? {
                    id: sub.id,
                    status: sub.status,
                    billingCycle: sub.billing_cycle,
                    startsAt: sub.starts_at,
                    endsAt: sub.ends_at,
                    notes: sub.notes || '',
                    updatedAt: sub.updated_at,
                    plan: {
                      id: plan.id,
                      name: plan.name,
                      slug: plan.slug,
                      monthlyPrice: Number(plan.monthly_price ?? 0),
                      yearlyPrice: Number(plan.yearly_price ?? 0),
                      currency: plan.currency || 'INR',
                    },
                  }
                : null,
          };
        });

        if (q) {
          items = items.filter(
            (it: any) =>
              it.businessName?.toLowerCase().includes(q) ||
              it.businessEmail?.toLowerCase().includes(q) ||
              it.owner?.name?.toLowerCase().includes(q) ||
              it.owner?.email?.toLowerCase().includes(q),
          );
        }
        if (status === 'unassigned') {
          items = items.filter((it: any) => !it.subscription);
        } else if (status) {
          items = items.filter((it: any) => it.subscription?.status === status);
        }
        if (planId) {
          items = items.filter((it: any) => it.subscription?.plan?.id === planId);
        }

        const total = items.length;
        const start = (page - 1) * limit;
        return ok({
          items: items.slice(start, start + limit),
          meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
        });
      }

      if (req.method === 'PUT' && path.match(/^\/platform\/subscriptions\/[^/]+$/)) {
        const bizId = decodeURIComponent(path.split('/')[3]);
        const body = await req.json().catch(() => ({}));
        const { data, error } = await admin
          .from('business_subscriptions')
          .upsert(
            {
              business_id: bizId,
              plan_id: body.planId,
              status: body.status || 'active',
              billing_cycle: body.billingCycle || 'monthly',
              ends_at: body.endsAt || null,
              notes: body.notes || '',
            },
            { onConflict: 'business_id' },
          )
          .select('*')
          .single();
        if (error || !data) {
          console.error('[admin] update subscription error:', error);
          return errResp('Unable to update business subscription.', 400);
        }

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'subscription.updated',
          targetType: 'business_subscription',
          targetId: data.id,
          businessId: bizId,
          metadata: { planId: data.plan_id, status: data.status, billingCycle: data.billing_cycle },
        });

        return ok(data);
      }

      // Settings
      if (req.method === 'GET' && path === '/platform/settings') {
        const { data } = await admin
          .from('platform_settings')
          .select('*')
          .eq('id', 'default')
          .maybeSingle();
        return ok({
          profile: { id: auth.user.id, name: auth.user.name || '', email: auth.user.email },
          settings: {
            platformName: data?.platform_name || 'StockRoom',
            supportEmail: data?.support_email || 'info@aflix.co.in',
            defaultCurrency: data?.default_currency || 'INR',
            defaultTrialDays: Number(data?.default_trial_days ?? 14),
            allowSelfSignup: Boolean(data?.allow_self_signup),
            maintenanceMode: Boolean(data?.maintenance_mode),
            updatedAt: data?.updated_at || null,
          },
        });
      }

      if (req.method === 'PATCH' && path === '/platform/settings') {
        const body = await req.json().catch(() => ({}));
        if (body.profile?.name !== undefined) {
          await admin
            .from('users')
            .update({ name: String(body.profile.name).trim() })
            .eq('id', auth.user.id);
        }
        if (body.settings) {
          await admin.from('platform_settings').upsert(
            {
              id: 'default',
              platform_name: body.settings.platformName || 'StockRoom',
              support_email: body.settings.supportEmail || 'info@aflix.co.in',
              default_currency: body.settings.defaultCurrency || 'INR',
              default_trial_days: Number(body.settings.defaultTrialDays ?? 14),
              allow_self_signup: Boolean(body.settings.allowSelfSignup),
              maintenance_mode: Boolean(body.settings.maintenanceMode),
            },
            { onConflict: 'id' },
          );
        }
        const { data: updatedUser } = await admin
          .from('users')
          .select('id, name, email')
          .eq('id', auth.user.id)
          .single();
        const { data: updatedSettings } = await admin
          .from('platform_settings')
          .select('*')
          .eq('id', 'default')
          .maybeSingle();

        await writePlatformAuditEvent(admin, req, auth, {
          action: 'platform.settings_updated',
          targetType: 'platform_settings',
          targetId: 'default',
          metadata: {
            profileUpdated: body.profile?.name !== undefined,
            settingsUpdated: Boolean(body.settings),
          },
        });

        return ok({
          profile: {
            id: updatedUser?.id || auth.user.id,
            name: updatedUser?.name || '',
            email: updatedUser?.email || auth.user.email,
          },
          settings: {
            platformName: updatedSettings?.platform_name || 'StockRoom',
            supportEmail: updatedSettings?.support_email || 'info@aflix.co.in',
            defaultCurrency: updatedSettings?.default_currency || 'INR',
            defaultTrialDays: Number(updatedSettings?.default_trial_days ?? 14),
            allowSelfSignup: Boolean(updatedSettings?.allow_self_signup),
            maintenanceMode: Boolean(updatedSettings?.maintenance_mode),
            updatedAt: updatedSettings?.updated_at || null,
          },
        });
      }

      if (req.method === 'GET' && path === '/platform/audit-logs') {
        const { data, error } = await admin
          .from('platform_audit_events')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);
        if (error) {
          console.error('[admin] audit logs query error:', error);
          return errResp('Unable to load audit logs.', 500);
        }
        return ok({
          items: data || [],
          meta: { page: 1, limit: 100, total: (data || []).length, pages: 1 },
        });
      }

      // Demo Leads
      if (req.method === 'GET' && path === '/platform/leads') {
        const page = Math.max(1, Number(url.searchParams.get('page') || 1));
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 20)));
        const q = String(url.searchParams.get('q') || '').trim();
        const status = String(url.searchParams.get('status') || '').trim();

        let query = admin
          .from('demo_leads')
          .select('id, email, source, status, notes, created_at, updated_at', { count: 'exact' })
          .order('created_at', { ascending: false });

        if (status) {
          query = query.eq('status', status);
        }
        if (q) {
          const safe = q.replace(/[%_]/g, '\\$&');
          query = query.or(`email.ilike.%${safe}%,source.ilike.%${safe}%,notes.ilike.%${safe}%`);
        }

        const from = (page - 1) * limit;
        const to = from + limit - 1;
        const { data, count, error } = await query.range(from, to);
        if (error) {
          console.error('[admin] list leads error:', error);
          return errResp('Unable to load demo leads.', 500);
        }

        const total = count ?? (data || []).length;
        return ok({
          items: (data || []).map((row: any) => ({
            id: row.id,
            email: row.email,
            source: row.source || 'cta_banner',
            status: row.status || 'new',
            notes: row.notes || null,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          })),
          meta: {
            page,
            limit,
            total,
            pages: Math.max(1, Math.ceil(total / limit)),
          },
        });
      }

      if (req.method === 'PATCH' && path.startsWith('/platform/leads/')) {
        const leadId = decodeURIComponent(path.slice('/platform/leads/'.length)).split('/')[0];
        if (!leadId) return errResp('Lead ID is required.', 400);
        const body = await req.json().catch(() => ({}));
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (body.status !== undefined) {
          const nextStatus = String(body.status);
          if (!['new', 'contacted', 'qualified', 'converted', 'archived'].includes(nextStatus)) {
            return errResp('Invalid lead status.', 400);
          }
          updates.status = nextStatus;
        }
        if (body.notes !== undefined) {
          updates.notes = body.notes ? String(body.notes).slice(0, 2000) : null;
        }
        const { data, error } = await admin
          .from('demo_leads')
          .update(updates)
          .eq('id', leadId)
          .select('id, email, source, status, notes, created_at, updated_at')
          .single();
        if (error || !data) {
          console.error('[admin] update lead error:', error);
          return errResp('Unable to update demo lead.', 400);
        }
        return ok({
          lead: {
            id: data.id,
            email: data.email,
            source: data.source || 'cta_banner',
            status: data.status || 'new',
            notes: data.notes || null,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          },
        });
      }

      if (req.method === 'DELETE' && path.startsWith('/platform/leads/')) {
        const leadId = decodeURIComponent(path.slice('/platform/leads/'.length)).split('/')[0];
        if (!leadId) return errResp('Lead ID is required.', 400);
        const { error } = await admin.from('demo_leads').delete().eq('id', leadId);
        if (error) {
          console.error('[admin] delete lead error:', error);
          return errResp('Unable to delete demo lead.', 400);
        }
        return ok({ id: leadId, deleted: true });
      }
    }

    return errResp(`Unhandled admin route: ${req.method} ${path}`, 404);
  } catch (err) {
    console.error('[admin edge function error]', err);
    return errResp('Internal server error', 500);
  }
});
