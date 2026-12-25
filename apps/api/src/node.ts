import { serve } from '@hono/node-server';
import type { IndexStore } from '@parperaos/core';
import { libsqlStore, sqliteStore } from '@parperaos/stores';
import { createApp } from './app';

function storeFromEnv(env: NodeJS.ProcessEnv): IndexStore {
  const kind = env.STORE ?? 'sqlite';
  const source = env.PARPERAOS_DB;
  if (source === undefined || source === '') {
    throw new Error('PARPERAOS_DB is required: a SQLite file path, or a libsql URL with STORE=libsql.');
  }
  if (kind === 'sqlite') return sqliteStore(source);
  if (kind === 'libsql') return libsqlStore(source, env.LIBSQL_AUTH_TOKEN || undefined);
  throw new Error(`Unknown STORE "${kind}": use sqlite or libsql.`);
}

const env = process.env;
const apiKey = env['API_KEY'] ?? '';
if (apiKey === '') {
  console.warn('API_KEY is not set: every request will answer 401.');
}

const port = Number(env.PORT ?? 8787);
const app = createApp({ store: storeFromEnv(env), apiKey });

serve({ fetch: app.fetch, port });
console.log(`gematria-api listening on http://localhost:${port}`);
