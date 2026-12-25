import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildFixture } from './fixture';
import { compareDatabases, exportSqlite, loadSqlFiles, MAX_FILE_BYTES, MAX_STATEMENT_BYTES } from './export';

let dir: string;
let dbPath: string;
let sqlDir: string;
let loadedPath: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'parperaos-export-'));
  dbPath = join(dir, 'fixture.sqlite');
  sqlDir = join(dir, 'sql');
  loadedPath = join(dir, 'loaded.sqlite');
  buildFixture(dbPath);
  exportSqlite(dbPath, sqlDir);
  loadSqlFiles(loadedPath, sqlDir);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('exportSqlite', () => {
  it('writes numbered sql files under the size limits, schema first', () => {
    const files = readdirSync(sqlDir).filter((f) => f.endsWith('.sql')).sort();
    expect(files.length).toBeGreaterThan(0);
    expect(files[0]).toBe('000.sql');
    for (const file of files) {
      expect(statSync(join(sqlDir, file)).size).toBeLessThanOrEqual(MAX_FILE_BYTES);
    }
    const first = readFileSync(join(sqlDir, files[0]), 'utf8');
    expect(first.startsWith('CREATE TABLE')).toBe(true);
    for (const file of files) {
      const text = readFileSync(join(sqlDir, file), 'utf8');
      expect(text).not.toMatch(/^\s*(BEGIN|COMMIT)/m);
    }
  });

  it('keeps every INSERT statement under 90 KB', () => {
    for (const file of readdirSync(sqlDir).filter((f) => f.endsWith('.sql'))) {
      const text = readFileSync(join(sqlDir, file), 'utf8');
      for (const statement of text.split('\n')) {
        if (!statement.trim()) continue;
        expect(Buffer.byteLength(statement)).toBeLessThanOrEqual(MAX_STATEMENT_BYTES);
      }
    }
  });

  it('round-trips a 300 KB value with quotes, Hebrew and astral characters', () => {
    const longPath = join(dir, 'long.sqlite');
    copyFileSync(dbPath, longPath);
    const unit = "בְּרֵאשִׁית 'שָׁלוֹם' 😀 ";
    let long = '';
    while (Buffer.byteLength(long) < 300 * 1024) long += unit;
    const db = new Database(longPath);
    db.prepare(`INSERT INTO meta (key, value) VALUES (?, ?)`).run('long_test', long);
    db.close();
    const outDir = join(dir, 'sql-long');
    const loaded = join(dir, 'loaded-long.sqlite');
    exportSqlite(longPath, outDir);
    loadSqlFiles(loaded, outDir);
    expect(compareDatabases(longPath, loaded)).toEqual([]);
    const check = new Database(loaded, { readonly: true });
    const value = (check.prepare(`SELECT value FROM meta WHERE key = 'long_test'`).get() as { value: string }).value;
    const rows = check.prepare(`SELECT COUNT(*) AS n FROM meta WHERE key = 'long_test'`).get() as { n: number };
    check.close();
    expect(rows.n).toBe(1);
    expect(value).toBe(long);
    for (const file of readdirSync(outDir).filter((f) => f.endsWith('.sql'))) {
      for (const statement of readFileSync(join(outDir, file), 'utf8').split('\n')) {
        if (!statement.trim()) continue;
        expect(Buffer.byteLength(statement)).toBeLessThanOrEqual(MAX_STATEMENT_BYTES);
      }
    }
  });

  it('chunks two long columns whose INSERT together would exceed the limit', () => {
    const widePath = join(dir, 'wide.sqlite');
    copyFileSync(dbPath, widePath);
    const letters = 'ב'.repeat(22_500);
    const starts = 'x'.repeat(45_000);
    const db = new Database(widePath);
    db.prepare(`INSERT INTO book_letters (book, letters, verse_starts_json) VALUES (?, ?, ?)`).run('wide', letters, starts);
    db.close();
    const outDir = join(dir, 'sql-wide');
    const loaded = join(dir, 'loaded-wide.sqlite');
    exportSqlite(widePath, outDir);
    loadSqlFiles(loaded, outDir);
    expect(compareDatabases(widePath, loaded)).toEqual([]);
    const check = new Database(loaded, { readonly: true });
    const row = check.prepare(`SELECT letters, verse_starts_json FROM book_letters WHERE book = 'wide'`).get() as {
      letters: string;
      verse_starts_json: string;
    };
    check.close();
    expect(row.letters).toBe(letters);
    expect(row.verse_starts_json).toBe(starts);
    for (const file of readdirSync(outDir).filter((f) => f.endsWith('.sql'))) {
      for (const statement of readFileSync(join(outDir, file), 'utf8').split('\n')) {
        if (!statement.trim()) continue;
        expect(Buffer.byteLength(statement)).toBeLessThanOrEqual(MAX_STATEMENT_BYTES);
      }
    }
  });

  it('escapes quotes so a text with an apostrophe round-trips', () => {
    const quotedPath = join(dir, 'quoted.sqlite');
    copyFileSync(dbPath, quotedPath);
    const db = new Database(quotedPath);
    db.prepare(`INSERT INTO meta (key, value) VALUES (?, ?)`).run('quote_test', `it's a 'test'`);
    db.close();
    const outDir = join(dir, 'sql2') + '/';
    const loaded2 = join(dir, 'loaded2.sqlite');
    exportSqlite(quotedPath, outDir);
    loadSqlFiles(loaded2, outDir);
    expect(compareDatabases(quotedPath, loaded2)).toEqual([]);
    const check = new Database(loaded2, { readonly: true });
    const value = (check.prepare(`SELECT value FROM meta WHERE key = 'quote_test'`).get() as { value: string }).value;
    check.close();
    expect(value).toBe(`it's a 'test'`);
  });
});

describe('reloading the export', () => {
  it('matches row counts and checksums of every table', () => {
    expect(compareDatabases(dbPath, loadedPath)).toEqual([]);
  });
});
