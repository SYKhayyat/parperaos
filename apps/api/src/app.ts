import { Hono } from 'hono';
import type { IndexStore } from '@parperaos/core';
import { InputError } from '@parperaos/core';
import {
  ALLOWED_METHODS,
  authorized,
  INTERNAL_BODY,
  jsonResponse,
  METHOD_NOT_ALLOWED_BODY,
  NOT_FOUND_BODY,
  preflightResponse,
  UNAUTHORIZED_BODY,
} from './http';
import { readParams } from './params';
import { indexDocument, ROUTES } from './routes';
import { OPENAPI } from './openapi';

export interface AppOptions {
  store: IndexStore;
  apiKey: string;
  now?: () => Date;
}

export function createApp(options: AppOptions): Hono {
  const app = new Hono();
  const clock = options.now ?? (() => new Date());

  // Auth runs first, on every path and every method. A browser preflight is the
  // one request that carries no key, so it is answered before the check.
  app.use('*', async (c, next) => {
    const method = c.req.method;
    if (method === 'OPTIONS') return preflightResponse();
    if (!authorized(c.req.header('authorization'), options.apiKey)) {
      return jsonResponse(UNAUTHORIZED_BODY, 401, { 'www-authenticate': 'Bearer' });
    }
    if (method !== 'GET' && method !== 'HEAD') {
      return jsonResponse(METHOD_NOT_ALLOWED_BODY, 405, { allow: ALLOWED_METHODS });
    }
    await next();
  });

  app.get('/', () => jsonResponse(indexDocument(), 200));
  app.get('/v1/openapi.json', () => jsonResponse(OPENAPI, 200));

  for (const route of ROUTES) {
    app.get(route.path, async (c) => {
      const params = readParams(new URL(c.req.url), route.params);
      const result = await route.run({ store: options.store, params, now: clock() });
      return jsonResponse(result, 200);
    });
  }

  app.notFound(() => jsonResponse(NOT_FOUND_BODY, 404));

  app.onError((err) => {
    if (err instanceof InputError) {
      return jsonResponse(
        { error: { code: err.code, message: err.message, hint: err.hint } },
        err.status,
      );
    }
    console.error(err);
    return jsonResponse(INTERNAL_BODY, 500);
  });

  return app;
}
