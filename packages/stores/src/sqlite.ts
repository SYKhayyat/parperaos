import Database from 'better-sqlite3';
import type { IndexStore } from '@parperaos/core';
import type { SqlDriver, SqlRow, SqlValue } from './driver';
import { createSqlStore } from './store';

export function sqliteStore(source: string | Database.Database = ':memory:'): IndexStore {
  const db = typeof source === 'string' ? new Database(source) : source;
  const driver: SqlDriver = {
    async all(sql: string, params: SqlValue[]): Promise<SqlRow[]> {
      return db.prepare(sql).all(...params) as SqlRow[];
    },
    async first(sql: string, params: SqlValue[]): Promise<SqlRow | null> {
      const row = db.prepare(sql).get(...params);
      return (row as SqlRow | undefined) ?? null;
    },
  };
  return createSqlStore(driver);
}
