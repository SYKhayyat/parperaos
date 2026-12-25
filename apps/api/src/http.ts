const CORS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, OPTIONS',
  'access-control-allow-headers': 'Authorization',
};

const CORS_PREFLIGHT: Record<string, string> = {
  ...CORS,
  'access-control-max-age': '86400',
};

export const ALLOWED_METHODS = 'GET, HEAD, OPTIONS';

export function jsonResponse(
  body: unknown,
  status: number,
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store',
      ...CORS,
      ...extra,
    },
  });
}

export function preflightResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: { 'cache-control': 'private, no-store', ...CORS_PREFLIGHT },
  });
}

export function errorBody(code: string, message: string, hint: string) {
  return { error: { code, message, hint } };
}

export const UNAUTHORIZED_BODY = errorBody(
  'unauthorized',
  'A valid API key is required.',
  'Send the header Authorization: Bearer <key>. The key is never accepted in the query string.',
);

export const METHOD_NOT_ALLOWED_BODY = errorBody(
  'method_not_allowed',
  'This API answers only GET and HEAD.',
  'Use GET, or HEAD for the headers alone.',
);

export const NOT_FOUND_BODY = errorBody(
  'not_found',
  'There is no such route.',
  'Send GET / for the list of routes.',
);

export const INTERNAL_BODY = errorBody(
  'internal',
  'Something went wrong on our side.',
  'Try again in a moment.',
);

function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) | 0) ^ (b.charCodeAt(i) | 0);
  }
  return diff === 0;
}

// Only `Bearer <key>` passes: the scheme is case-insensitive, the key is exact,
// and any extra space or extra value makes the header wrong.
export function authorized(header: string | undefined | null, apiKey: string | undefined | null): boolean {
  if (typeof apiKey !== 'string' || apiKey.length === 0) return false;
  if (typeof header !== 'string') return false;
  const space = header.indexOf(' ');
  if (space < 1) return false;
  const scheme = header.slice(0, space);
  const supplied = header.slice(space + 1);
  if (scheme.toLowerCase() !== 'bearer') return false;
  return constantTimeEqual(supplied, apiKey);
}
