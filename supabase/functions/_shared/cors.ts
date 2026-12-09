const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

export function getAllowedOrigins(): string[] {
  const rawList = [
    Deno.env.get('ALLOWED_ORIGINS') ?? '',
    Deno.env.get('CLIENT_URL') ?? '',
  ]
    .filter(Boolean)
    .join(',');

  const parsed = rawList
    .split(',')
    .map(normalizeOrigin)
    .filter((o) => Boolean(o) && o !== '*');

  if (parsed.length > 0) {
    return Array.from(new Set(parsed));
  }

  const envName = (
    Deno.env.get('ENVIRONMENT') ||
    Deno.env.get('NODE_ENV') ||
    Deno.env.get('ENV') ||
    ''
  ).toLowerCase();
  const isProd =
    envName === 'production' ||
    envName === 'prod' ||
    Boolean(Deno.env.get('DENO_DEPLOYMENT_ID'));

  return isProd ? [] : DEFAULT_DEV_ORIGINS;
}

export function getCorsHeaders(req?: Request): Record<string, string> {
  const allowed = getAllowedOrigins();
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-csrf-token, idempotency-key',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    Vary: 'Origin',
  };

  if (req) {
    const requestOrigin = normalizeOrigin(req.headers.get('origin') ?? '');
    if (requestOrigin && allowed.includes(requestOrigin)) {
      headers['Access-Control-Allow-Origin'] = requestOrigin;
      headers['Access-Control-Allow-Credentials'] = 'true';
    }
  } else if (allowed.length > 0) {
    headers['Access-Control-Allow-Origin'] = allowed[0];
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  return headers;
}

export const corsHeaders: Record<string, string> = getCorsHeaders();

export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    const allowed = getAllowedOrigins();
    const requestOrigin = normalizeOrigin(req.headers.get('origin') ?? '');
    if (requestOrigin && !allowed.includes(requestOrigin)) {
      return new Response(null, { status: 403, headers: { Vary: 'Origin' } });
    }
    return new Response(null, { status: 204, headers: getCorsHeaders(req) });
  }
  return null;
}

export function jsonOk(data: unknown, status = 200, req?: Request): Response {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

export function jsonError(
  message: string,
  status = 400,
  details?: unknown,
  req?: Request,
): Response {
  return new Response(
    JSON.stringify({ success: false, message, ...(details ? { details } : {}) }),
    {
      status,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    },
  );
}
