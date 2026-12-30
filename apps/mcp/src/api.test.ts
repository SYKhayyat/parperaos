import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiFailure, ROUTE_PARAMS, UNAVAILABLE_MESSAGE } from './api.js';
import type { HttpFetch } from './api.js';
import { BEARER, API_BASE } from './fixtures.js';

function client(fetcher: HttpFetch): ApiClient {
  return new ApiClient({ apiBaseUrl: API_BASE, apiKey: BEARER, fetcher });
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ApiClient urls', () => {
  it('builds the url with only the allowed parameters and skips empty ones', () => {
    const c = client(async () => jsonResponse(200, {}));
    const url = new URL(c.getUrl('/v1/lookup', { q: 'משה', limit: 10, book: undefined, method: '' }));
    expect(url.origin).toBe(API_BASE);
    expect(url.pathname).toBe('/v1/lookup');
    expect([...url.searchParams.keys()].sort()).toEqual(['limit', 'q']);
    expect(url.searchParams.get('q')).toBe('משה');
    expect(url.searchParams.get('limit')).toBe('10');
  });

  it('refuses a parameter the api contract does not name', () => {
    const c = client(async () => jsonResponse(200, {}));
    expect(() => c.getUrl('/v1/lookup', { q: 'משה', unknown: 1 })).toThrow(/unexpected parameter unknown/);
  });

  it('sends the bearer key in a header and never in the url', async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const c = client(async (url, init) => {
      calls.push({ url, init });
      return jsonResponse(200, { ok: true });
    });
    await c.get('/v1/today', {});
    expect(calls).toHaveLength(1);
    expect(calls[0].url).not.toContain(BEARER);
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${BEARER}`);
    expect(calls[0].init?.method).toBe('GET');
  });

  it('covers every route of the contract', () => {
    expect(Object.keys(ROUTE_PARAMS).sort()).toEqual([
      '/v1/acrostic',
      '/v1/baal-haturim',
      '/v1/breakdown',
      '/v1/check',
      '/v1/combine',
      '/v1/connect',
      '/v1/daf',
      '/v1/lookup',
      '/v1/name-pasuk',
      '/v1/phrase',
      '/v1/simcha',
      '/v1/skips',
      '/v1/solve',
      '/v1/today',
      '/v1/verse',
    ]);
  });
});

describe('ApiClient errors', () => {
  it('turns a 400 into a bad_input failure with the message and hint', async () => {
    const c = client(async () =>
      jsonResponse(400, {
        error: { code: 'not_hebrew', message: 'This is not Hebrew.', hint: 'Send the name in Hebrew letters, for example משה for Moshe' },
      }),
    );
    const error = await c.get('/v1/lookup', { q: 'Moshe' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiFailure);
    expect((error as ApiFailure).kind).toBe('bad_input');
    expect((error as ApiFailure).message).toBe('This is not Hebrew.');
    expect((error as ApiFailure).hint).toContain('Send the name in Hebrew letters');
  });

  it('turns a 404 into a bad_input failure', async () => {
    const c = client(async () =>
      jsonResponse(404, {
        error: { code: 'not_found', message: 'No such verse.', hint: 'Check the reference.' },
      }),
    );
    await expect(c.get('/v1/verse', { ref: 'Genesis 1:999' })).rejects.toMatchObject({
      kind: 'bad_input',
      message: 'No such verse.',
      hint: 'Check the reference.',
    });
  });

  it.each([
    ['401', 401],
    ['500', 500],
    ['418', 418],
  ])('hides an api %s behind the service message', async (_label, status) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const c = client(async () => jsonResponse(status, { error: { code: 'x', message: 'leak me', hint: 'secret' } }));
    await expect(c.get('/v1/today', {})).rejects.toMatchObject({
      kind: 'unavailable',
      message: UNAVAILABLE_MESSAGE,
    });
    expect(logged).toHaveBeenCalled();
    for (const call of logged.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(BEARER);
    }
  });

  it('turns a network failure into the service message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const c = client(async () => {
      throw new TypeError('fetch failed');
    });
    await expect(c.get('/v1/today', {})).rejects.toMatchObject({
      kind: 'unavailable',
      message: UNAVAILABLE_MESSAGE,
    });
  });

  it('turns invalid JSON into the service message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const c = client(async () => new Response('<html>oops</html>', { status: 200 }));
    await expect(c.get('/v1/today', {})).rejects.toMatchObject({
      kind: 'unavailable',
      message: UNAVAILABLE_MESSAGE,
    });
  });

  it('turns an error body that is not JSON into the service message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const c = client(async () => new Response('bad gateway', { status: 400 }));
    await expect(c.get('/v1/today', {})).rejects.toMatchObject({
      kind: 'unavailable',
      message: UNAVAILABLE_MESSAGE,
    });
  });

  it('aborts after 10 seconds and answers with the service message', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetcher: HttpFetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    const c = client(fetcher);
    const pending = c.get('/v1/today', {});
    const assertion = expect(pending).rejects.toMatchObject({
      kind: 'unavailable',
      message: UNAVAILABLE_MESSAGE,
    });
    await vi.advanceTimersByTimeAsync(10_001);
    await assertion;
    vi.useRealTimers();
  });
});
