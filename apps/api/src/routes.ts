import type { IndexStore } from '@parperaos/core';
import { InputError } from '@parperaos/core';
import { OPERATION_LIST, type Args, type Operation, type OperationId } from '@parperaos/operations';
import * as engines from './engines';

interface Context {
  now: Date;
}

export interface RouteDef extends Operation {
  id: OperationId;
  // The arguments come from readParams, which has checked them against params.
  run(store: IndexStore, args: Record<string, unknown>, ctx: Context): Promise<unknown>;
}

function splitNames(raw: string): string[] {
  return raw
    .split(/[,+]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function withoutLocalPath(value: string | null): string | null {
  return value !== null && value.includes('/home/') ? null : value;
}

async function health(store: IndexStore): Promise<unknown> {
  const meta = await store.meta();
  const corpus = withoutLocalPath(meta.corpus ?? meta.corpus_name ?? meta.corpusName ?? null);
  const counts: Record<string, number> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (/^\d+$/.test(value.trim())) counts[key] = Number(value);
  }
  return { ok: true, corpus, counts };
}

const RUN: { [K in OperationId]: (store: IndexStore, args: Args<K>, ctx: Context) => Promise<unknown> } = {
  lookup: engines.lookup,
  breakdown: engines.breakdown,
  check: engines.check,
  solve: engines.solve,
  connect: (store, args, ctx) => engines.connect(store, { ...args, names: splitNames(args.names) }, ctx),
  combine: (store, { names, use_all, ...rest }, ctx) =>
    engines.combine(store, { ...rest, names: splitNames(names), useAll: use_all }, ctx),
  namePasuk: engines.namePasuk,
  simcha: (store, args, ctx) => engines.simcha(store, { ...args, names: splitNames(args.names) }, ctx),
  acrostic: engines.acrostic,
  phrase: engines.phrase,
  skips: engines.skips,
  exploreVerse: engines.exploreRef,
  daf: engines.daf,
  today: engines.today,
  baalHaturim: async (store, args, ctx) => {
    if (args.ref === undefined && args.q === undefined) {
      throw new InputError(
        'missing_parameter',
        'Kitzur Baal HaTurim needs ref or q.',
        'Add ref=Genesis 1:1 or q=בראשית to the query string.',
      );
    }
    return engines.baalHaturim(store, args, ctx);
  },
  health,
};

export const ROUTES: readonly RouteDef[] = OPERATION_LIST.map(([id, operation]) => ({
  ...operation,
  id,
  run: RUN[id] as RouteDef['run'],
}));

export function indexDocument(): unknown {
  return {
    name: 'Parperaos gematria API',
    about: 'A gematria index of Tanach: values, phrases, verses, daf yomi and parsha.',
    auth: 'Send Authorization: Bearer <key> on every request. The key is never accepted in the query string.',
    errorShape: { error: { code: 'string', message: 'string', hint: 'string' } },
    routes: [
      ...ROUTES.map((route) => ({ route: route.path, for: route.summary, example: route.example })),
      {
        route: '/v1/openapi.json',
        for: 'This API as an OpenAPI 3.1 document.',
        example: '/v1/openapi.json',
      },
    ],
  };
}
