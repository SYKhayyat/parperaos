import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { valueOf } from '@parperaos/core';
import { buildFixture } from './fixture';

let dir: string;
let db: Database.Database;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'parperaos-fixture-'));
  buildFixture(join(dir, 'fixture.sqlite'));
  db = new Database(join(dir, 'fixture.sqlite'), { readonly: true });
});

afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

function one<T>(sql: string, ...params: unknown[]): T {
  return db.prepare(sql).get(...params) as T;
}

describe('fixture index', () => {
  it('holds only the fixture verses', () => {
    const books = db.prepare('SELECT DISTINCT book FROM verses ORDER BY book').all().map((r) => (r as { book: string }).book);
    expect(new Set(books)).toEqual(new Set(['exodus', 'genesis', 'psalms', 'ruth']));
    const chapters = db
      .prepare('SELECT book, MIN(chapter) AS lo, MAX(chapter) AS hi FROM verses GROUP BY book ORDER BY book')
      .all() as { book: string; lo: number; hi: number }[];
    expect(chapters).toEqual([
      { book: 'exodus', lo: 1, hi: 2 },
      { book: 'genesis', lo: 1, hi: 3 },
      { book: 'psalms', lo: 1, hi: 1 },
      { book: 'ruth', lo: 1, hi: 1 },
    ]);
  });

  it('gives genesis 1:1 its value, parsha and first letters', () => {
    const verse = one<{ value: number; parsha: string; first_letters: string; last_letters: string; book: string }>(
      `SELECT value, parsha, first_letters, last_letters, book FROM verses WHERE book = 'genesis' AND chapter = 1 AND verse = 1`,
    );
    expect(verse.value).toBe(2701);
    expect(verse.parsha).toBe('bereshit');
    expect(verse.first_letters).toBe('בבאאהוה');
    expect([...verse.last_letters]).toEqual(['ת', 'א', 'מ', 'ת', 'מ', 'ת', 'צ']);
  });

  it('indexes the verse, its one-word and its three-word sequence', () => {
    const verse = one<{ rank: number; words: number; kind: string; word_start: number }>(
      `SELECT rank, words, kind, word_start FROM entries WHERE value = 2701 AND text = 'בראשית ברא אלהים את השמים ואת הארץ'`,
    );
    expect(verse).toMatchObject({ kind: 'verse', words: 7, word_start: 1 });

    const three = one<{ rank: number; kind: string; words: number; is_unit: number }>(
      `SELECT rank, kind, words, is_unit FROM entries WHERE value = 1202 AND text = 'בראשית ברא אלהים'`,
    );
    expect(three.kind).toBe('sequence');
    expect(three.words).toBe(3);

    const oneWord = one<{ occurrences: number; is_repeat: number; kind: string }>(
      `SELECT occurrences, is_repeat, kind FROM entries WHERE text = 'בראשית' AND is_repeat = 0`,
    );
    expect(oneWord.kind).toBe('sequence');
    const texts = db.prepare('SELECT text FROM verses').all() as { text: string }[];
    const counted = texts.filter((r) => r.text.split(' ').includes('בראשית')).length;
    expect(oneWord.occurrences).toBe(counted);
  });

  it('stores every entry under its standard value and ranks 1..n per value', () => {
    const rows = db.prepare('SELECT value, text, rank FROM entries').all() as { value: number; text: string; rank: number }[];
    expect(rows.length).toBeGreaterThan(500);
    for (const row of rows.slice(0, 2000)) expect(row.value).toBe(valueOf(row.text, 'standard'));
    const byValue = new Map<number, number[]>();
    for (const row of rows) {
      const list = byValue.get(row.value);
      if (list) list.push(row.rank);
      else byValue.set(row.value, [row.rank]);
    }
    for (const ranks of byValue.values()) {
      expect(ranks.slice().sort((a, b) => a - b)).toEqual(ranks.map((_, i) => i + 1));
    }
  });

  it('has a texts row for every distinct entry text', () => {
    const distinct = (db.prepare('SELECT COUNT(DISTINCT text) AS n FROM entries').get() as { n: number }).n;
    const texts = (db.prepare('SELECT COUNT(*) AS n FROM texts').get() as { n: number }).n;
    expect(texts).toBe(distinct);
  });

  it('holds method values for every method except standard', () => {
    const methods = db.prepare('SELECT DISTINCT method FROM method_values').all().map((r) => (r as { method: string }).method);
    expect(methods.sort()).toEqual(['albam', 'atbash', 'boneh', 'gadol', 'im_haosiyos', 'katan', 'kolel', 'milui', 'perati', 'siduri']);
    const capped = db
      .prepare('SELECT method, value, COUNT(*) AS n FROM method_values GROUP BY method, value HAVING n > 40')
      .all();
    expect(capped).toEqual([]);
  });

  it('holds Temurah 4 and the Baal HaTurim on genesis 1:1-5', () => {
    const dapim = db.prepare(`SELECT daf, amud FROM dapim ORDER BY daf, amud`).all();
    expect(dapim).toEqual([
      { daf: 4, amud: 'a' },
      { daf: 4, amud: 'b' },
    ]);
    const baal = db.prepare('SELECT text, text_plain, mentions_gematria FROM baal_haturim ORDER BY id').all() as {
      text: string;
      text_plain: string;
      mentions_gematria: number;
    }[];
    expect(baal).toHaveLength(5);
    expect(baal.filter((b) => b.mentions_gematria === 1)).toHaveLength(3);
    expect(baal.every((b) => b.text.length > 0 && b.text_plain.length > 0)).toBe(true);
    expect(baal.every((b) => !b.text.includes('<'))).toBe(true);
  });

  it('holds the JPS 1917 English for every fixture verse', () => {
    const verses = db.prepare('SELECT book, chapter, verse FROM verses').all() as { book: string; chapter: number; verse: number }[];
    const english = db.prepare('SELECT book, chapter, verse, text FROM english').all() as {
      book: string;
      chapter: number;
      verse: number;
      text: string;
    }[];
    expect(english).toHaveLength(verses.length);
    const keys = new Set(english.map((e) => `${e.book} ${e.chapter}:${e.verse}`));
    expect(verses.every((v) => keys.has(`${v.book} ${v.chapter}:${v.verse}`))).toBe(true);
    expect(english.find((e) => e.book === 'genesis' && e.chapter === 1 && e.verse === 1)?.text).toBe(
      'In the beginning God created the heaven and the earth.',
    );
    expect(english.every((e) => e.text.length > 0 && !/<[^>]+>/.test(e.text))).toBe(true);
    expect(one<{ value: string }>(`SELECT value FROM meta WHERE key = 'english'`).value).toBe(String(english.length));
  });

  it('has no local path or sources key in meta', () => {
    const meta = db.prepare('SELECT key, value FROM meta').all() as { key: string; value: string }[];
    expect(meta.some((m) => m.key === 'sources')).toBe(false);
    expect(meta.every((m) => !m.value.includes('/home/'))).toBe(true);
    const byKey = new Map(meta.map((m) => [m.key, m.value]));
    expect(byKey.get('daf_text_source')).toBe('William Davidson Edition - Vocalized Aramaic; Shekalim: Guggenheimer; Kinnim and Middot: Torat Emet 357');
    expect(byKey.get('licence_tanach')).toBe('Miqra according to the Masorah, CC-BY-SA');
    expect(byKey.get('licence_bavli')).toBe('William Davidson Edition - Vocalized Aramaic, CC-BY-NC');
    expect(byKey.get('licence_shekalim')).toBe('The Jerusalem Talmud, ed. Heinrich W. Guggenheimer, CC-BY');
    expect(byKey.get('licence_mishnah')).toBe('Torat Emet 357, CC-BY-NC');
    expect(byKey.get('licence_baal_haturim')).toBe('Kitzur Baal HaTurim, On Your Way, Public Domain');
    expect(byKey.get('licence')).toBe('CC-BY-SA');
    expect(Number(byKey.get('rows_entries'))).toBe((db.prepare('SELECT COUNT(*) AS n FROM entries').get() as { n: number }).n);
    expect(Number(byKey.get('rows_verses'))).toBe((db.prepare('SELECT COUNT(*) AS n FROM verses').get() as { n: number }).n);
    expect(Number(byKey.get('distinct_texts'))).toBe((db.prepare('SELECT COUNT(DISTINCT text) AS n FROM entries').get() as { n: number }).n);
  });

  it('keeps book letters and verse offsets in step', () => {
    const row = one<{ letters: string; verse_starts_json: string }>(`SELECT letters, verse_starts_json FROM book_letters WHERE book = 'genesis'`);
    const starts = JSON.parse(row.verse_starts_json) as { chapter: number; verse: number; at: number }[];
    const verses = db.prepare(`SELECT chapter, verse, text FROM verses WHERE book = 'genesis' ORDER BY chapter, verse`).all() as {
      chapter: number;
      verse: number;
      text: string;
    }[];
    expect(starts).toHaveLength(verses.length);
    expect(starts[0]).toMatchObject({ chapter: 1, verse: 1, at: 0 });
    for (let i = 1; i < starts.length; i++) expect(starts[i].at).toBeGreaterThan(starts[i - 1].at);
    expect(row.letters.length).toBeGreaterThan(0);
  });
});
