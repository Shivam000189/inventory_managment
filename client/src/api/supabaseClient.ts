import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
export const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '');
export const isSupabaseDirectEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const TOKEN_STORAGE_KEY = 'stockroom_access_token';
const BUSINESS_STORAGE_KEY = 'stockroom_business_id';

export function getStoredAccessToken(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function setStoredSessionTokens(token: string | null, businessId?: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    if (businessId) {
      localStorage.setItem(BUSINESS_STORAGE_KEY, businessId);
    } else if (businessId === null) {
      localStorage.removeItem(BUSINESS_STORAGE_KEY);
    }
  } catch {
    /* ignore storage errors */
  }
}

export function getStoredBusinessId(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(BUSINESS_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export const supabase: SupabaseClient | null = isSupabaseDirectEnabled
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: (input, init = {}) => {
          const headers = new Headers(init.headers);
          const token = getStoredAccessToken();
          if (token) {
            headers.set('Authorization', `Bearer ${token}`);
          }
          return fetch(input, { ...init, headers });
        },
      },
    })
  : null;

const toCamel = (key: string) => key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const toSnake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

export function mapRowToCamel(row: Record<string, any> | null): any {
  if (!row || typeof row !== 'object') return row;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    out[toCamel(k)] = v;
  }
  if (out.id && !out._id) out._id = out.id;
  return out;
}

export function mapPayloadToSnake(payload: Record<string, any> | undefined, businessId?: string | null): Record<string, any> {
  const out: Record<string, any> = {};
  if (payload && typeof payload === 'object') {
    for (const [k, v] of Object.entries(payload)) {
      if (k === 'id' || k === '_id' || k === 'businessId' || v === undefined) continue;
      out[toSnake(k)] = v;
    }
  }
  if (businessId) out.business_id = businessId;
  return out;
}

export async function handleDirectPostgrestRequest(
  path: string,
  method: string,
  body?: any,
): Promise<{ handled: boolean; data?: any; error?: { message: string; status: number } }> {
  if (!supabase) return { handled: false };
  const businessId = getStoredBusinessId();

  // /businesses/me
  if (path === '/businesses/me') {
    if (!businessId) return { handled: true, error: { message: 'No active business', status: 403 } };
    if (method === 'GET') {
      const { data, error } = await supabase.from('businesses').select('*').eq('id', businessId).single();
      if (error) return { handled: true, error: { message: error.message, status: 400 } };
      return { handled: true, data: mapRowToCamel(data) };
    }
    if (method === 'PATCH' || method === 'PUT') {
      const update = mapPayloadToSnake(body);
      const { data, error } = await supabase.from('businesses').update(update).eq('id', businessId).select('*').single();
      if (error) return { handled: true, error: { message: error.message, status: 400 } };
      return { handled: true, data: mapRowToCamel(data) };
    }
  }

  // /notifications
  if (path === '/notifications' && method === 'GET') {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: (data || []).map(mapRowToCamel) };
  }
  if (path === '/notifications/read-all' && method === 'PATCH') {
    const { error } = await supabase.from('notifications').update({ is_read: true }).eq('business_id', businessId);
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: { ok: true } };
  }
  if (path.match(/^\/notifications\/[^/]+\/read$/) && method === 'PATCH') {
    const id = path.split('/')[2];
    const { data, error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id).select('*').single();
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: mapRowToCamel(data) };
  }
  if (path.match(/^\/notifications\/[^/]+$/) && method === 'DELETE') {
    const id = path.split('/')[2];
    const { error } = await supabase.from('notifications').delete().eq('id', id);
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: { ok: true } };
  }

  // Generic CRUD tables: products, suppliers, customers, prescriptions
  const crudTables = ['products', 'suppliers', 'customers', 'prescriptions'];
  const segments = path.split('/').filter(Boolean);
  const resource = segments[0];
  if (!crudTables.includes(resource)) {
    return { handled: false };
  }

  const id = segments[1];
  const action = segments[2];

  if (method === 'GET' && !id) {
    const { data, error } = await supabase.from(resource).select('*').order('created_at', { ascending: false });
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: (data || []).map(mapRowToCamel) };
  }

  if (method === 'GET' && id) {
    const { data, error } = await supabase.from(resource).select('*').eq('id', id).single();
    if (error) return { handled: true, error: { message: error.message, status: 404 } };
    return { handled: true, data: mapRowToCamel(data) };
  }

  if (method === 'POST' && !id) {
    const row = mapPayloadToSnake(body, businessId);
    const { data, error } = await supabase.from(resource).insert(row).select('*').single();
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: mapRowToCamel(data) };
  }

  if ((method === 'PUT' || method === 'PATCH') && id && !action) {
    const row = mapPayloadToSnake(body);
    const { data, error } = await supabase.from(resource).update(row).eq('id', id).select('*').single();
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: mapRowToCamel(data) };
  }

  if (method === 'PATCH' && id && action === 'archive') {
    const { data, error } = await supabase.from(resource).update({ is_active: false }).eq('id', id).select('*').single();
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: mapRowToCamel(data) };
  }

  if (method === 'DELETE' && id) {
    const { error } = await supabase.from(resource).delete().eq('id', id);
    if (error) return { handled: true, error: { message: error.message, status: 400 } };
    return { handled: true, data: { deleted: true, id } };
  }

  return { handled: false };
}
