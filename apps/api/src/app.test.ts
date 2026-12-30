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
  ['lookup by number', '/v1/lookup?q=345'],
  ['lookup with filters', '/v1/lookup?q=משה&section=torah&words=1&limit=5'],
  ['lookup with a book name and a parsha alias', '/v1/lookup?q=358&book=Genesis&parsha=Bereishis'],
  ['lookup with a method', '/v1/lookup?q=משה&method=standard'],
  ['breakdown', '/v1/breakdown?q=משה'],
  ['check', '/v1/check?claim=משה%20%3D%20345'],
  ['solve', '/v1/solve?equation=משה%20%2B%20%3F%20%3D%20תורה'],
  ['connect', '/v1/connect?names=משה,אהרן'],
  ['name-pasuk', '/v1/name-pasuk?name=משה'],
  ['simcha', '/v1/simcha?names=משה&date=2026-12-24'],
  ['acrostic', '/v1/acrostic?letters=אלול'],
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
  ['repeated q', '/v1/lookup?q=משה&q=תורה', 'bad_parameter'],
  ['unknown parameter', '/v1/lookup?q=משה&width=3', 'bad_parameter'],
  ['limit not a number', '/v1/lookup?q=משה&limit=many', 'bad_parameter'],
  ['limit zero', '/v1/lookup?q=משה&limit=0', 'bad_parameter'],
  ['limit over 100', '/v1/lookup?q=משה&limit=101', 'bad_parameter'],
  ['words over 5', '/v1/lookup?q=משה&words=9', 'bad_parameter'],
  ['unknown section', '/v1/lookup?q=משה&section=gemara', 'bad_parameter'],
  ['latin query', '/v1/lookup?q=moshe', 'not_hebrew'],
  ['zero', '/v1/lookup?q=0', 'number_out_of_range'],
  ['decimal', '/v1/lookup?q=1.5', 'not_whole_number'],
  ['mixed query', '/v1/lookup?q=משה1', 'mixed_query'],
  ['too long', '/v1/lookup?q=' + 'א'.repeat(101), 'too_long'],
  ['unknown method', '/v1/lookup?q=משה&method=magic', 'unknown_method'],
  ['breakdown of latin', '/v1/breakdown?q=moshe', 'not_hebrew'],
  ['claim without a side', '/v1/check?claim=משה', 'bad_claim'],
  ['claim missing', '/v1/check', 'missing_parameter'],
  ['equation with no gap', '/v1/solve?equation=משה%2B1%3D346', 'bad_claim'],
  ['connect one name', '/v1/connect?names=משה', 'bad_parameter'],
  ['connect missing', '/v1/connect', 'missing_parameter'],
  ['name-pasuk latin', '/v1/name-pasuk?name=moshe', 'not_hebrew'],
  ['simcha latin', '/v1/simcha?names=moshe', 'not_hebrew'],
  ['simcha bad date', '/v1/simcha?names=משה&date=2026-13-40', 'bad_date'],
  ['simcha bad il', '/v1/simcha?names=משה&il=maybe', 'bad_parameter'],
  ['simcha bad occasion', '/v1/simcha?names=משה&occasion=party', 'bad_parameter'],
  ['simcha bad age', '/v1/simcha?names=משה&age=0', 'bad_parameter'],
  ['acrostic too short', '/v1/acrostic?letters=א', 'bad_parameter'],
  ['acrostic bad end', '/v1/acrostic?letters=אלול&end=middle', 'bad_parameter'],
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
      '/v1/name-pasuk',
      '/v1/simcha',
      '/v1/acrostic',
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
  const PATHS = ['/v1/lookup?q=בראשית', '/v1/verse?ref=Genesis+1:1', '/v1/today?q=משה', '/v1/simcha?names=משה&occasion=birthday&age=12'];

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
