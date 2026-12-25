export function authorize(header: string | null, expectedKey: string): boolean {
  if (!expectedKey) return false;
  if (header === null) return false;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  if (!match) return false;
  return constantTimeEqual(match[1], expectedKey);
}

function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

export function unauthorizedResponse(): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: 'unauthorized',
        message: 'This server needs its API key.',
        hint: 'Send the key in the Authorization header: Authorization: Bearer <key>.',
      },
    }),
    { status: 401, headers: { 'Content-Type': 'application/json', 'WWW-Authenticate': 'Bearer' } },
  );
}
