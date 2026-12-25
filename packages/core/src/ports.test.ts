import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { SCHEMA_SQL } from './ports';

describe('SCHEMA_SQL', () => {
  it('runs unchanged on SQLite and creates every table', () => {
    const db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining([
      'entries', 'verses', 'method_values', 'baal_haturim', 'dapim', 'texts', 'value_stats', 'book_letters', 'meta',
    ]));
    const indexes = (db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all() as { name: string }[]).map((r) => r.name);
    expect(indexes.length).toBeGreaterThan(0);
    db.close();
  });
});
