import {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  isSupabaseDirectEnabled,
  getStoredAccessToken,
  setStoredSessionTokens,
} from "./supabaseClient";

const getApiBaseUrl = (): string => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (import.meta.env.DEV) {
    if (typeof window !== "undefined" && window.location.hostname) {
      return `${window.location.protocol}//${window.location.hostname}:4000/api`;
    }
    return "http://localhost:4000/api";
  }
  // In production, fallback to relative /api (can be overridden by VITE_API_URL)
  return "/api";
};

const API_BASE_URL = getApiBaseUrl();
const CSRF_COOKIE = "sr_csrf";

export class ApiError extends Error {
  declare status: number;
  declare payload: unknown;

  constructor(message: string, status: number, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

/**
 * The session now lives in an httpOnly cookie the browser sends automatically,
 * so there is no token for JS to read or store. The readable `sr_csrf` cookie is
 * echoed back in a header on writes to prove the request came from our app.
 */
function readCookie(name: string): string | null {
  try {
    if (typeof document === "undefined") return null;
    const prefix = `${name}=`;
    const row = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(prefix));
    if (!row) return null;
    const eqIdx = row.indexOf("=");
    if (eqIdx === -1) return null;
    return decodeURIComponent(row.slice(eqIdx + 1));
  } catch {
    return null;
  }
}

export function getCsrfToken(): string | null {
  return readCookie(CSRF_COOKIE);
}

export function hasAuthSession(): boolean {
  if (isSupabaseDirectEnabled) {
    return Boolean(getStoredAccessToken());
  }
  return Boolean(readCookie(CSRF_COOKIE));
}

export function clearSession(): void {
  window.dispatchEvent(new CustomEvent("stockroom:unauthorized"));
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
}

/**
 * Single place that talks to the backend: base URL, JSON headers, the session
 * cookie, CSRF header, consistent error handling, and unwrapping of the
 * { success, data } envelope.
 */
export async function request<T = any>(
  path: string,
  { method = "GET", body, params, headers: extraHeaders }: RequestOptions = {},
): Promise<T> {
  if (isSupabaseDirectEnabled) {
    // Skip /auth/me probe when no token is stored (e.g. public landing page)
    if (path === "/auth/me" && !getStoredAccessToken()) {
      throw new ApiError("Not authenticated", 401);
    }

    // Route to Supabase Edge Functions: /auth -> auth, /users|/platform -> admin, else -> transactions
    let fnName = "transactions";
    let fnPath = path;
    if (path.startsWith("/auth")) {
      fnName = "auth";
      fnPath = path.slice(5) || "/";
    } else if (path.startsWith("/users") || path.startsWith("/platform") || path.startsWith("/public")) {
      fnName = "admin";
    }

    const fnUrl = new URL(`${SUPABASE_URL}/functions/v1/${fnName}${fnPath}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== "") {
          fnUrl.searchParams.set(key, value as string);
        }
      }
    }

    const token = getStoredAccessToken();
    const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
    const fnHeaders: Record<string, string> = {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token || SUPABASE_ANON_KEY}`,
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(extraHeaders || {}),
    };

    let fnRes: Response;
    try {
      fnRes = await fetch(fnUrl, {
        method,
        headers: fnHeaders,
        body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
      });
    } catch {
      throw new ApiError("Cannot reach Supabase Edge Functions. Please check your connection.", 0);
    }

    const fnText = await fnRes.text();
    let fnPayload: any = null;
    if (fnText) {
      try {
        fnPayload = JSON.parse(fnText);
      } catch {
        fnPayload = null;
      }
    }

    if (fnRes.status === 401 && path !== "/auth/login") {
      setStoredSessionTokens(null, null);
      clearSession();
    }

    if (!fnRes.ok || (fnPayload && fnPayload.success === false)) {
      const msg = fnRes.status >= 500 ? "Server error. Please try again." : fnPayload?.message || `Request failed (${fnRes.status}).`;
      throw new ApiError(msg, fnRes.status, fnPayload);
    }

    const data = fnPayload && "data" in fnPayload ? fnPayload.data : fnPayload;
    if (path === "/auth/logout" || path === "/auth/logout-all") {
      setStoredSessionTokens(null, null);
    } else if ((path === "/auth/login" || path === "/auth/me" || path === "/auth/password") && data) {
      const nextToken = data.token || data.accessToken || token;
      const nextBizId = data.business?.id || data.user?.businessId || data.user?.business || null;
      setStoredSessionTokens(nextToken, nextBizId);
    }

    if (method !== "GET") {
      try {
        window.dispatchEvent(new CustomEvent("stockroom:data-changed"));
      } catch {
        /* ignore */
      }
    }

    return data as T;
  }

  const url = new URL(
    `${API_BASE_URL}${path}`,
    typeof window !== "undefined" ? window.location.origin : "http://localhost"
  );
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "")
        url.searchParams.set(key, value as string);
    }
  }

  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? { ...(extraHeaders || {}) }
    : { "Content-Type": "application/json", ...(extraHeaders || {}) };
  if (method !== "GET" && method !== "HEAD") {
    const csrf = getCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      credentials: "include",
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      `Cannot reach the API at ${API_BASE_URL}. Is the backend running? Start it with "npm run server".`,
      0,
    );
  }

  let payload: any = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  // Only treat a 401 as "logged out" when we actually had a session; a fresh
  // visitor probing /auth/me should just land on the sign-in screen quietly.
  if (response.status === 401 && getCsrfToken()) clearSession();

  if (!response.ok || (payload && payload.success === false)) {
    const message = response.status >= 500
      ? "Server error. Please try again."
      : payload?.message || `Request failed (${response.status}).`;
    throw new ApiError(message, response.status, payload);
  }

  // Any successful write may change dashboard notifications - let listeners refetch.
  if (method !== "GET") {
    try {
      window.dispatchEvent(new CustomEvent("stockroom:data-changed"));
    } catch {
      /* no window (non-browser) - nothing to notify */
    }
  }

  return (payload ? payload.data : null) as T;
}

export const apiClient = {
  get: <T = any>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "GET" }),
  post: <T = any>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body }),
  put: <T = any>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PUT", body }),
  patch: <T = any>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  delete: <T = any>(path: string, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "DELETE" }),
  upload: <T = any>(path: string, formData: FormData, options?: RequestOptions) =>
    request<T>(path, { ...options, method: "POST", body: formData }),
};
