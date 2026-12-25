import type { D1Database } from '@cloudflare/workers-types';
import type { IndexStore } from '@parperaos/core';
import type { SqlDriver, SqlRow, SqlValue } from './driver';
import { createSqlStore } from './store';

export function d1Store(db: D1Database): IndexStore {
  const driver: SqlDriver = {
    async all(sql: string, params: SqlValue[]): Promise<SqlRow[]> {
      const result = await db.prepare(sql).bind(...params).all();
      return (result.results ?? []) as unknown as SqlRow[];
    },
    async first(sql: string, params: SqlValue[]): Promise<SqlRow | null> {
      const row = await db.prepare(sql).bind(...params).first();
      return (row as unknown as SqlRow | null) ?? null;
    },
  };
  return createSqlStore(driver);
}
