import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ApiClient } from './api.js';
import type { HttpFetch } from './api.js';
import { authorize, unauthorizedResponse } from './auth.js';
import { INSTRUCTIONS } from './instructions.js';
import { registerPrompts } from './prompts.js';
import { registerTools } from './tools.js';

export interface McpAppOptions {
  apiBaseUrl: string;
  apiKey: string;
  fetcher?: HttpFetch;
}

export interface McpApp {
  fetch(request: Request): Promise<Response>;
}

export const MAX_BODY_BYTES = 100 * 1024;
export const SERVER_INFO = { name: 'gematria-mcp', version: '1.0.0' };

export function createMcpApp(options: McpAppOptions): McpApp {
  if (!options.apiKey) {
    return { fetch: async () => missingApiKeyResponse() };
  }
  const api = new ApiClient(options);
  return {
    async fetch(request: Request): Promise<Response> {
      if (!authorize(request.headers.get('authorization'), options.apiKey)) {
        return unauthorizedResponse();
      }
      const url = new URL(request.url);
      if (url.pathname !== '/mcp') {
        return jsonError(404, 'not_found', 'No such path on this MCP server.', 'The MCP endpoint is POST /mcp.');
      }
      if (request.method !== 'POST') {
        return methodNotAllowed();
      }
      const declaredLength = Number(request.headers.get('content-length'));
      if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
        return bodyTooLarge();
      }
      const raw = await readBody(request);
      if (raw === null) {
        return bodyTooLarge();
      }
      if (isBatch(raw)) {
        return batchNotAllowed();
      }
      const headers = new Headers(request.headers);
      headers.delete('content-length');
      const replay = new Request(request.url, { method: request.method, headers, body: raw });

      const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });
      registerTools(server, api);
      registerPrompts(server);
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
        maxRequestBodySize: MAX_BODY_BYTES,
      });
      await server.connect(transport);
      try {
        return await transport.handleRequest(replay);
      } finally {
        await transport.close().catch(() => undefined);
        await server.close().catch(() => undefined);
      }
    },
  };
}

export function missingApiKeyResponse(): Response {
  return jsonError(
    500,
    'misconfigured',
    'This MCP server has no API key set.',
    'Set the API_KEY secret on the MCP server, then try again.',
  );
}

function jsonError(status: number, code: string, message: string, hint: string): Response {
  return new Response(JSON.stringify({ error: { code, message, hint } }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function methodNotAllowed(): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed: this server has no event stream. POST JSON-RPC to /mcp.' },
      id: null,
    }),
    { status: 405, headers: { 'Content-Type': 'application/json', Allow: 'POST', 'Cache-Control': 'no-store' } },
  );
}

function bodyTooLarge(): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Request body too large: the limit is 100 KB.' },
      id: null,
    }),
    { status: 413, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
  );
}

function batchNotAllowed(): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: '2.0',
      error: { code: -32600, message: 'JSON-RPC batches are not accepted: send one request per POST.' },
      id: null,
    }),
    { status: 400, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
  );
}

async function readBody(request: Request): Promise<string | null> {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function isBatch(raw: string): boolean {
  try {
    return Array.isArray(JSON.parse(raw));
  } catch {
    return false;
  }
}
