import bcrypt from 'npm:bcryptjs@3.0.3';
import { handleCors, jsonOk, jsonError } from '../_shared/cors.ts';
import { getSupabaseAdmin, authenticateRequest } from '../_shared/auth.ts';

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequest(req);
  if (!auth) return jsonError('Unauthorized', 401);

  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/admin/, '').replace(/^\/admin/, '') || '/';
  const admin = getSupabaseAdmin();
  const businessId = auth.user.business_id;
  const isSuperAdmin = auth.user.platform_role === 'super_admin';

  try {
    // --- TEAM / USERS ---
    if (path.startsWith('/users')) {
      if (!businessId) return jsonError('No active business workspace.', 403);

      if (req.method === 'GET' && path === '/users') {
        const { data, error } = await admin
          .from('members')
          .select('*, account:users(id, name, email, role, status, created_at)')
          .eq('business_id', businessId)
          .order('created_at', { ascending: false });
        if (error) return jsonError(error.message, 500);
        return jsonOk(
          (data || []).map((m: any) => ({
            id: m.id,
            accountId: m.account_id,
            name: m.account?.name || m.name || '',
            email: m.account?.email || m.email || '',
            role: m.account?.role || 'team',
            roleId: m.role_id,
            status: m.status,
            createdAt: m.created_at,
          }))
        );
      }

      if (req.method === 'POST' && path === '/users') {
        const body = await req.json().catch(() => ({}));
        const email = String(body.email || '').toLowerCase().trim();
        const password = String(body.password || 'StaffPass@123!');
        if (!email) return jsonError('Email is required.', 400);

        const hash = await bcrypt.hash(password, 10);
        const { data: userRow, error: userErr } = await admin
          .from('users')
          .insert({
            name: String(body.name || '').trim(),
            email,
            password: hash,
            role: 'team',
            business_id: businessId,
            status: 'active',
          })
          .select('*')
          .single();
        if (userErr) return jsonError(userErr.message, 400);

        const { data: member, error: memErr } = await admin
          .from('members')
          .insert({
            business_id: businessId,
            account_id: userRow.id,
            role_id: body.roleId || 'ROLE-STAFF',
            status: 'active',
          })
          .select('*')
          .single();
        if (memErr) return jsonError(memErr.message, 400);
        return jsonOk({ ...member, email: userRow.email, name: userRow.name }, 201);
      }

      if (req.method === 'PUT' && path.startsWith('/users/')) {
        const id = path.replace('/users/', '');
        const body = await req.json().catch(() => ({}));
        const { data, error } = await admin
          .from('members')
          .update({
            ...(body.roleId ? { role_id: body.roleId } : {}),
            ...(body.status ? { status: body.status } : {}),
          })
          .eq('business_id', businessId)
          .eq('id', id)
          .select('*')
          .single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(data);
      }

      if (req.method === 'GET' && path === '/users/roles/all') {
        const { data, error } = await admin.from('roles').select('*').eq('business_id', businessId).order('name');
        if (error) return jsonError(error.message, 500);
        return jsonOk(data || []);
      }

      if (req.method === 'POST' && path === '/users/roles') {
        const body = await req.json().catch(() => ({}));
        const roleId = body.roleId || `ROLE-${Date.now().toString().slice(-4)}`;
        const { data, error } = await admin
          .from('roles')
          .upsert({
            business_id: businessId,
            role_id: roleId,
            name: body.name || 'Custom Role',
            permissions: Array.isArray(body.permissions) ? body.permissions : [],
          }, { onConflict: 'business_id,role_id' })
          .select('*')
          .single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(data, 201);
      }

      if (req.method === 'PATCH' && path.match(/^\/users\/roles\/[^/]+\/permissions$/)) {
        const roleId = path.split('/')[3];
        const body = await req.json().catch(() => ({}));
        const { data, error } = await admin
          .from('roles')
          .update({ permissions: Array.isArray(body.permissions) ? body.permissions : [] })
          .eq('business_id', businessId)
          .eq('role_id', roleId)
          .select('*')
          .single();
        if (error) return jsonError(error.message, 400);
        return jsonOk(data);
      }
    }

    // --- PLATFORM SUPER ADMIN ---
    if (path.startsWith('/platform')) {
      if (!isSuperAdmin) return jsonError('Forbidden: Super Admin required.', 403);

      if (req.method === 'GET' && path === '/platform/overview') {
        const [{ count: totalBusinesses }, { count: activeBusinesses }, { count: totalAdmins }] = await Promise.all([
          admin.from('businesses').select('*', { count: 'exact', head: true }),
          admin.from('businesses').select('*', { count: 'exact', head: true }).eq('status', 'active'),
          admin.from('users').select('*', { count: 'exact', head: true }).eq('role', 'owner'),
        ]);
        return jsonOk({
          totalBusinesses: totalBusinesses ?? 0,
          activeBusinesses: activeBusinesses ?? 0,
          totalAdmins: totalAdmins ?? 0,
        });
      }

      if (req.method === 'GET' && path === '/platform/businesses') {
        const { data, error } = await admin
          .from('businesses')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);
        if (error) return jsonError(error.message, 500);
        return jsonOk({ items: data || [], total: (data || []).length, page: 1, pageSize: 20 });
      }

      if (req.method === 'GET' && path === '/platform/business-admins') {
        const { data, error } = await admin
          .from('users')
          .select('id, name, email, role, status, business_id, created_at')
          .eq('role', 'owner')
          .order('created_at', { ascending: false })
          .limit(100);
        if (error) return jsonError(error.message, 500);
        return jsonOk({ items: data || [], total: (data || []).length, page: 1, pageSize: 20 });
      }

      if (req.method === 'GET' && path === '/platform/plans') {
        const { data, error } = await admin.from('subscription_plans').select('*').order('price_monthly');
        if (error) return jsonError(error.message, 500);
        return jsonOk(data || []);
      }

      if (req.method === 'GET' && path === '/platform/settings') {
        const { data } = await admin.from('platform_settings').select('*').maybeSingle();
        return jsonOk(data || {});
      }

      if (req.method === 'GET' && path === '/platform/audit-logs') {
        const { data, error } = await admin
          .from('platform_audit_events')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);
        if (error) return jsonError(error.message, 500);
        return jsonOk({ items: data || [], total: (data || []).length, page: 1, pageSize: 20 });
      }
    }

    return jsonError(`Unhandled admin route: ${req.method} ${path}`, 404);
  } catch (err) {
    console.error('[admin edge function error]', err);
    return jsonError('Internal server error', 500);
  }
});
