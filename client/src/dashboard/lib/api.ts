import { request as coreRequest } from '../../api/client';
import { isSupabaseDirectEnabled } from '../../api/supabaseClient';

/**
 * Client API Layer for connecting the Frontend directly to the Inventory System Aflix Backend
 */

const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (import.meta.env.DEV) {
    if (typeof window !== 'undefined' && window.location.hostname) {
      return `${window.location.protocol}//${window.location.hostname}:4000/api`;
    }
    return 'http://localhost:4000/api';
  }
  return '/api';
};

const BASE_URL = getApiBaseUrl();

function getCsrfToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/sr_csrf=([^;]+)/);
  if (match) return decodeURIComponent(match[1]);
  return null;
}

export function clearAuthSession() {
  try {
    localStorage.removeItem('sr_token');
    localStorage.removeItem('sr_csrf');
  } catch {
    // Ignore
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  if (isSupabaseDirectEnabled) {
    const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const [pathOnly, queryStr] = cleanPath.split('?');
    const params: Record<string, string> = {};
    if (queryStr) {
      for (const [k, v] of new URLSearchParams(queryStr).entries()) {
        params[k] = v;
      }
    }
    let parsedBody: unknown = undefined;
    if (options.body !== undefined) {
      if (typeof options.body === 'string') {
        try {
          parsedBody = JSON.parse(options.body);
        } catch {
          parsedBody = options.body;
        }
      } else {
        parsedBody = options.body;
      }
    }
    return coreRequest<T>(pathOnly, {
      method: (options.method || 'GET').toUpperCase(),
      body: parsedBody,
      params: Object.keys(params).length > 0 ? params : undefined,
    });
  }

  const url = `${BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const csrf = getCsrfToken();
  if (csrf && !headers.has('x-csrf-token')) {
    headers.set('x-csrf-token', csrf);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // sends HTTP-only session cookies
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorMsg = response.status >= 500
      ? 'Server error. Please try again.'
      : data?.error?.message || data?.message || `Request failed (${response.status}).`;
    throw new Error(errorMsg);
  }

  return (data?.data ?? data) as T;
}

// 1. Auth API
export const authApi = {
  me: () => request<any>('/auth/me'),
  login: async (credentials: { email: string; password: string; role?: string }) => {
    return request<any>('/auth/login', { method: 'POST', body: JSON.stringify(credentials) });
  },
  logout: async () => {
    try {
      await request<any>('/auth/logout', { method: 'POST' });
    } finally {
      clearAuthSession();
    }
  },
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<any>('/auth/password', { method: 'PATCH', body: JSON.stringify(payload) }),
};

// 2. Business Profile API
export const businessApi = {
  get: () => request<any>('/businesses/me'),
  update: (profile: any) => request<any>('/businesses/me', { method: 'PUT', body: JSON.stringify(profile) }),
};

// 3. Products API
export const productsApi = {
  list: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/products${qs ? `?${qs}` : ''}`);
  },
  create: (product: any) => request<any>('/products', { method: 'POST', body: JSON.stringify(product) }),
  update: (id: string, product: any) => request<any>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(product) }),
  delete: (id: string) => request<any>(`/products/${id}`, { method: 'DELETE' }),
};

// 4. Inventory & Movements API
export const inventoryApi = {
  recordMovement: (movement: {
    productId: string;
    type: 'IN' | 'OUT' | 'ADJUSTMENT';
    quantity: number;
    reason?: string;
    reference?: string;
  }) => {
    const sectionMap: Record<string, string> = {
      IN: 'Stock In',
      OUT: 'Stock Out',
      ADJUSTMENT: 'Adjustments',
    };
    return request<any>('/inventory/operations', {
      method: 'POST',
      body: JSON.stringify({
        section: sectionMap[movement.type] || 'Stock In',
        productId: movement.productId,
        quantity: movement.quantity,
        reason: movement.reason || movement.reference || '',
      }),
    });
  },
  history: async (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    const res = await request<any>(`/inventory/transactions${qs ? `?${qs}` : ''}`);
    return Array.isArray(res) ? res : (res?.items || []);
  },
  transactions: async (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    const res = await request<any>(`/inventory/transactions${qs ? `?${qs}` : ''}`);
    return Array.isArray(res) ? res : (res?.items || []);
  },
  summary: () => request<any>('/reports/summary'),
};

// 5. Suppliers API
export const suppliersApi = {
  list: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/suppliers${qs ? `?${qs}` : ''}`);
  },
  create: (supplier: any) => request<any>('/suppliers', { method: 'POST', body: JSON.stringify(supplier) }),
  update: (id: string, supplier: any) => request<any>(`/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(supplier) }),
  delete: (id: string) => request<any>(`/suppliers/${id}`, { method: 'DELETE' }),
};

// 6. Customers API
export const customersApi = {
  list: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/customers${qs ? `?${qs}` : ''}`);
  },
  create: (customer: any) => request<any>('/customers', { method: 'POST', body: JSON.stringify(customer) }),
  update: (id: string, customer: any) => request<any>(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(customer) }),
  delete: (id: string) => request<any>(`/customers/${id}`, { method: 'DELETE' }),
};

// 7. Purchase Orders API
export const purchaseOrdersApi = {
  list: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/purchase-orders${qs ? `?${qs}` : ''}`);
  },
  create: (po: any) => request<any>('/purchase-orders', { method: 'POST', body: JSON.stringify(po) }),
  get: (id: string) => request<any>(`/purchase-orders/${id}`),
  update: (id: string, po: any) => request<any>(`/purchase-orders/${id}`, { method: 'PUT', body: JSON.stringify(po) }),
  updateStatus: (id: string, status: string) =>
    request<any>(`/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};

// 8. Sales Orders & Bills API
export const salesOrdersApi = {
  list: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/sales-orders${qs ? `?${qs}` : ''}`);
  },
  create: (order: any) => request<any>('/sales-orders', { method: 'POST', body: JSON.stringify(order) }),
  get: (id: string) => request<any>(`/sales-orders/${id}`),
  update: (id: string, order: any) => request<any>(`/sales-orders/${id}`, { method: 'PUT', body: JSON.stringify(order) }),
  cancel: (id: string, _reason?: string) => request<any>(`/sales-orders/${id}/cancel`, { method: 'PATCH' }),
  complete: (id: string) => request<any>(`/sales-orders/${id}/complete`, { method: 'PATCH' }),
};

export const paymentsApi = {
  list: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any[]>(`/payments${qs ? `?${qs}` : ''}`);
  },
  create: (payload: any, idempotencyKey?: string) => {
    const key =
      idempotencyKey ||
      payload?.idempotencyKey ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `pay_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    return request<any>('/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Idempotency-Key': key },
    });
  },
};

// 9. POS Terminal Checkout API
export const posApi = {
  catalog: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/pos/catalog${qs ? `?${qs}` : ''}`);
  },
  checkout: (payload: any) => request<any>('/pos/checkout', { method: 'POST', body: JSON.stringify(payload) }),
};

// 10. Reports API
export const reportsApi = {
  summary: (params: Record<string, any> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/reports/summary${qs ? `?${qs}` : ''}`);
  },
};

// 11. Team & Users API
export const usersApi = {
  listMembers: () => request<any[]>('/users'),
  invite: (payload: any) => request<any>('/users', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: any) => request<any>(`/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  setStatus: (accountId: string, status: 'active' | 'inactive') =>
    request<any>(`/users/${accountId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete: (id: string) => request<any>(`/users/${id}`, { method: 'DELETE' }),
};

// 12. Notifications API
export const notificationsApi = {
  list: () => request<any[]>('/notifications'),
  markRead: (id: string) => request<any>(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => request<any>('/notifications/read-all', { method: 'PATCH' }),
};

// 13. Product Imports (Excel & PDF)
export const productImportsApi = {
  downloadTemplate: async (industry?: string, format: 'xlsx' | 'pdf' = 'xlsx', businessName?: string) => {
    const params = new URLSearchParams();
    if (industry) params.set('industry', industry);
    if (businessName) params.set('businessName', businessName);
    params.set('format', format);
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('token') || localStorage.getItem('sr_token') : null;
    const res = await fetch(`${BASE_URL}/product-imports/template?${params.toString()}`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Failed to download template (${res.status})`);
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition');
    let filename = `product_import_template.${format}`;
    if (disposition && disposition.includes('filename=')) {
      const match = disposition.match(/filename="?([^";]+)"?/);
      if (match?.[1]) filename = match[1];
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  extract: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<{
      fileName: string;
      fileType: string;
      rows: any[];
      summary?: { total: number; valid: number; invalid: number; duplicates: number };
      mappingDebug?: any;
    }>('/product-imports/extract', {
      method: 'POST',
      body: formData,
    });
  },
  confirm: (payload: {
    fileName: string;
    fileType: string;
    supplierId?: string;
    purchaseReference?: string;
    variantMode?: boolean;
    rows: any[];
  }) =>
    request<{
      counts: { created: number; updated: number; merged: number; skipped: number };
      failures: any[];
    }>('/product-imports/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  history: () => request<any[]>('/product-imports/history'),
};
