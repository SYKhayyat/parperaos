import { describe, expect, it, vi } from 'vitest';
import type { IndexStore } from '@parperaos/core';
import { memoryStore } from '@parperaos/engines/testing';
import { createApp } from './app';

const KEY = 'ClassKey_Test_1';
const NOW = () => new Date('2026-12-24T15:00:00Z');

function store(): IndexStore {
  return memoryStore();
}

const app = createApp({ store: store(), apiKey: KEY, now: NOW });

const auth = { authorization: `Bearer ${KEY}` };

async function get(path: string): Promise<Response> {
  return app.request(path, { headers: auth });
}

async function errorOf(res: Response): Promise<{ code: string; message: string; hint: string }> {
  const body = (await res.json()) as { error: { code: string; message: string; hint: string } };
  expect(typeof body.error.code).toBe('string');
  expect(typeof body.error.message).toBe('string');
  expect(typeof body.error.hint).toBe('string');
  expect(body.error.hint.length).toBeGreaterThan(0);
  return body.error;
}

const GOOD: [string, string][] = [
  ['lookup by word', '/v1/lookup?q=משה'],
  ['lookup by an English name', '/v1/lookup?q=Moshe'],
  ['breakdown by an English name', '/v1/breakdown?q=Moshe'],
  ['check with an English name', '/v1/check?claim=Moshe%20%3D%20345'],
  ['connect English names', '/v1/connect?names=Moshe,Aharon'],
  ['combine English names', '/v1/combine?names=Moshe,Aharon&parsha=bereshit'],
  ['name-pasuk English name', '/v1/name-pasuk?name=Sarah'],
  ['simcha English name', '/v1/simcha?names=Moshe&date=2026-12-24'],
  ['acrostic English letters', '/v1/acrostic?letters=Elul'],
  ['daf English q', '/v1/daf?q=Moshe&date=2026-12-24'],
  ['today English q', '/v1/today?q=Sarah&date=2026-12-24'],
  ['lookup by number', '/v1/lookup?q=345'],
  ['lookup in this week\'s parsha', '/v1/lookup?q=345&parsha=this%20week&il=true'],
  ['lookup with filters', '/v1/lookup?q=משה&section=torah&words=1&limit=5'],
  ['lookup with a book name and a parsha alias', '/v1/lookup?q=358&book=Genesis&parsha=Bereishis'],
  ['lookup with a method', '/v1/lookup?q=משה&method=standard'],
  ['lookup by arithmetic', `/v1/lookup?q=${encodeURIComponent('(משה + אב) × 2 - 1')}`],
  ['check with parentheses and division', `/v1/check?claim=${encodeURIComponent('(משה + אב) / 2 = 174')}`],
  ['breakdown', '/v1/breakdown?q=משה'],
  ['check', '/v1/check?claim=משה%20%3D%20345'],
  ['solve', '/v1/solve?equation=משה%20%2B%20%3F%20%3D%20תורה'],
  ['connect', '/v1/connect?names=משה,אהרן'],
  ['combine', '/v1/combine?names=משה,אהרן&parsha=bereshit'],
  ['name-pasuk', '/v1/name-pasuk?name=משה'],
  ['simcha', '/v1/simcha?names=משה&date=2026-12-24'],
  ['acrostic', '/v1/acrostic?letters=אלול'],
  ['phrase', '/v1/phrase?q=בראשית%20ברא'],
  ['phrase in English letters', '/v1/phrase?q=Moshe'],
  ['lookup second page', '/v1/lookup?q=358&offset=1&limit=1'],
  ['solve second page', '/v1/solve?equation=358%20=%20?&offset=1&limit=1'],
  ['phrase past the last page', '/v1/phrase?q=בראשית&offset=50&limit=1'],
  ['skips', '/v1/skips?word=תורה&book=genesis'],
  ['verse', '/v1/verse?ref=Genesis%201:1'],
  ['baal-haturim', '/v1/baal-haturim?ref=Genesis%201:1'],
  ['daf by date', '/v1/daf?date=2026-12-24'],
  ['daf by ref', '/v1/daf?ref=Temurah%204'],
  ['daf with a query', '/v1/daf?date=2026-12-24&q=משה'],
  ['today', '/v1/today?date=2026-12-24'],
  ['today with a name', '/v1/today?date=2026-12-24&q=משה'],
  ['health', '/v1/health'],
  ['index', '/'],
  ['openapi', '/v1/openapi.json'],
];

const BAD: [string, string, string][] = [
  ['missing q', '/v1/lookup', 'missing_parameter'],
  ['empty q', '/v1/lookup?q=', 'missing_parameter'],
  ['a division that is not exact', `/v1/lookup?q=${encodeURIComponent('משה / 2')}`, 'bad_expression'],
  ['a result below one', `/v1/lookup?q=${encodeURIComponent('אב - משה')}`, 'number_out_of_range'],
  ['repeated q', '/v1/lookup?q=משה&q=תורה', 'bad_parameter'],
  ['unknown parameter', '/v1/lookup?q=משה&width=3', 'bad_parameter'],
  ['limit not a number', '/v1/lookup?q=משה&limit=many', 'bad_parameter'],
  ['limit zero', '/v1/lookup?q=משה&limit=0', 'bad_parameter'],
  ['limit over 100', '/v1/lookup?q=משה&limit=101', 'bad_parameter'],
  ['words over 5', '/v1/lookup?q=משה&words=9', 'bad_parameter'],
  ['unknown section', '/v1/lookup?q=משה&section=gemara', 'bad_parameter'],
  ['zero', '/v1/lookup?q=0', 'number_out_of_range'],
  ['decimal', '/v1/lookup?q=1.5', 'not_whole_number'],
  ['mixed query', '/v1/lookup?q=משה1', 'mixed_query'],
  ['too long', '/v1/lookup?q=' + 'א'.repeat(101), 'too_long'],
  ['unknown method', '/v1/lookup?q=משה&method=magic', 'unknown_method'],
  ['claim without a side', '/v1/check?claim=משה', 'bad_claim'],
  ['claim missing', '/v1/check', 'missing_parameter'],
  ['equation with no gap', '/v1/solve?equation=משה%2B1%3D346', 'bad_claim'],
  ['connect one name', '/v1/connect?names=משה', 'bad_parameter'],
  ['connect missing', '/v1/connect', 'missing_parameter'],
  ['combine no place', '/v1/combine?names=משה,אהרן', 'bad_parameter'],
  ['combine bad chapter', '/v1/combine?names=משה,אהרן&book=genesis&chapter=x', 'bad_parameter'],
  ['simcha bad date', '/v1/simcha?names=משה&date=2026-13-40', 'bad_date'],
  ['simcha bad il', '/v1/simcha?names=משה&il=maybe', 'bad_parameter'],
  ['simcha bad occasion', '/v1/simcha?names=משה&occasion=party', 'bad_parameter'],
  ['simcha bad age', '/v1/simcha?names=משה&age=0', 'bad_parameter'],
  ['acrostic too short', '/v1/acrostic?letters=א', 'bad_parameter'],
  ['acrostic bad end', '/v1/acrostic?letters=אלול&end=middle', 'bad_parameter'],
  ['phrase missing q', '/v1/phrase', 'missing_parameter'],
  ['phrase of a number', '/v1/phrase?q=345', 'bad_parameter'],
  ['phrase of letters with digits', '/v1/phrase?q=moshe1', 'mixed_query'],
  ['phrase limit over 100', '/v1/phrase?q=משה&limit=101', 'bad_parameter'],
  ['lookup negative offset', '/v1/lookup?q=משה&offset=-1', 'bad_parameter'],
  ['solve offset not whole', '/v1/solve?equation=358%20=%20?&offset=1.5', 'bad_parameter'],
  ['phrase negative offset', '/v1/phrase?q=משה&offset=-1', 'bad_parameter'],
  ['skips word too short', '/v1/skips?word=א&book=genesis', 'bad_parameter'],
  ['skips unknown book', '/v1/skips?word=תורה&book=nowhere', 'bad_reference'],
  ['skips bad max_skip', '/v1/skips?word=תורה&book=genesis&max_skip=1', 'bad_parameter'],
  ['verse bad ref', '/v1/verse?ref=Nonsense%201:99', 'bad_reference'],
  ['verse missing ref', '/v1/verse', 'missing_parameter'],
  ['baal-haturim with nothing', '/v1/baal-haturim', 'missing_parameter'],
  ['baal-haturim bad ref', '/v1/baal-haturim?ref=Nonsense%201:99', 'bad_reference'],
  ['daf bad date', '/v1/daf?date=tomorrow', 'bad_date'],
  ['daf ref and date', '/v1/daf?ref=Temurah%204&date=2026-12-24', 'bad_parameter'],
  ['daf bad ref', '/v1/daf?ref=Nowhere%208', 'bad_reference'],
  ['today bad tz', '/v1/today?date=2026-12-24&tz=Mars/Olympus', 'bad_parameter'],
  ['today bad date', '/v1/today?date=2026-02-30', 'bad_date'],
];

describe('routes answer good input with 200 JSON', () => {
  for (const [name, path] of GOOD) {
    it(name, async () => {
      const res = await get(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(res.headers.get('cache-control')).toBe('private, no-store');
      expect(res.headers.get('access-control-allow-origin')).toBe('*');
      const body = (await res.json()) as Record<string, unknown>;
      expect(body).toBeTypeOf('object');
    });
  }
});

describe('bad input is a 400 with a code and a hint', () => {
  for (const [name, path, code] of BAD) {
    it(name, async () => {
      const res = await get(path);
      expect(res.status, name).toBe(400);
      const error = await errorOf(res);
      expect(error.code, name).toBe(code);
    });
  }
});

describe('English spellings are read as Hebrew and the answer says which spelling was assumed', () => {
  it('reads Moshe as משה with value 345 and a Read note', async () => {
    const res = await get('/v1/lookup?q=Moshe');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      text: string;
      value: number;
      assumed: { typed: string; used: string; value: number; from: string; others: { hebrew: string; value: number }[] }[];
      notes: string[];
    };
    expect(body.text).toBe('משה');
    expect(body.value).toBe(345);
    expect(body.assumed).toHaveLength(1);
    expect(body.assumed[0]).toMatchObject({ typed: 'Moshe', used: 'משה', value: 345, from: 'name_list' });
    expect(Array.isArray(body.assumed[0].others)).toBe(true);
    expect(body.notes).toContain('Read "Moshe" as משה (345).');
  });

  it('reads Sarah as שרה with value 505', async () => {
    const res = await get('/v1/name-pasuk?name=Sarah');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      name: string;
      assumed: { typed: string; used: string; value: number; from: string }[];
    };
    expect(body.name).toBe('שרה');
    expect(body.assumed[0]).toMatchObject({ typed: 'Sarah', used: 'שרה', value: 505, from: 'name_list' });
  });

  it('gives one assumed item per name in connect and simcha', async () => {
    const connect = (await (await get('/v1/connect?names=Moshe,Aharon')).json()) as {
      names: { text: string; value: number }[];
      assumed: { typed: string; used: string; value: number }[];
      notes: string[];
    };
    expect(connect.names.map((n) => n.text)).toEqual(['משה', 'אהרן']);
    expect(connect.assumed.map((a) => a.typed)).toEqual(['Moshe', 'Aharon']);
    expect(connect.notes).toContain('Read "Moshe" as משה (345).');

    const simcha = (await (await get('/v1/simcha?names=Sarah&date=2026-12-24')).json()) as {
      names: { text: string; value: number }[];
      assumed: { typed: string; used: string; value: number }[];
    };
    expect(simcha.names[0]).toEqual({ text: 'שרה', value: 505 });
    expect(simcha.assumed[0]).toMatchObject({ typed: 'Sarah', used: 'שרה', value: 505 });
  });

  it('reads English in breakdown, check, acrostic, daf and today', async () => {
    const cases: [string, (body: { assumed?: { used: string; value: number }[] }) => void][] = [
      ['/v1/breakdown?q=Moshe', (b) => expect(b.assumed?.[0]).toMatchObject({ used: 'משה', value: 345 })],
      ['/v1/check?claim=Moshe%20%3D%20345', (b) => expect(b.assumed?.[0]).toMatchObject({ used: 'משה', value: 345 })],
      ['/v1/acrostic?letters=Elul', (b) => expect(b.assumed?.[0]).toMatchObject({ used: 'אלול' })],
      ['/v1/combine?names=Moshe,Aharon&parsha=bereshit', (b) => expect(b.assumed?.map((a) => a.used)).toEqual(['משה', 'אהרן'])],
      ['/v1/phrase?q=Moshe', (b) => expect(b.assumed?.[0]).toMatchObject({ used: 'משה', value: 345 })],
      ['/v1/daf?q=Moshe&date=2026-12-24', (b) => expect(b.assumed?.[0]).toMatchObject({ used: 'משה', value: 345 })],
      ['/v1/today?q=Sarah&date=2026-12-24', (b) => expect(b.assumed?.[0]).toMatchObject({ used: 'שרה', value: 505 })],
    ];
    for (const [path, check] of cases) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      check((await res.json()) as { assumed?: { used: string; value: number }[] });
    }
  });

  it('carries no assumed for Hebrew or number input', async () => {
    for (const path of ['/v1/lookup?q=משה', '/v1/lookup?q=345', '/v1/breakdown?q=משה', '/v1/name-pasuk?name=שרה']) {
      const body = (await (await get(path)).json()) as Record<string, unknown>;
      expect('assumed' in body, path).toBe(false);
    }
  });

  it('rejects mixed letters, digits with letters, nothing to transliterate, solve and skips with a 400 and a hint', async () => {
    const bad = [
      '/v1/lookup?q=משהa',
      '/v1/lookup?q=Moshe1',
      '/v1/lookup?q=!!!',
      '/v1/breakdown?q=abc123',
      '/v1/connect?names=Moshe,abc123',
      '/v1/combine?names=Moshe,abc123&parsha=bereshit',
      '/v1/name-pasuk?name=abc123',
      '/v1/solve?equation=Moshe%20%2B%20%3F%20%3D%20תורה',
      '/v1/skips?word=Moshe&book=genesis',
    ];
    for (const path of bad) {
      const res = await get(path);
      expect(res.status, path).toBe(400);
      const error = await errorOf(res);
      expect(error.hint.length, path).toBeGreaterThan(0);
    }
  });
});

describe('the API-level bad input codes', () => {
  it('names the allowed parameters on an unknown one', async () => {
    const res = await get('/v1/lookup?q=משה&width=3');
    const error = await errorOf(res);
    expect(error.code).toBe('bad_parameter');
    expect(error.hint).toContain('q');
    expect(error.hint).toContain('limit');
  });

  it('rejects a query string over 2,000 characters', async () => {
    const res = await get('/v1/lookup?q=משה&book=' + 'a'.repeat(2000));
    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe('bad_parameter');
    expect(error.hint).toContain('2000');
  });

  it('rejects a repeated parameter even when both values are empty', async () => {
    const res = await get('/v1/lookup?q=&q=');
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe('bad_parameter');
  });

  it('treats an empty parameter as missing', async () => {
    const res = await get('/v1/lookup?q=&limit=5');
    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe('missing_parameter');
  });
});

describe('arithmetic lookup', () => {
  it('reads an encoded plus and reports the terms and result', async () => {
    const res = await get(`/v1/lookup?q=${encodeURIComponent('משה + אב')}`);
    const body = (await res.json()) as { value: number; expression: unknown };
    expect(body.value).toBe(348);
    expect(body.expression).toEqual({
      text: 'משה + אב',
      terms: [
        { text: 'משה', value: 345 },
        { text: 'אב', value: 3 },
      ],
      result: 348,
    });
  });
});

describe('routing', () => {
  it('answers an unknown path with 404 not_found', async () => {
    const res = await get('/v1/nope');
    expect(res.status).toBe(404);
    expect((await errorOf(res)).code).toBe('not_found');
  });

  it('answers HEAD with the headers and no body', async () => {
    const res = await app.request('/v1/health', { method: 'HEAD', headers: auth });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.text()).toBe('');
  });

  it('lists every route in the index with an example', async () => {
    const body = (await (await get('/')).json()) as {
      routes: { route: string; example: string }[];
    };
    const paths = body.routes.map((r) => r.route);
    for (const path of [
      '/v1/lookup',
      '/v1/breakdown',
      '/v1/check',
      '/v1/solve',
      '/v1/connect',
      '/v1/combine',
      '/v1/name-pasuk',
      '/v1/simcha',
      '/v1/acrostic',
      '/v1/phrase',
      '/v1/skips',
      '/v1/verse',
      '/v1/baal-haturim',
      '/v1/daf',
      '/v1/today',
      '/v1/health',
    ]) {
      expect(paths).toContain(path);
    }
    for (const route of body.routes) {
      expect(route.example.startsWith('/v1/') || route.example === '/').toBe(true);
    }
  });

  it('reports health with the corpus and its counts', async () => {
    const body = (await (await get('/v1/health')).json()) as {
      ok: boolean;
      corpus: string | null;
      counts: Record<string, number>;
    };
    expect(body.ok).toBe(true);
    expect(body.corpus).toContain('Girsa');
    expect(body.counts).toBeTypeOf('object');
  });

  it('passes on the numeric facts the store keeps in meta as counts', async () => {
    const counting = {
      ...(memoryStore() as object),
      meta: async () => ({ corpus: 'test corpus', verses: '23213', books: '39', built_at: '2026-12-24' }),
    } as unknown as IndexStore;
    const withCounts = createApp({ store: counting, apiKey: KEY, now: NOW });
    const res = await withCounts.request('/v1/health', { headers: auth });
    const body = (await res.json()) as { ok: boolean; corpus: string; counts: Record<string, number> };
    expect(body).toEqual({ ok: true, corpus: 'test corpus', counts: { verses: 23213, books: 39 } });
  });

  it('takes its row counts from the meta keys rows_entries, rows_verses and distinct_texts', async () => {
    const counting = {
      ...(memoryStore() as object),
      meta: async () => ({ corpus: 'test corpus', rows_entries: '900000', rows_verses: '23213', distinct_texts: '305000' }),
    } as unknown as IndexStore;
    const withCounts = createApp({ store: counting, apiKey: KEY, now: NOW });
    const body = (await (await withCounts.request('/v1/health', { headers: auth })).json()) as {
      ok: boolean;
      counts: Record<string, number>;
    };
    expect(body.counts).toEqual({ rows_entries: 900000, rows_verses: 23213, distinct_texts: 305000 });
  });

  it('never puts a local path in the health response', async () => {
    const leaky = {
      ...(memoryStore() as object),
      meta: async () => ({
        corpus: '/home/shaul/data/index.sqlite',
        source_path: '/home/shaul/projects/parperaos/data/index.sqlite',
        rows_entries: '900000',
      }),
    } as unknown as IndexStore;
    const withLeak = createApp({ store: leaky, apiKey: KEY, now: NOW });
    const res = await withLeak.request('/v1/health', { headers: auth });
    const text = await res.text();
    expect(text).not.toContain('/home/');
    expect(JSON.parse(text)).toEqual({ ok: true, corpus: null, counts: { rows_entries: 900000 } });
  });
});

describe('a failing store', () => {
  function brokenStore(): IndexStore {
    const fail = async () => {
      throw new Error('SQLITE_BUSY: database is locked at /var/db/parperaos.sqlite');
    };
    return {
      lookup: fail,
      lookupMethod: fail,
      valueStats: fail,
      findText: fail,
      verse: fail,
      versesInParsha: fail,
      chapter: fail,
      versesByEnds: fail,
      acrostic: fail,
      phrasePlaces: fail,
      versesAt: fail,
      bookLetters: fail,
      baalHaturim: fail,
      daf: fail,
      meta: fail,
    } as unknown as IndexStore;
  }

  it('gives a clean 500 with no stack and no SQL', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = createApp({ store: brokenStore(), apiKey: KEY, now: NOW });
    for (const path of ['/v1/health', '/v1/lookup?q=משה', '/v1/verse?ref=Genesis%201:1']) {
      const res = await broken.request(path, { headers: auth });
      expect(res.status, path).toBe(500);
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({
        error: {
          code: 'internal',
          message: 'Something went wrong on our side.',
          hint: 'Try again in a moment.',
        },
      });
      expect(text).not.toContain('SQLITE');
      expect(text).not.toContain('at /');
      expect(res.headers.get('cache-control')).toBe('private, no-store');
    }
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('the english parameter', () => {
  const PATHS = ['/v1/lookup?q=בראשית', '/v1/verse?ref=Genesis+1:1', '/v1/verse?ref=Genesis+1:1-3', '/v1/today?q=משה', '/v1/simcha?names=משה&occasion=birthday&age=12'];

  it('leaves every English field out when false', async () => {
    for (const path of PATHS) {
      const res = await get(`${path}&english=false`);
      expect(res.status, path).toBe(200);
      expect(await res.text(), path).not.toMatch(/"(english|firstVerseEnglish)"/);
    }
  });

  it('keeps English when true or absent', async () => {
    for (const path of ['/v1/verse?ref=Genesis+1:1', '/v1/verse?ref=Genesis+1:1&english=true']) {
      expect(await (await get(path)).text(), path).toContain('"english"');
    }
  });

  it('is a clear input error for any other value', async () => {
    const res = await get('/v1/lookup?q=בראשית&english=maybe');
    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe('bad_parameter');
    expect(`${error.message} ${error.hint}`).toContain('english');
  });
});
