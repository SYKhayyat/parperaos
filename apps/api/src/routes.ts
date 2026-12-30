import type { IndexStore } from '@parperaos/core';
import { InputError } from '@parperaos/core';
import * as engines from './engines';
import { boolParam, intParam, type ParamSpec } from './params';

export interface RouteContext {
  store: IndexStore;
  params: Record<string, string>;
  now: Date;
}

export interface RouteDef {
  path: string;
  summary: string;
  example: string;
  params: readonly ParamSpec[];
  run(ctx: RouteContext): Promise<unknown>;
}

type Section = 'torah' | 'neviim' | 'ksuvim';
type End = 'first' | 'last';
type Occasion = 'bar-mitzvah' | 'bas-mitzvah' | 'wedding' | 'bris' | 'birthday' | 'kiddush' | 'other';

const SECTION: readonly Section[] = ['torah', 'neviim', 'ksuvim'];
const END: readonly End[] = ['first', 'last'];
const ENGLISH: ParamSpec = {
  name: 'english',
  type: 'boolean',
  description: 'false leaves out the JPS 1917 English translation, default true.',
};
const OCCASIONS: readonly Occasion[] = [
  'bar-mitzvah',
  'bas-mitzvah',
  'wedding',
  'bris',
  'birthday',
  'kiddush',
  'other',
];

function splitNames(raw: string): string[] {
  return raw
    .split(/[,+]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function withoutLocalPath(value: string | null): string | null {
  return value !== null && value.includes('/home/') ? null : value;
}

async function health(ctx: RouteContext): Promise<unknown> {
  const meta = await ctx.store.meta();
  const corpus = withoutLocalPath(meta.corpus ?? meta.corpus_name ?? meta.corpusName ?? null);
  const counts: Record<string, number> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (/^\d+$/.test(value.trim())) counts[key] = Number(value);
  }
  return { ok: true, corpus, counts };
}

export const ROUTES: readonly RouteDef[] = [
  {
    path: '/v1/lookup',
    summary: 'Number, word or name to its value and top matches.',
    example: '/v1/lookup?q=משה',
    params: [
      { name: 'q', type: 'string', required: true, description: 'A number, a Hebrew word or a name, or arithmetic on them with + - * / and parentheses, for example "ראובן + שמעון - חנה". An English spelling such as Moshe or Sarah is accepted and read as Hebrew; the answer says which spelling was assumed.' },
      { name: 'book', type: 'string', description: 'Book name, alias or slug, for example genesis, Genesis or Bereshit.' },
      { name: 'section', type: 'string', values: SECTION, description: 'One part of Tanach.' },
      { name: 'parsha', type: 'string', description: 'Parsha name, slug or Hebrew name, for example bereshit, Bereshit or בראשית.' },
      { name: 'words', type: 'integer', min: 1, max: 5, description: 'Only phrases of this many words.' },
      { name: 'method', type: 'string', description: 'Gematria method, default standard.' },
      { name: 'limit', type: 'integer', min: 1, max: 100, description: 'How many matches to return, default 20.' },
      { name: 'within', type: 'integer', min: 0, max: 10, description: 'Also return values up to this far from the exact one, exact matches first, default 0.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.lookup(
        store,
        {
          q: params.q,
          book: params.book,
          section: params.section as Section | undefined,
          parsha: params.parsha,
          words: intParam(params, 'words'),
          method: params.method,
          limit: intParam(params, 'limit') ?? 20,
          within: intParam(params, 'within'),
          english: boolParam(params, 'english'),
        },
        { now },
      ),
  },
  {
    path: '/v1/breakdown',
    summary: 'The arithmetic letter by letter, in every method.',
    example: '/v1/breakdown?q=משה',
    params: [{ name: 'q', type: 'string', required: true, description: 'Hebrew text to break down, or an English spelling such as Moshe, read as Hebrew; the answer says which spelling was assumed.' }],
    run: ({ store, params, now }) => engines.breakdown(store, { q: params.q }, { now }),
  },
  {
    path: '/v1/check',
    summary: 'Is this gematria claim right, and how rare is it.',
    example: '/v1/check?claim=משיח%20%3D%20נחש',
    params: [
      {
        name: 'claim',
        type: 'string',
        required: true,
        description: 'A claim of the form "משיח = נחש", each side may use + - * / and parentheses. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.',
      },
    ],
    run: ({ store, params, now }) => engines.check(store, { claim: params.claim }, { now }),
  },
  {
    path: '/v1/solve',
    summary: 'Finds the words that fill the gap in an equation.',
    example: '/v1/solve?equation=משה%20%2B%20%3F%20%3D%20תורה',
    params: [
      {
        name: 'equation',
        type: 'string',
        required: true,
        description: 'An equation with exactly one ?, for example "משה + ? = תורה"; + - * / and parentheses work.',
      },
      { name: 'limit', type: 'integer', min: 1, max: 100, description: 'How many matches to return.' },
      { name: 'within', type: 'integer', min: 0, max: 10, description: 'Also return values up to this far from the exact one, exact matches first, default 0.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.solve(
        store,
        { equation: params.equation, limit: intParam(params, 'limit'), within: intParam(params, 'within'), english: boolParam(params, 'english') },
        { now },
      ),
  },
  {
    path: '/v1/connect',
    summary: 'Links two or more names: shared values, the sum, and bridges.',
    example: '/v1/connect?names=אברהם,שרה',
    params: [
      {
        name: 'names',
        type: 'string',
        required: true,
        description: 'Two to five names, separated by commas or +. English spellings such as Moshe or Sarah are accepted; the answer says which spelling was assumed for each.',
      },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.connect(store, { names: splitNames(params.names), english: boolParam(params, 'english') }, { now }),
  },
  {
    path: '/v1/combine',
    summary: 'Arithmetic on two to six names that equals a pasuk or phrase in a parsha, book or chapter.',
    example: '/v1/combine?names=משה,אהרן,מרים&parsha=beshalach',
    params: [
      { name: 'names', type: 'string', required: true, description: 'Two to six names, separated by commas or +. English spellings such as Moshe or Sarah are accepted; the answer says which spelling was assumed for each.' },
      { name: 'parsha', type: 'string', description: 'Parsha name, slug or Hebrew name; send this or book.' },
      { name: 'book', type: 'string', description: 'Book name, alias or slug; send this or parsha.' },
      { name: 'chapter', type: 'integer', min: 1, max: 150, description: 'One chapter of the book.' },
      { name: 'limit', type: 'integer', min: 1, max: 100, description: 'How many results to return, default 10.' },
      { name: 'use_all', type: 'boolean', description: 'false to let some names go unused, default true.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.combine(
        store,
        {
          names: splitNames(params.names),
          parsha: params.parsha,
          book: params.book,
          chapter: intParam(params, 'chapter'),
          limit: intParam(params, 'limit'),
          useAll: boolParam(params, 'use_all'),
          english: boolParam(params, 'english'),
        },
        { now },
      ),
  },
  {
    path: '/v1/name-pasuk',
    summary: 'Pesukim that begin and end with the letters of a name.',
    example: '/v1/name-pasuk?name=אברהם',
    params: [
      { name: 'name', type: 'string', required: true, description: 'A name, in Hebrew or in English letters (e.g. Sarah); the answer says which Hebrew spelling was assumed.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) => engines.namePasuk(store, { name: params.name, english: boolParam(params, 'english') }, { now }),
  },
  {
    path: '/v1/simcha',
    summary: 'A vort for a simcha: names, date or parsha, and the week around them.',
    example: '/v1/simcha?names=אברהם&date=2026-12-24',
    params: [
      { name: 'names', type: 'string', required: true, description: 'One to five names, separated by commas or +. English spellings are accepted; the answer says which spelling was assumed for each.' },
      { name: 'date', type: 'date', description: 'Civil date, YYYY-MM-DD; default today.' },
      { name: 'parsha', type: 'string', description: 'Parsha name, slug or Hebrew name, instead of the date, for example bereshit or Bereishis.' },
      { name: 'occasion', type: 'string', values: OCCASIONS, description: 'What is being celebrated.' },
      { name: 'age', type: 'integer', min: 1, max: 130, description: 'Age, for a birthday.' },
      { name: 'il', type: 'boolean', description: 'true for Eretz Yisrael, default false.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.simcha(
        store,
        {
          names: splitNames(params.names),
          date: params.date,
          parsha: params.parsha,
          occasion: params.occasion as Occasion | undefined,
          age: intParam(params, 'age'),
          il: boolParam(params, 'il'),
          english: boolParam(params, 'english'),
        },
        { now },
      ),
  },
  {
    path: '/v1/acrostic',
    summary: 'Roshei and sofei teivos: the phrases whose words spell the letters.',
    example: '/v1/acrostic?letters=אלול',
    params: [
      { name: 'letters', type: 'string', required: true, description: 'Two to twenty letters, in Hebrew or in English letters (e.g. Elul); the answer says which Hebrew spelling was assumed.' },
      { name: 'end', type: 'string', values: END, description: 'first for roshei teivos, last for sofei teivos.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.acrostic(
        store,
        { letters: params.letters, end: params.end as End | undefined, english: boolParam(params, 'english') },
        { now },
      ),
  },
  {
    path: '/v1/phrase',
    summary: 'Every pasuk where a Hebrew word or phrase stands, with its English.',
    example: '/v1/phrase?q=לך%20לך',
    params: [
      { name: 'q', type: 'string', required: true, description: 'A word or phrase, in Hebrew or in English letters (e.g. Moshe); the answer says which Hebrew spelling was assumed. Nikud and teamim are ignored.' },
      { name: 'limit', type: 'integer', min: 1, max: 100, description: 'How many pesukim to return, default 20.' },
      { name: 'offset', type: 'integer', min: 0, description: 'How many pesukim to skip, default 0.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.phrase(
        store,
        { q: params.q, limit: intParam(params, 'limit'), offset: intParam(params, 'offset'), english: boolParam(params, 'english') },
        { now },
      ),
  },
  {
    path: '/v1/skips',
    summary: 'Equidistant letter skips in one book, with the number expected by chance.',
    example: '/v1/skips?word=תורה&book=genesis',
    params: [
      { name: 'word', type: 'string', required: true, description: 'Three to twelve Hebrew letters.' },
      { name: 'book', type: 'string', required: true, description: 'Book name, alias or slug, for example genesis, Genesis or Bereshit.' },
      { name: 'max_skip', type: 'integer', min: 2, max: 500, description: 'Largest skip to try, default 50.' },
    ],
    run: ({ store, params, now }) =>
      engines.skips(
        store,
        { word: params.word, book: params.book, max_skip: intParam(params, 'max_skip') },
        { now },
      ),
  },
  {
    path: '/v1/verse',
    summary: 'One pasuk in depth, or a range or whole perek with the value of each pasuk and the total.',
    example: '/v1/verse?ref=Genesis%201:1',
    params: [
      { name: 'ref', type: 'string', required: true, description: 'A pasuk, a range inside one chapter or a whole chapter: Genesis 1:1, Genesis 1:1-5, Psalms 23 or בראשית א:א. At most 90 verses.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) => engines.exploreRef(store, { ref: params.ref, english: boolParam(params, 'english') }, { now }),
  },
  {
    path: '/v1/baal-haturim',
    summary: 'What the Kitzur Baal HaTurim says, by pasuk, word or number.',
    example: '/v1/baal-haturim?ref=Genesis%201:1',
    params: [
      { name: 'ref', type: 'string', description: 'A verse reference.' },
      { name: 'q', type: 'string', description: 'A Hebrew word or a number.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) => {
      if (params.ref === undefined && params.q === undefined) {
        throw new InputError(
          'missing_parameter',
          'Kitzur Baal HaTurim needs ref or q.',
          'Add ref=Genesis 1:1 or q=בראשית to the query string.',
        );
      }
      return engines.baalHaturim(store, { ref: params.ref, q: params.q, english: boolParam(params, 'english') }, { now });
    },
  },
  {
    path: '/v1/daf',
    summary: 'The daf of the day, or a daf asked for: its matches and the parsha bridge.',
    example: '/v1/daf?date=2026-12-24',
    params: [
      { name: 'q', type: 'string', description: 'A word, name or number to look for on the daf. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.' },
      { name: 'ref', type: 'string', description: 'A daf such as Temurah 4 or ברכות ב.' },
      { name: 'date', type: 'date', description: 'Civil date, YYYY-MM-DD; default today.' },
      { name: 'tz', type: 'string', description: 'Timezone, default America/New_York.' },
      { name: 'il', type: 'boolean', description: 'true for Eretz Yisrael, default false.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.daf(
        store,
        {
          q: params.q,
          ref: params.ref,
          date: params.date,
          tz: params.tz,
          il: boolParam(params, 'il'),
          english: boolParam(params, 'english'),
        },
        { now },
      ),
  },
  {
    path: '/v1/today',
    summary: 'Hebrew date, parsha, daf, the year value and one find for the day.',
    example: '/v1/today',
    params: [
      { name: 'q', type: 'string', description: 'A word, name or number, to make the day personal. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.' },
      { name: 'date', type: 'date', description: 'Civil date, YYYY-MM-DD; default today.' },
      { name: 'tz', type: 'string', description: 'Timezone, default America/New_York.' },
      { name: 'il', type: 'boolean', description: 'true for Eretz Yisrael, default false.' },
      ENGLISH,
    ],
    run: ({ store, params, now }) =>
      engines.today(
        store,
        { q: params.q, date: params.date, tz: params.tz, il: boolParam(params, 'il'), english: boolParam(params, 'english') },
        { now },
      ),
  },
  {
    path: '/v1/health',
    summary: 'Whether the API is up, what corpus it holds and how much of it, from the counts kept in meta.',
    example: '/v1/health',
    params: [],
    run: health,
  },
];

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
