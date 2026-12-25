import type { IndexStore } from '@parperaos/core';
import { libsqlStore } from '@parperaos/stores/libsql';
import { sqliteStore } from '@parperaos/stores/sqlite';

export type StoreEnv = Record<string, string | undefined>;

// STORE picks the adapter; PARPERAOS_DB is a file path for sqlite, a URL for libsql.
export function storeFromEnv(env: StoreEnv): IndexStore {
  const kind = env.STORE ?? 'sqlite';
  const source = env.PARPERAOS_DB;
  if (source === undefined || source === '') {
    throw new Error('PARPERAOS_DB is required: a SQLite file path, or a libsql URL with STORE=libsql.');
  }
  if (kind === 'sqlite') return sqliteStore(source);
  if (kind === 'libsql') return libsqlStore(source, env.LIBSQL_AUTH_TOKEN || undefined);
  throw new Error(`Unknown STORE "${kind}": use sqlite or libsql.`);
}
