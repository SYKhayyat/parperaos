import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGLISH_TABLE_SQL } from '@parperaos/core';
import { addEnglish } from './englishSql';
import { MAX_STATEMENT_BYTES, tableInsertStatements, writeSqlFiles } from './export';
import { buildFixture } from './fixture';

let dir: string;
let dbPath: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'parperaos-english-'));
  dbPath = join(dir, 'fixture.sqlite');
  buildFixture(dbPath);
  const db = new Database(dbPath);
  db.exec('DROP TABLE english');
  db.close();
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

function columnCount(path: string, table: string): number {
  const db = new Database(path, { readonly: true });
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number };
  db.close();
  return row.n;
}

function splitStatements(sql: string): string[] {
  return sql
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

describe('addEnglish', () => {
  it('creates the table, fills one row per verse and writes only the english table', () => {
    const sqlDir = join(dir, 'sql-english');
    const result = addEnglish(dbPath, sqlDir);
    const verses = columnCount(dbPath, 'verses');
    expect(result.rows).toBe(verses);
    expect(columnCount(dbPath, 'english')).toBe(verses);

    const db = new Database(dbPath, { readonly: true });
    const gen11 = db
      .prepare(`SELECT text FROM english WHERE book = 'genesis' AND chapter = 1 AND verse = 1`)
      .get() as { text: string };
    expect(gen11.text).toBe('In the beginning God created the heaven and the earth.');
    db.close();

    const files = readdirSync(sqlDir).filter((f) => f.endsWith('.sql')).sort();
    expect(files).toEqual(['000.sql']);
    for (const file of files) expect(statSync(join(sqlDir, file)).size).toBeLessThanOrEqual(40_000_000);
    const statements = splitStatements(readFileSync(join(sqlDir, files[0]), 'utf8'));
    expect(statements[0]).toMatch(/^CREATE TABLE IF NOT EXISTS english \(/);
    expect(statements.filter((s) => s.startsWith('CREATE'))).toHaveLength(1);
    for (const statement of statements) {
      expect(Buffer.byteLength(statement)).toBeLessThanOrEqual(MAX_STATEMENT_BYTES);
      expect(statement).toMatch(/^(CREATE TABLE IF NOT EXISTS english|INSERT OR REPLACE INTO english) /);
    }
  });

  it('re-runs cleanly on the database and its SQL reloads twice without duplicating rows', () => {
    const again = addEnglish(dbPath, join(dir, 'sql-english-again'));
    const verses = columnCount(dbPath, 'verses');
    expect(again.rows).toBe(verses);
    expect(columnCount(dbPath, 'english')).toBe(verses);

    const first = readFileSync(join(dir, 'sql-english', '000.sql'), 'utf8');
    const second = readFileSync(join(dir, 'sql-english-again', '000.sql'), 'utf8');
    expect(second).toBe(first);

    const fresh = new Database(':memory:');
    for (let i = 0; i < 2; i++) fresh.exec(readFileSync(join(dir, 'sql-english', '000.sql'), 'utf8'));
    expect((fresh.prepare('SELECT COUNT(*) AS n FROM english').get() as { n: number }).n).toBe(verses);
    expect(
      (fresh.prepare(`SELECT text FROM english WHERE book = 'genesis' AND chapter = 1 AND verse = 1`).get() as { text: string }).text,
    ).toBe('In the beginning God created the heaven and the earth.');
    fresh.close();
  });

  it('chunks an oversized value under the statement limit and reloads it whole', () => {
    const longPath = join(dir, 'long.sqlite');
    copyFileSync(dbPath, longPath);
    const long = 'In the beginning God created the heaven and the earth. '.repeat(5000);
    const db = new Database(longPath);
    db.prepare(`UPDATE english SET text = ? WHERE book = 'genesis' AND chapter = 1 AND verse = 1`).run(long);
    const statements = tableInsertStatements(db, 'english', 'INSERT OR REPLACE');
    db.close();
    const outDir = join(dir, 'sql-long');
    writeSqlFiles(statements, outDir);
    for (const statement of statements) expect(Buffer.byteLength(statement)).toBeLessThanOrEqual(MAX_STATEMENT_BYTES);
    expect(statements.some((s) => s.startsWith('UPDATE english SET text = text ||'))).toBe(true);

    const fresh = new Database(':memory:');
    fresh.exec(`${ENGLISH_TABLE_SQL};`);
    fresh.exec(readFileSync(join(outDir, '000.sql'), 'utf8'));
    const got = fresh
      .prepare(`SELECT text FROM english WHERE book = 'genesis' AND chapter = 1 AND verse = 1`)
      .get() as { text: string };
    fresh.close();
    expect(got.text).toBe(long);
  });
});
