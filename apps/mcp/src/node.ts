import { serve } from '@hono/node-server';
import type { ServerType } from '@hono/node-server';
import { createMcpApp } from './app.js';
import type { McpAppOptions } from './app.js';

export interface NodeEnv {
  API_BASE_URL?: string;
  API_KEY?: string;
  PORT?: string;
  HOST?: string;
  [name: string]: string | undefined;
}

export function startNodeServer(env: NodeEnv = process.env): ServerType {
  const options: McpAppOptions = {
    apiBaseUrl: env.API_BASE_URL ?? 'http://localhost:8787',
    apiKey: env.API_KEY ?? '',
  };
  const app = createMcpApp(options);
  const port = env.PORT ? Number(env.PORT) : 8788;
  return serve({
    fetch: (request) => app.fetch(request),
    port,
    hostname: env.HOST ?? '127.0.0.1',
  });
}
