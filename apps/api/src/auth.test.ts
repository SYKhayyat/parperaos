import { describe, expect, it } from 'vitest';
import type { IndexStore } from '@parperaos/core';
import { createApp } from './app';
import { authorized } from './http';

const KEY = 'ClassKey_Test_1';

function stubStore(): IndexStore {
  const fail = async () => {
    throw new Error('the store must not be reached');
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

const app = createApp({ store: stubStore(), apiKey: KEY });

const PATHS = [
  '/',
  '/v1/openapi.json',
  '/v1/lookup?q=משה',
  '/v1/breakdown?q=משה',
  '/v1/check?claim=משה%20%3D%20345',
  '/v1/solve?equation=משה%20%2B%20%3F%20%3D%20תורה',
  '/v1/connect?names=משה,אהרן',
  '/v1/combine?names=משה,אהרן&parsha=bereshit',
  '/v1/name-pasuk?name=משה',
  '/v1/simcha?names=משה',
  '/v1/acrostic?letters=אלול',
  '/v1/phrase?q=משה',
  '/v1/skips?word=תורה&book=genesis',
  '/v1/verse?ref=Genesis%201:1',
  '/v1/baal-haturim?ref=Genesis%201:1',
  '/v1/daf',
  '/v1/today',
  '/v1/health',
  '/v1/no-such-route',
  '/no-such-route',
];

const BAD_HEADERS: [string, string | undefined][] = [
  ['missing', undefined],
  ['wrong key', `Bearer ${KEY}-wrong`],
  ['key in lower case', `Bearer ${KEY.toLowerCase()}`],
  ['Basic scheme', `Basic ${KEY}`],
  ['empty bearer', 'Bearer '],
  ['bare bearer', 'Bearer'],
  ['double space', `Bearer  ${KEY}`],
  ['tab between scheme and key', `Bearer\t${KEY}`],
  ['second value', `Bearer ${KEY}, Bearer ${KEY}`],
  ['key with no scheme', `${KEY}`],
  ['other scheme', `Token ${KEY}`],
];

async function expectUnauthorized(path: string, method: string, header: string | undefined) {
  const headers: Record<string, string> = {};
  if (header !== undefined) headers.authorization = header;
  const res = await app.request(path, { method, headers });
  expect(res.status, `${method} ${path} with ${header ?? 'no header'}`).toBe(401);
  expect(res.headers.get('www-authenticate')).toBe('Bearer');
  expect(res.headers.get('content-type')).toContain('application/json');
  const body = (await res.json()) as { error: { code: string; message: string; hint: string } };
  expect(body.error.code).toBe('unauthorized');
  expect(body.error.hint).toContain('Authorization: Bearer');
  return res;
}

describe('the header check itself', () => {
  it('refuses extra spaces, tabs and empty keys', () => {
    expect(authorized(`Bearer ${KEY}`, KEY)).toBe(true);
    expect(authorized(`bearer ${KEY}`, KEY)).toBe(true);
    expect(authorized(`Bearer ${KEY} `, KEY)).toBe(false);
    expect(authorized(` Bearer ${KEY}`, KEY)).toBe(false);
    expect(authorized(`Bearer  ${KEY}`, KEY)).toBe(false);
    expect(authorized(`Bearer\t${KEY}`, KEY)).toBe(false);
    expect(authorized(`Bearer ${KEY}\n`, KEY)).toBe(false);
    expect(authorized(`Bearer ${KEY} and more`, KEY)).toBe(false);
    expect(authorized('Bearer ', '')).toBe(false);
    expect(authorized('Bearer ', undefined)).toBe(false);
    expect(authorized(undefined, KEY)).toBe(false);
  });
});

describe('authorization', () => {
  it('rejects every bad header on every path, for every method', async () => {
    for (const path of PATHS) {
      for (const method of ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']) {
        for (const [, header] of BAD_HEADERS) {
          await expectUnauthorized(path, method, header);
        }
      }
    }
  });

  it('never accepts the key in the query string', async () => {
    for (const param of ['api_key', 'key', 'apikey', 'apiKey', 'token', 'Authorization']) {
      const path = `/v1/health?${param}=${encodeURIComponent(KEY)}`;
      const res = await expectUnauthorized(path, 'GET', undefined);
      expect(res.status).toBe(401);
    }
    const lookup = await expectUnauthorized(`/v1/lookup?q=משה&api_key=${KEY}`, 'GET', undefined);
    expect(lookup.status).toBe(401);
  });

  it('fails closed when no key is configured', async () => {
    const closed = createApp({ store: stubStore(), apiKey: '' });
    for (const header of [undefined, 'Bearer ', `Bearer ${KEY}`, 'Bearer anything']) {
      const headers: Record<string, string> = {};
      if (header !== undefined) headers.authorization = header;
      const res = await closed.request('/v1/health', { headers });
      expect(res.status).toBe(401);
      expect(res.headers.get('www-authenticate')).toBe('Bearer');
    }
  });

  it('lets a request through with a valid key, and a lower-case scheme counts', async () => {
    for (const header of [`Bearer ${KEY}`, `bearer ${KEY}`, `BEARER ${KEY}`, `BeArEr ${KEY}`]) {
      const res = await app.request('/', { headers: { authorization: header } });
      expect(res.status, header).toBe(200);
    }
  });

  it('lets a browser preflight through without a key and sends no data', async () => {
    const res = await app.request('/v1/lookup?q=משה', {
      method: 'OPTIONS',
      headers: { origin: 'https://example.com', 'access-control-request-method': 'GET' },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-allow-methods')).toBe('GET, HEAD, OPTIONS');
    expect(res.headers.get('access-control-allow-headers')).toBe('Authorization');
    expect(await res.text()).toBe('');
  });

  it('answers 405 with Allow for every other method, once the key is valid', async () => {
    for (const path of PATHS) {
      for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
        const res = await app.request(path, {
          method,
          headers: { authorization: `Bearer ${KEY}` },
        });
        expect(res.status, `${method} ${path}`).toBe(405);
        expect(res.headers.get('allow')).toBe('GET, HEAD, OPTIONS');
        const body = (await res.json()) as { error: { code: string } };
        expect(body.error.code).toBe('method_not_allowed');
      }
    }
  });

  it('sends CORS and cache headers on a successful and on a failed answer', async () => {
    for (const res of [
      await app.request('/', { headers: { authorization: `Bearer ${KEY}` } }),
      await app.request('/v1/health', {}),
      await app.request('/v1/nope', { headers: { authorization: `Bearer ${KEY}` } }),
    ]) {
      expect(res.headers.get('access-control-allow-origin')).toBe('*');
      expect(res.headers.get('cache-control')).toBe('private, no-store');
    }
  });
});
