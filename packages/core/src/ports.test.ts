import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { SCHEMA_SQL } from './ports';

describe('SCHEMA_SQL', () => {
  it('runs unchanged on SQLite and creates every table', () => {
    const db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining([
      'entries', 'verses', 'method_values', 'baal_haturim', 'dapim', 'texts', 'value_stats', 'book_letters', 'meta', 'english',
    ]));
    const indexes = (db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all() as { name: string }[]).map((r) => r.name);
    expect(indexes.length).toBeGreaterThan(0);
    db.close();
  });

  it('creates english as a WITHOUT ROWID table keyed by the verse ref', () => {
    const db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
    const table = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'english'").get() as { sql: string };
    expect(table.sql).toMatch(/PRIMARY KEY \(book, chapter, verse\)/);
    expect(table.sql).toMatch(/WITHOUT ROWID/);
    db.prepare('INSERT INTO english (book, chapter, verse, text) VALUES (?, ?, ?, ?)').run('genesis', 1, 1, 'In the beginning.');
    expect(() =>
      db.prepare('INSERT INTO english (book, chapter, verse, text) VALUES (?, ?, ?, ?)').run('genesis', 1, 1, 'again'),
    ).toThrow(/UNIQUE|PRIMARY KEY/);
    expect(() => db.prepare('INSERT INTO english (book, chapter, verse, text) VALUES (?, ?, ?, ?)').run('genesis', 1, 2, null)).toThrow();
    db.close();
  });

  it('gives baal_haturim a text_plain column with an empty default', () => {
    const db = new Database(':memory:');
    db.exec(SCHEMA_SQL);
    db.prepare('INSERT INTO baal_haturim (id, verse_id, text, mentions_gematria) VALUES (1, 1, ?, 0)').run('בראשית');
    const row = db.prepare('SELECT text_plain FROM baal_haturim WHERE id = 1').get() as { text_plain: string };
    expect(row.text_plain).toBe('');
    db.close();
  });
});
