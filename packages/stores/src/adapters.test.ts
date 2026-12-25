import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { createClient } from '@libsql/client';
import { expect, it } from 'vitest';
import { SCHEMA_SQL } from '@parperaos/core';
import { sqliteStore } from './sqlite';
import { libsqlStore } from './libsql';
import { seedStatements } from './fixture';

function seededSqlite(path: string): Database.Database {
  const db = new Database(path);
  db.exec(SCHEMA_SQL);
  for (const q of seedStatements()) db.prepare(q.sql).run(...q.params);
  return db;
}

it('sqlite store reads an open hand-seeded database', async () => {
  const db = seededSqlite(':memory:');
  const store = sqliteStore(db);
  expect((await store.lookup(913, { limit: 10 })).map((e) => e.text)).toEqual(['בראשית']);
  expect((await store.verse('genesis', 1, 1))?.value).toBe(1202);
  db.close();
});

it('valueStats takes allDistinctTexts from the distinct_texts meta key, and counts only when it is absent', async () => {
  const db = seededSqlite(':memory:');
  db.prepare("UPDATE meta SET value = '999' WHERE key = 'distinct_texts'").run();
  const store = sqliteStore(db);
  expect((await store.valueStats(358)).allDistinctTexts).toBe(999);
  db.prepare("DELETE FROM meta WHERE key = 'distinct_texts'").run();
  const older = sqliteStore(db);
  expect((await older.valueStats(358)).allDistinctTexts).toBe(5);
  db.close();
});

it('sqlite store reads and writes a file path', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'parperaos-sqlite-'));
  const file = join(dir, 'index.sqlite');
  try {
    seededSqlite(file).close();
    const store = sqliteStore(file);
    expect((await store.findText('נחש'))?.value).toBe(358);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('libsql store reads a :memory: client', async () => {
  const client = createClient({ url: ':memory:' });
  await client.executeMultiple(SCHEMA_SQL);
  for (const q of seedStatements()) await client.execute({ sql: q.sql, args: q.params });
  const store = libsqlStore(client);
  expect((await store.lookup(358, { limit: 10 })).map((e) => e.text)).toEqual(['משיח', 'נחש']);
  expect((await store.meta()).corpus).toBe('Miqra al pi haMesorah');
  client.close();
});

it('libsql store reads a file: url', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'parperaos-libsql-'));
  const url = `file:${join(dir, 'index.sqlite')}`;
  try {
    const setup = createClient({ url });
    await setup.executeMultiple(SCHEMA_SQL);
    for (const q of seedStatements()) await setup.execute({ sql: q.sql, args: q.params });
    setup.close();
    const store = libsqlStore(url);
    expect((await store.verse('exodus', 1, 1))?.value).toBe(850);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
