import { serve } from '@hono/node-server';
import { createApp } from './app';
import { storeFromEnv } from './store-config';

const env = process.env;
const apiKey = env['API_KEY'] ?? '';
if (apiKey === '') {
  console.warn('API_KEY is not set: every request will answer 401.');
}

const port = Number(env.PORT ?? 8787);
const app = createApp({ store: storeFromEnv(env), apiKey });

serve({ fetch: app.fetch, port });
console.log(`gematria-api listening on http://localhost:${port}`);
