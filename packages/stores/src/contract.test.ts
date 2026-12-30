import Database from 'better-sqlite3';
import { createClient } from '@libsql/client';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SCHEMA_SQL } from '@parperaos/core';
import type { IndexStore, LookupFilter } from '@parperaos/core';
import type { Query, SqlDriver, SqlRow, SqlValue } from './driver';
import { createSqlStore } from './store';
import { queries } from './index';
import { seedStatements } from './fixture';

interface Backend {
  store: IndexStore;
  explain(q: Query): Promise<string[]>;
  dispose(): Promise<void>;
}

function sqliteDriver(db: Database.Database): SqlDriver {
  return {
    async all(sql: string, params: SqlValue[]): Promise<SqlRow[]> {
      return db.prepare(sql).all(...params) as SqlRow[];
    },
    async first(sql: string, params: SqlValue[]): Promise<SqlRow | null> {
      return (db.prepare(sql).get(...params) as SqlRow | undefined) ?? null;
    },
  };
}

async function sqliteBackend(): Promise<Backend> {
  const db = new Database(':memory:');
  db.exec(SCHEMA_SQL);
  for (const q of seedStatements()) db.prepare(q.sql).run(...q.params);
  const driver = sqliteDriver(db);
  return {
    store: createSqlStore(driver),
    explain: async (q) => (await driver.all(`EXPLAIN QUERY PLAN ${q.sql}`, q.params)).map((r) => String(r.detail)),
    dispose: async () => {
      db.close();
    },
  };
}

async function libsqlBackend(): Promise<Backend> {
  const client = createClient({ url: ':memory:' });
  await client.executeMultiple(SCHEMA_SQL);
  for (const q of seedStatements()) await client.execute({ sql: q.sql, args: q.params });
  const driver: SqlDriver = {
    async all(sql, params) {
      const rs = await client.execute({ sql, args: params });
      return rs.rows as unknown as SqlRow[];
    },
    async first(sql, params) {
      const rs = await client.execute({ sql, args: params });
      return (rs.rows[0] as unknown as SqlRow | undefined) ?? null;
    },
  };
  return {
    store: createSqlStore(driver),
    explain: async (q) => (await driver.all(`EXPLAIN QUERY PLAN ${q.sql}`, q.params)).map((r) => String(r.detail)),
    dispose: async () => {
      client.close();
    },
  };
}

async function d1Backend(): Promise<Backend> {
  const mf = new Miniflare({
    modules: true,
    script: 'export default { fetch() { return new Response("ok"); } }',
    d1Databases: ['DB'],
  });
  const db = await mf.getD1Database('DB');
  for (const stmt of SCHEMA_SQL.split(';')) {
    const sql = stmt.trim();
    if (sql) await db.prepare(sql).run();
  }
  for (const q of seedStatements()) await db.prepare(q.sql).bind(...q.params).run();
  const driver: SqlDriver = {
    async all(sql, params) {
      const res = await db.prepare(sql).bind(...params).all();
      return (res.results ?? []) as unknown as SqlRow[];
    },
    async first(sql, params) {
      return (await db.prepare(sql).bind(...params).first()) as unknown as SqlRow | null;
    },
  };
  return {
    store: createSqlStore(driver),
    explain: async (q) => (await driver.all(`EXPLAIN QUERY PLAN ${q.sql}`, q.params)).map((r) => String(r.detail)),
    dispose: async () => {
      await mf.dispose();
    },
  };
}

const backends: [string, () => Promise<Backend>][] = [
  ['sqlite', sqliteBackend],
  ['libsql', libsqlBackend],
  ['d1', d1Backend],
];

describe.each(backends)('IndexStore contract on %s', (_name, make) => {
  let b: Backend;
  let store: IndexStore;

  beforeAll(async () => {
    b = await make();
    store = b.store;
  }, 30000);

  afterAll(async () => {
    await b.dispose();
  });

  it('lookup returns rows by rank and leaves repeats out by default', async () => {
    const plain = await store.lookup(358, { limit: 10 });
    expect(plain.map((e) => e.text)).toEqual(['משיח', 'נחש']);
    expect(plain.every((e) => !e.isRepeat)).toBe(true);
    expect(plain[0]).toEqual({
      value: 358, rank: 1, text: 'משיח', kind: 'sequence', words: 1,
      book: 'exodus', chapter: 1, verse: 1, wordStart: 1,
      isUnit: true, occurrences: 1, isRepeat: false, reading: 'ksiv',
    });

    const withRepeats = await store.lookup(358, { limit: 10, includeRepeats: true });
    expect(withRepeats.map((e) => [e.text, e.isRepeat, e.reading])).toEqual([
      ['משיח', false, 'ksiv'],
      ['נחש', false, 'ksiv'],
      ['משיח', true, 'kri'],
    ]);
  });

  it('lookup honours limit', async () => {
    expect((await store.lookup(358, { limit: 1 })).map((e) => e.text)).toEqual(['משיח']);
    expect(await store.lookup(999, { limit: 20 })).toEqual([]);
  });

  it('lookup filters by book, section, parsha and words on the same value', async () => {
    expect((await store.lookup(358, { limit: 10, book: 'exodus' })).map((e) => e.text)).toEqual(['משיח']);
    expect((await store.lookup(358, { limit: 10, book: 'genesis' })).map((e) => e.text)).toEqual(['נחש']);
    expect(await store.lookup(358, { limit: 10, book: 'isaiah' })).toEqual([]);

    expect((await store.lookup(358, { limit: 10, section: 'torah' })).map((e) => e.text)).toEqual(['משיח', 'נחש']);
    expect(await store.lookup(358, { limit: 10, section: 'neviim' })).toEqual([]);

    expect((await store.lookup(358, { limit: 10, parshiyos: ['shemot'] })).map((e) => e.text)).toEqual(['משיח']);
    expect((await store.lookup(358, { limit: 10, parshiyos: ['bereshit'] })).map((e) => e.text)).toEqual(['נחש']);
    expect(await store.lookup(358, { limit: 10, parshiyos: ['no-such-parsha'] })).toEqual([]);
    expect((await store.lookup(358, { limit: 10, parshiyos: ['bereshit', 'shemot'] })).map((e) => e.text)).toEqual(['משיח', 'נחש']);
    expect((await store.lookup(358, { limit: 10, book: 'genesis', parshiyos: ['bereshit', 'shemot'] })).map((e) => e.text)).toEqual(['נחש']);

    expect((await store.lookup(913, { limit: 10, words: 1, includeRepeats: true })).length).toBe(2);
    expect(await store.lookup(913, { limit: 10, words: 2 })).toEqual([]);
    expect((await store.lookup(1116, { limit: 10, words: 2 })).map((e) => e.text)).toEqual(['בראשית ברא']);
  });

  it('lookup treats LIKE wildcards in a filter as plain text', async () => {
    expect(await store.lookup(358, { limit: 10, book: '%' })).toEqual([]);
    expect(await store.lookup(358, { limit: 10, book: '_' })).toEqual([]);
  });

  it('skips to an offset and counts every row of a value, with the same filters', async () => {
    expect((await store.lookup(358, { limit: 1, offset: 1 })).map((e) => e.text)).toEqual(['נחש']);
    expect(await store.lookup(358, { limit: 10, offset: 2 })).toEqual([]);
    expect((await store.lookupMethod('standard', 358, { limit: 1, offset: 1 })).map((r) => r.text)).toEqual(['נחש']);
    expect(await store.countByValue('kolel', [914, 1117, 5], {})).toEqual([1, (await store.lookupMethod('kolel', 1117, { limit: 100 })).length, 0]);

    const filters: Omit<LookupFilter, 'limit' | 'offset'>[] = [
      {}, { includeRepeats: true }, { book: 'genesis' }, { section: 'neviim' }, { parshiyos: ['shemot'] }, { parshiyos: [] }, { words: 1 },
    ];
    for (const f of filters) {
      const values = [913, 999, 358];
      const lengths = async (read: (value: number) => Promise<unknown[]>) => (await Promise.all(values.map(read))).map((r) => r.length);
      expect(await store.countByValue('standard', values, f)).toEqual(await lengths((v) => store.lookup(v, { ...f, limit: 1000 })));
      expect(await store.countByValue('kolel', values, f)).toEqual(await lengths((v) => store.lookupMethod('kolel', v, { ...f, limit: 1000 })));
    }
  }, 30_000); // about a hundred reads one after another: slow on D1 when the machine is busy

  it('lookupMethod reads the requested method and value', async () => {
    const rows = await store.lookupMethod('standard', 913, { limit: 10 });
    expect(rows).toEqual([
      { method: 'standard', value: 913, text: 'בראשית', kind: 'sequence', words: 1, book: 'genesis', chapter: 1, verse: 1, isUnit: true, occurrences: 2 },
    ]);
    expect((await store.lookupMethod('kolel', 914, { limit: 10 })).map((r) => r.text)).toEqual(['בראשית']);
    expect(await store.lookupMethod('standard', 914, { limit: 10 })).toEqual([]);
    expect(await store.lookupMethod('kolel', 1117, { limit: 10 })).toEqual([
      { method: 'kolel', value: 1117, text: 'בראשית ברא', kind: 'sequence', words: 2, book: 'genesis', chapter: 1, verse: 1, isUnit: false, occurrences: 1 },
    ]);
  });

  it('lookupMethod applies every lookup filter in SQL', async () => {
    const all = await store.lookupMethod('standard', 358, { limit: 10 });
    expect(all.map((r) => r.text)).toEqual(['משיח', 'נחש']);
    expect((await store.lookupMethod('standard', 358, { limit: 10, book: 'exodus' })).map((r) => r.text)).toEqual(['משיח']);
    expect((await store.lookupMethod('standard', 358, { limit: 10, book: 'genesis' })).map((r) => r.text)).toEqual(['נחש']);
    expect((await store.lookupMethod('standard', 358, { limit: 10, section: 'torah' })).map((r) => r.text)).toEqual(['משיח', 'נחש']);
    expect(await store.lookupMethod('standard', 358, { limit: 10, section: 'neviim' })).toEqual([]);
    expect((await store.lookupMethod('standard', 358, { limit: 10, parshiyos: ['shemot'] })).map((r) => r.text)).toEqual(['משיח']);
    expect((await store.lookupMethod('standard', 358, { limit: 10, parshiyos: ['bereshit'] })).map((r) => r.text)).toEqual(['נחש']);
    expect(await store.lookupMethod('standard', 358, { limit: 10, parshiyos: ['no-such-parsha'] })).toEqual([]);
    expect((await store.lookupMethod('standard', 358, { limit: 10, words: 1 })).map((r) => r.text)).toEqual(['משיח', 'נחש']);
    expect(await store.lookupMethod('standard', 358, { limit: 10, words: 2 })).toEqual([]);
    expect((await store.lookupMethod('standard', 358, { limit: 1 })).map((r) => r.text)).toEqual(['משיח']);
  });

  it('valueStats reports the row counts and the size of the index', async () => {
    expect(await store.valueStats(358)).toEqual({ value: 358, distinctTexts: 2, totalRows: 3, allDistinctTexts: 5 });
    expect(await store.valueStats(777)).toEqual({ value: 777, distinctTexts: 0, totalRows: 0, allDistinctTexts: 5 });
  });

  it('valueStatsMany keeps the order asked, keeps stats for absent values at zero and chunks over 100 values', async () => {
    expect(await store.valueStatsMany([913, 777, 358])).toEqual([
      { value: 913, distinctTexts: 1, totalRows: 2, allDistinctTexts: 5 },
      { value: 777, distinctTexts: 0, totalRows: 0, allDistinctTexts: 5 },
      { value: 358, distinctTexts: 2, totalRows: 3, allDistinctTexts: 5 },
    ]);
    expect(await store.valueStatsMany([])).toEqual([]);
    const many = Array.from({ length: 120 }, (_, i) => (i === 119 ? 358 : 100000 + i));
    const got = await store.valueStatsMany(many);
    expect(got).toHaveLength(120);
    expect(got[119]).toEqual({ value: 358, distinctTexts: 2, totalRows: 3, allDistinctTexts: 5 });
    expect(got[0]).toEqual({ value: 100000, distinctTexts: 0, totalRows: 0, allDistinctTexts: 5 });
  });

  it('findText returns the non-repeat row for an exact text', async () => {
    const row = await store.findText('נחש');
    expect(row?.value).toBe(358);
    expect(row?.rank).toBe(2);
    expect(row?.isRepeat).toBe(false);
    expect(row?.text).toBe('נחש');
    expect(await store.findText('בראשית')).toMatchObject({ value: 913, rank: 1, kind: 'sequence' });
    expect(await store.findText('משיח')).toMatchObject({ value: 358, rank: 1 });
    expect(await store.findText('בראשית ברא אלהים')).toMatchObject({ value: 1202, kind: 'verse', words: 3 });
  });

  it('findText treats LIKE wildcards as plain text', async () => {
    expect(await store.findText('%')).toBeNull();
    expect(await store.findText('_')).toBeNull();
    expect(await store.findText('%ראשית')).toBeNull();
  });

  it('verse, chapter read by book, chapter and verse', async () => {
    const v = await store.verse('genesis', 1, 1);
    expect(v).toEqual({
      id: 1, book: 'genesis', chapter: 1, verse: 1, parsha: 'bereshit',
      text: 'בראשית ברא אלהים', textMarked: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים',
      value: 1202, firstLetters: 'בבא', lastLetters: 'תאמ',
    });
    expect(await store.verse('genesis', 1, 9)).toBeNull();
    expect((await store.chapter('genesis', 1)).map((r) => r.verse)).toEqual([1, 2]);
    expect(await store.chapter('genesis', 9)).toEqual([]);
  });

  it('english returns the text in the order asked and null for a ref with no row', async () => {
    const refs = [
      { book: 'exodus', chapter: 1, verse: 1 },
      { book: 'genesis', chapter: 1, verse: 1 },
      { book: 'genesis', chapter: 1, verse: 9 },
      { book: 'genesis', chapter: 1, verse: 2 },
      { book: 'joshua', chapter: 21, verse: 36 },
      { book: 'genesis', chapter: 2, verse: 1 },
    ];
    expect(await store.english(refs)).toEqual([
      'NOW THESE are the names of the sons of Israel, who came into Egypt with Jacob; every man came with his household:',
      'In the beginning God created the heaven and the earth.',
      null,
      'Now the earth was unformed and void, and darkness was upon the face of the deep; and the spirit of God hovered over the face of the waters.',
      null,
      'And the heaven and the earth were finished, and all the host of them.',
    ]);
    expect(await store.english([])).toEqual([]);
    expect(await store.english([{ book: 'genesis', chapter: 1, verse: 1 }])).toEqual([
      'In the beginning God created the heaven and the earth.',
    ]);
  });

  it('english keeps order and length across more than 100 refs', async () => {
    const refs = Array.from({ length: 250 }, (_, i) => ({ book: 'genesis', chapter: 1, verse: 500 + i }));
    refs[0] = { book: 'genesis', chapter: 1, verse: 1 };
    refs[33] = { book: 'genesis', chapter: 1, verse: 2 };
    refs[120] = { book: 'exodus', chapter: 1, verse: 1 };
    refs[121] = { book: 'genesis', chapter: 1, verse: 1 };
    refs[249] = { book: 'genesis', chapter: 2, verse: 1 };
    const got = await store.english(refs);
    expect(got).toHaveLength(250);
    expect(got[0]).toBe('In the beginning God created the heaven and the earth.');
    expect(got[33]).toBe(
      'Now the earth was unformed and void, and darkness was upon the face of the deep; and the spirit of God hovered over the face of the waters.',
    );
    expect(got[120]).toBe(
      'NOW THESE are the names of the sons of Israel, who came into Egypt with Jacob; every man came with his household:',
    );
    expect(got[121]).toBe('In the beginning God created the heaven and the earth.');
    expect(got[249]).toBe('And the heaven and the earth were finished, and all the host of them.');
    const hits = got.map((t, i) => (t === null ? -1 : i)).filter((i) => i >= 0);
    expect(hits).toEqual([0, 33, 120, 121, 249]);
  });

  it('phrasePlaces lists every place of one text, and no other text of the same value', async () => {
    const places = await store.phrasePlaces(358, 'משיח');
    expect(places.map((p) => `${p.book} ${p.chapter}:${p.verse} ${p.reading}`).sort()).toEqual([
      'exodus 1:1 ksiv',
      'genesis 1:1 kri',
    ]);
    expect(await store.phrasePlaces(358, 'שטן')).toEqual([]);
  });

  it('versesAt returns the verses asked for, across more than 100 refs, and skips missing ones', async () => {
    const refs = Array.from({ length: 150 }, (_, i) => ({ book: 'genesis', chapter: 1, verse: 500 + i }));
    refs[0] = { book: 'genesis', chapter: 1, verse: 2 };
    refs[140] = { book: 'exodus', chapter: 1, verse: 1 };
    expect((await store.versesAt(refs)).map((v) => v.id).sort()).toEqual([2, 4]);
    expect(await store.versesAt([])).toEqual([]);
  });

  it('versesInParsha returns every verse of the parsha in order', async () => {
    expect((await store.versesInParsha('bereshit')).map((r) => r.id)).toEqual([1, 2, 3]);
    expect((await store.versesInParsha('shemot')).map((r) => r.id)).toEqual([4]);
    expect(await store.versesInParsha('nowhere')).toEqual([]);
  });

  it('versesByEnds matches the first and last letter with finals folded', async () => {
    expect((await store.versesByEnds('ב', 'מ', 10)).map((r) => r.id)).toEqual([1]);
    expect((await store.versesByEnds('ב', 'ם', 10)).map((r) => r.id)).toEqual([1]);
    expect((await store.versesByEnds('ו', 'ץ', 10)).map((r) => r.id)).toEqual([3]);
    expect((await store.versesByEnds('ו', 'י', 10)).map((r) => r.id)).toEqual([4]);
    expect(await store.versesByEnds('ב', 'י', 10)).toEqual([]);
    expect(await store.versesByEnds('', 'י', 10)).toEqual([]);
    expect((await store.versesByEnds('ו', 'י', 1)).length).toBe(1);
  });

  it('acrostic finds a substring of the first or last letters, finals folded', async () => {
    expect((await store.acrostic('בב', 'first', 10)).map((r) => r.id)).toEqual([1]);
    expect((await store.acrostic('והת', 'first', 10)).map((r) => r.id)).toEqual([2]);
    expect((await store.acrostic('אמ', 'last', 10)).map((r) => r.id)).toEqual([1]);
    expect((await store.acrostic('צהו', 'last', 10)).map((r) => r.id)).toEqual([2]);
    expect((await store.acrostic('ץהו', 'last', 10)).map((r) => r.id)).toEqual([2]);
    expect(await store.acrostic('בב', 'last', 10)).toEqual([]);
    expect(await store.acrostic('', 'first', 10)).toEqual([]);
    expect(await store.acrostic('%', 'first', 10)).toEqual([]);
    expect(await store.acrostic('_', 'first', 10)).toEqual([]);
    expect((await store.acrostic('ו', 'first', 2)).length).toBe(2);
  });

  it('bookLetters returns the folded letters and where each verse starts', async () => {
    const res = await store.bookLetters('genesis');
    expect(res.letters.length).toBe(41);
    expect(res.letters).toBe('בראשיתבראאלהיםוהארצהיתהתהוויכלוהשמיםוהארץ');
    expect(res.verseStarts).toEqual([
      { chapter: 1, verse: 1, at: 0 },
      { chapter: 1, verse: 2, at: 14 },
      { chapter: 2, verse: 1, at: 26 },
    ]);
    expect(await store.bookLetters('exodus')).toEqual({ letters: '', verseStarts: [] });
  });

  it('baalHaturim filters by verse, word and gematria flag, and gives each comment its own verse', async () => {
    const all = await store.baalHaturim({ limit: 10 });
    expect(all.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(all[1]).toEqual({
      id: 2, verseId: 1, text: 'ברא אלהים בגימטריא אלף', mentionsGematria: true,
      book: 'genesis', chapter: 1, verse: 1,
    });
    expect(all[2]).toMatchObject({ id: 3, verseId: 4, book: 'exodus', chapter: 1, verse: 1 });

    expect((await store.baalHaturim({ verseId: 1, limit: 10 })).map((r) => r.id)).toEqual([1, 2]);
    expect((await store.baalHaturim({ text: 'אלהים', limit: 10 })).map((r) => r.id)).toEqual([2]);
    expect((await store.baalHaturim({ text: 'אלהים', verseId: 4, limit: 10 })).map((r) => r.id)).toEqual([]);
    expect((await store.baalHaturim({ onlyGematria: true, limit: 10 })).map((r) => r.id)).toEqual([2]);
    expect((await store.baalHaturim({ verseId: 4, onlyGematria: true, limit: 10 })).length).toBe(0);
    expect((await store.baalHaturim({ limit: 2 })).map((r) => r.id)).toEqual([1, 2]);
  });

  it('baalHaturim searches text_plain as whole words, so a fragment and wildcards do not match', async () => {
    expect(await store.baalHaturim({ text: '%', limit: 10 })).toEqual([]);
    expect(await store.baalHaturim({ text: '___', limit: 10 })).toEqual([]);
    expect((await store.baalHaturim({ text: 'בגימטריא', limit: 10 })).length).toBe(1);
    expect((await store.baalHaturim({ text: 'בגימטר', limit: 10 })).length).toBe(0);
    expect((await store.baalHaturim({ text: 'אלהים', limit: 10 })).length).toBe(1);
    expect(await store.baalHaturim({ text: '123', limit: 10 })).toEqual([]);
  });

  it('daf returns the amudim of the daf and keeps the approximate flag', async () => {
    const rows = await store.daf('berakhot', 2);
    expect(rows.map((r) => [r.ref, r.amud, r.approximate])).toEqual([
      ['berakhot-2a', 'a', false],
      ['berakhot-2b', 'b', false],
    ]);
    const kinnim = await store.daf('kinnim', 23);
    expect(kinnim).toEqual([
      { ref: 'kinnim-23a', tractate: 'kinnim', daf: 23, amud: 'a', text: 'קינים אינן אלא על הטומאה', approximate: true },
    ]);
    expect(await store.daf('berakhot', 3)).toEqual([]);
  });

  it('meta returns every key and value', async () => {
    expect(await store.meta()).toEqual({ corpus: 'Miqra al pi haMesorah', distinct_texts: '5' });
  });

  it('lookup reads only the value range', async () => {
    const plan = await b.explain(queries.lookupQuery(358, { limit: 20 })!);
    expect(plan.join('\n')).toMatch(/SEARCH e /);
    expect(plan.join('\n')).not.toMatch(/SCAN/);
  });

  it('verse reads only the (book, chapter, verse) index', async () => {
    const plan = await b.explain(queries.verseQuery('genesis', 1, 1));
    expect(plan.join('\n')).toMatch(/SEARCH verses/);
    expect(plan.join('\n')).not.toMatch(/SCAN/);
  });

  it('english reads only the english primary key', async () => {
    const plan = await b.explain(queries.englishQuery([{ book: 'genesis', chapter: 1, verse: 1 }, { book: 'exodus', chapter: 1, verse: 1 }])!);
    expect(plan.join('\n')).toMatch(/SEARCH english USING PRIMARY KEY/);
    expect(plan.join('\n')).not.toMatch(/SCAN english/);
  });

  it('phrasePlaces reads only the value range and versesAt only the verse index', async () => {
    const places = (await b.explain(queries.phrasePlacesQuery(358, 'משיח'))).join('\n');
    expect(places).toMatch(/SEARCH entries USING PRIMARY KEY/);
    expect(places).not.toMatch(/SCAN/);
    const verses = (await b.explain(queries.versesAtQuery([{ book: 'genesis', chapter: 1, verse: 1 }])!)).join('\n');
    expect(verses).toMatch(/SEARCH verses USING INDEX idx_verses_ref/);
    expect(verses).not.toMatch(/SCAN verses/);
  });

  it('parsha reads only the parsha index', async () => {
    const plan = await b.explain(queries.parshaQuery('bereshit'));
    expect(plan.join('\n')).toMatch(/SEARCH verses/);
    expect(plan.join('\n')).not.toMatch(/SCAN/);
  });

  it('findText reads the text key and then the entry key', async () => {
    const plan = await b.explain(queries.findTextQuery('בראשית'));
    expect(plan.join('\n')).toMatch(/SEARCH t USING PRIMARY KEY/);
    expect(plan.join('\n')).toMatch(/SEARCH e USING PRIMARY KEY/);
    expect(plan.join('\n')).not.toMatch(/SCAN/);
  });
});

describe.each(backends)('%s nearestValues', (_name, make) => {
  let backend: Backend;
  beforeAll(async () => {
    backend = await make();
  }, 60_000);
  afterAll(async () => {
    await backend.dispose();
  });

  it('finds the closest standard value on each side that passes the filter', async () => {
    const filter = { limit: 1, book: 'genesis' };
    const has = async (value: number) => (await backend.store.lookup(value, filter)).length > 0;
    let below = 344;
    while (below > 0 && !(await has(below))) below--;
    let above = 346;
    while (above < 1_000 && !(await has(above))) above++;
    expect(await backend.store.nearestValues('standard', 345, filter)).toEqual([below, above].filter((value) => value > 0));
  }, 30_000);

  // The fixture's kolel rows are 914 and 1117.
  it('does the same for another method', async () => {
    expect(await backend.store.nearestValues('kolel', 1000, { limit: 1, book: 'genesis' })).toEqual([914, 1117]);
  });

  it('returns nothing when the filter can match nothing', async () => {
    const filter = { limit: 1, book: 'genesis', parshiyos: ['beshalach'] };
    expect(await backend.store.nearestValues('standard', 345, filter)).toEqual([]);
  });
});
