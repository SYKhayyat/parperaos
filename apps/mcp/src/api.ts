import type { ApiError } from '@parperaos/engines';

export type HttpFetch = (input: string, init?: RequestInit) => Promise<Response>;

export const ROUTE_PARAMS = {
  '/v1/lookup': ['q', 'book', 'section', 'parsha', 'words', 'method', 'limit', 'within', 'english'],
  '/v1/breakdown': ['q'],
  '/v1/check': ['claim'],
  '/v1/solve': ['equation', 'limit', 'within', 'english'],
  '/v1/connect': ['names', 'english'],
  '/v1/combine': ['names', 'parsha', 'book', 'chapter', 'limit', 'use_all', 'english'],
  '/v1/name-pasuk': ['name', 'english'],
  '/v1/simcha': ['names', 'date', 'parsha', 'occasion', 'age', 'il', 'english'],
  '/v1/acrostic': ['letters', 'end', 'english'],
  '/v1/phrase': ['q', 'limit', 'offset', 'english'],
  '/v1/skips': ['word', 'book', 'max_skip'],
  '/v1/verse': ['ref', 'english'],
  '/v1/daf': ['q', 'ref', 'date', 'tz', 'il', 'english'],
  '/v1/today': ['q', 'date', 'tz', 'il', 'english'],
  '/v1/baal-haturim': ['ref', 'q', 'english'],
} as const;

export type RoutePath = keyof typeof ROUTE_PARAMS;
export type QueryValue = string | number | boolean | undefined;
export type Query = Record<string, QueryValue>;

export const UNAVAILABLE_MESSAGE = 'The gematria service did not answer. Try again in a moment.';
const TIMEOUT_MS = 10_000;

export class ApiFailure extends Error {
  readonly kind: 'bad_input' | 'unavailable';
  readonly hint: string;

  constructor(kind: 'bad_input' | 'unavailable', message: string, hint = '') {
    super(message);
    this.name = 'ApiFailure';
    this.kind = kind;
    this.hint = hint;
  }
}

export interface ApiClientOptions {
  apiBaseUrl: string;
  apiKey: string;
  fetcher?: HttpFetch;
}

export class ApiClient {
  private readonly options: ApiClientOptions;
  private readonly fetcher: HttpFetch;

  constructor(options: ApiClientOptions) {
    this.options = options;
    this.fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
  }

  getUrl(path: RoutePath, params: Query): string {
    const allowed: readonly string[] = ROUTE_PARAMS[path];
    const url = new URL(path, this.options.apiBaseUrl);
    for (const [name, value] of Object.entries(params)) {
      if (!allowed.includes(name)) {
        throw new Error(`unexpected parameter ${name} for ${path}`);
      }
      if (value === undefined) continue;
      const text = String(value);
      if (text === '') continue;
      url.searchParams.set(name, text);
    }
    return url.toString();
  }

  async get(path: RoutePath, params: Query): Promise<unknown> {
    const url = this.getUrl(path, params);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${this.options.apiKey}`, Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (error) {
      console.error(`gematria api request failed for ${path}:`, error instanceof Error ? error.name + ': ' + error.message : String(error));
      throw new ApiFailure('unavailable', UNAVAILABLE_MESSAGE);
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 400 || response.status === 404) {
      const body = await readApiError(response);
      if (body) throw new ApiFailure('bad_input', body.error.message, body.error.hint);
      console.error(`gematria api answered ${response.status} for ${path} without an error body`);
      throw new ApiFailure('unavailable', UNAVAILABLE_MESSAGE);
    }
    if (response.status !== 200) {
      console.error(`gematria api answered ${response.status} for ${path}`);
      throw new ApiFailure('unavailable', UNAVAILABLE_MESSAGE);
    }
    try {
      return await response.json();
    } catch (error) {
      console.error(`gematria api sent invalid JSON for ${path}:`, error instanceof Error ? error.message : String(error));
      throw new ApiFailure('unavailable', UNAVAILABLE_MESSAGE);
    }
  }
}

async function readApiError(response: Response): Promise<ApiError | null> {
  try {
    const body = (await response.json()) as Partial<ApiError>;
    const err = body?.error;
    if (err && typeof err.message === 'string' && typeof err.hint === 'string' && typeof err.code === 'string') {
      return { error: err };
    }
  } catch {
    // not JSON: handled by the caller
  }
  return null;
}
