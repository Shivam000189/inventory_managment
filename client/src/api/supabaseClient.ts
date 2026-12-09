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
