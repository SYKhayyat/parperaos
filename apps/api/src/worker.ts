import type { D1Database, ExecutionContext } from '@cloudflare/workers-types';
import { d1Store } from '@parperaos/stores/d1';
import { createApp } from './app';

export interface Env {
  DB: D1Database;
  API_KEY?: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const app = createApp({ store: d1Store(env.DB), apiKey: env['API_KEY'] ?? '' });
    return await app.fetch(request, env as unknown as Record<string, unknown>, ctx);
  },
};
