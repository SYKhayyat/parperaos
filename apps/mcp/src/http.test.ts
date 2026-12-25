import { describe, expect, it } from 'vitest';
import { createMcpApp, MAX_BODY_BYTES } from './app.js';
import { authorize } from './auth.js';
import type { HttpFetch } from './api.js';
import { API_BASE, BEARER, makeFakeFetch } from './fixtures.js';

function makeApp(fetcher?: HttpFetch) {
  return createMcpApp({ apiBaseUrl: API_BASE, apiKey: BEARER, fetcher: fetcher ?? makeFakeFetch([]) });
}

const PATH = 'http://mcp.test';

function post(body: string, headers: Record<string, string> = {}): Request {
  return new Request(`${PATH}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${BEARER}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body,
  });
}

const INIT = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1.0.0' } },
});

describe('authorize', () => {
  it('accepts the exact bearer key with any scheme case', () => {
    expect(authorize(`Bearer ${BEARER}`, BEARER)).toBe(true);
    expect(authorize(`bearer ${BEARER}`, BEARER)).toBe(true);
    expect(authorize(`BEARER ${BEARER}`, BEARER)).toBe(true);
  });

  it('rejects missing, empty, wrong and badly spaced headers', () => {
    expect(authorize(null, BEARER)).toBe(false);
    expect(authorize('', BEARER)).toBe(false);
    expect(authorize('Bearer ', BEARER)).toBe(false);
    expect(authorize(`Bearer ${BEARER} `, BEARER)).toBe(false);
    expect(authorize(`Bearer  ${BEARER}`, BEARER)).toBe(false);
    expect(authorize(`Bearer ${BEARER}, Bearer ${BEARER}`, BEARER)).toBe(false);
    expect(authorize(`Basic ${BEARER}`, BEARER)).toBe(false);
    expect(authorize(`Bearer ${BEARER}x`, BEARER)).toBe(false);
    expect(authorize(`Bearer ${BEARER}`, '')).toBe(false);
  });
});

describe('auth matrix', () => {
  const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
  const paths = ['/mcp', '/', '/v1/today', '/mcp/extra'];
  const badHeaders: [string, Record<string, string>][] = [
    ['missing', {}],
    ['wrong key', { Authorization: ['Bearer', 'wrong-value'].join(' ') }],
    ['basic scheme', { Authorization: `Basic ${BEARER}` }],
    ['empty bearer', { Authorization: ['Bearer', ''].join(' ') }],
    ['key in query', { Authorization: '' }],
  ];

  for (const method of methods) {
    for (const path of paths) {
      it(`${method} ${path} without a key is 401 with WWW-Authenticate and no resource metadata`, async () => {
        const app = makeApp();
        const request = new Request(`${PATH}${path}`, { method, headers: { Authorization: '' } });
        const response = await app.fetch(request);
        expect(response.status).toBe(401);
        expect(response.headers.get('WWW-Authenticate')).toBe('Bearer');
        expect(response.headers.get('www-authenticate')).not.toContain('resource_metadata');
        const body = (await response.json()) as { error: { code: string; message: string; hint: string } };
        expect(body.error.code).toBe('unauthorized');
        expect(body.error.hint).toContain('Authorization');
      });
    }
  }

  for (const [label, headers] of badHeaders) {
    it(`POST /mcp with ${label} is 401`, async () => {
      const app = makeApp();
      const request = new Request(`${PATH}/mcp?key=${BEARER}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers },
        body: INIT,
      });
      const response = await app.fetch(request);
      expect(response.status).toBe(401);
    });
  }

  it('accepts a lower-case scheme with the right key', async () => {
    const app = makeApp();
    const request = post(INIT, { Authorization: `bearer ${BEARER}` });
    const response = await app.fetch(request);
    expect(response.status).toBe(200);
  });
});

describe('routing', () => {
  it('answers GET /mcp with a key as 405 and no stream', async () => {
    const app = makeApp();
    const response = await app.fetch(new Request(`${PATH}/mcp`, { headers: { Authorization: `Bearer ${BEARER}` } }));
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST');
    expect(response.headers.get('Content-Type')).toBe('application/json');
    const body = (await response.json()) as { error: { message: string } };
    expect(body.error.message).toContain('Method not allowed');
  });

  it('answers an unknown path with a key as 404 JSON', async () => {
    const app = makeApp();
    const response = await app.fetch(new Request(`${PATH}/other`, { headers: { Authorization: `Bearer ${BEARER}` } }));
    expect(response.status).toBe(404);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('not_found');
  });

  it('initializes without a session id', async () => {
    const app = makeApp();
    const response = await app.fetch(post(INIT));
    expect(response.status).toBe(200);
    expect(response.headers.get('mcp-session-id')).toBeNull();
    const body = (await response.json()) as { result: { serverInfo: { name: string }; instructions: string } };
    expect(body.result.serverInfo.name).toBe('gematria-mcp');
    expect(body.result.instructions).toContain('Hebrew letters');
  });

  it('gives a JSON-RPC parse error for bad JSON', async () => {
    const app = makeApp();
    const response = await app.fetch(post('{not json'));
    expect(response.status).toBe(400);
    const body = (await response.json()) as { jsonrpc: string; error: { code: number } };
    expect(body.jsonrpc).toBe('2.0');
    expect(body.error.code).toBe(-32700);
  });

  it('refuses a JSON-RPC batch with 400 and an invalid request error', async () => {
    const app = makeApp();
    const batch = JSON.stringify([
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { jsonrpc: '2.0', id: 2, method: 'ping' },
    ]);
    const response = await app.fetch(post(batch));
    expect(response.status).toBe(400);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = (await response.json()) as { jsonrpc: string; error: { code: number; message: string }; id: unknown };
    expect(body.jsonrpc).toBe('2.0');
    expect(body.id).toBeNull();
    expect(body.error.code).toBe(-32600);
    expect(body.error.message).toContain('batch');
  });

  it('refuses a batch sent without a content-length header', async () => {
    const app = makeApp();
    const request = post(JSON.stringify([{ jsonrpc: '2.0', id: 1, method: 'ping' }]));
    expect(request.headers.get('content-length')).toBeNull();
    const response = await app.fetch(request);
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: { code: number } };
    expect(body.error.code).toBe(-32600);
  });

  it('rejects a body over 100 KB with 413', async () => {
    const app = makeApp();
    const big = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(MAX_BODY_BYTES) } });
    const response = await app.fetch(post(big, { 'Content-Length': String(big.length) }));
    expect(response.status).toBe(413);
  });

  it('rejects a chunked body over 100 KB with 413', async () => {
    const app = makeApp();
    const big = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(MAX_BODY_BYTES) } });
    const response = await app.fetch(post(big));
    expect(response.status).toBe(413);
  });

  it('answers 500 with a clear message when no key is configured, never serving a tool', async () => {
    const app = createMcpApp({ apiBaseUrl: API_BASE, apiKey: '', fetcher: makeFakeFetch([]) });
    const response = await app.fetch(post(INIT));
    expect(response.status).toBe(500);
    const body = (await response.json()) as { error: { code: string; message: string; hint: string } };
    expect(body.error.code).toBe('misconfigured');
    expect(body.error.message).toContain('API key');
    expect(body.error.hint).toContain('API_KEY');
  });
});
