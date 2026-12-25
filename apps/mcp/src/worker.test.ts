import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { serve } from '@hono/node-server';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import worker from './worker.js';
import type { Env } from './worker.js';
import { API_BASE, BEARER, FIXTURES, makeFakeFetch, type CapturedCall } from './fixtures.js';

const calls: CapturedCall[] = [];
const fakeFetch = makeFakeFetch(calls);
const realFetch = globalThis.fetch.bind(globalThis);

let server: ReturnType<typeof serve>;
let client: Client;
const bindingFetch = vi.fn();

const env = {
  API_BASE_URL: API_BASE,
  API_KEY: BEARER,
  API: { fetch: bindingFetch },
} as unknown as Env;

beforeAll(async () => {
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.startsWith(API_BASE)) return fakeFetch(url, init);
    return realFetch(input, init);
  });
  server = serve({ fetch: (request) => worker.fetch(request, env), port: 0, hostname: '127.0.0.1' });
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${BEARER}` } },
  });
  client = new Client({ name: 'worker-test-client', version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport);
});

afterAll(async () => {
  await client.close();
  server.close();
  await once(server, 'close');
  vi.unstubAllGlobals();
});

afterEach(() => {
  calls.length = 0;
});

describe('worker calls the public REST API over HTTPS', () => {
  it('reaches API_BASE_URL with the bearer key and ignores any API service binding', async () => {
    const result = await client.callTool({ name: 'gematria_today', arguments: {} });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual(FIXTURES['/v1/today']);
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call.url.origin).toBe(API_BASE);
    expect(call.url.protocol).toBe('https:');
    const headers = call.init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${BEARER}`);
    expect(bindingFetch).not.toHaveBeenCalled();
  });
});

describe('worker without API_KEY', () => {
  it('answers 500 with a clear message and never calls the API', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const request = new Request('http://mcp.test/mcp', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${BEARER}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    });
    const response = await worker.fetch(request, { API_BASE_URL: API_BASE });
    expect(response.status).toBe(500);
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('misconfigured');
    expect(body.error.message).toContain('API key');
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith(API_BASE)) return fakeFetch(url, init);
      return realFetch(input, init);
    });
  });
});
