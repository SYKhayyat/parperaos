import { createClient } from '@libsql/client';
import type { Client } from '@libsql/client';
import type { IndexStore } from '@parperaos/core';
import type { SqlDriver, SqlRow, SqlValue } from './driver';
import { createSqlStore } from './store';

export function libsqlStore(source: string | Client, authToken?: string): IndexStore {
  const client = typeof source === 'string' ? createClient({ url: source, authToken }) : source;
  const driver: SqlDriver = {
    async all(sql: string, params: SqlValue[]): Promise<SqlRow[]> {
      const result = await client.execute({ sql, args: params });
      return result.rows as unknown as SqlRow[];
    },
    async first(sql: string, params: SqlValue[]): Promise<SqlRow | null> {
      const result = await client.execute({ sql, args: params });
      return (result.rows[0] as unknown as SqlRow | undefined) ?? null;
    },
  };
  return createSqlStore(driver);
}
