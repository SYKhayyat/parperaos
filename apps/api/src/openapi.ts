import { COMPONENT_SCHEMAS } from './schemas';

const ERROR_SCHEMA = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message', 'hint'],
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        hint: { type: 'string' },
      },
    },
  },
} as const;

function errorResponse(description: string) {
  return {
    description,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
  };
}

function jsonResponse(description: string, schema: string | null = null) {
  return {
    description,
    content: {
      'application/json': {
        schema: schema === null ? { type: 'object' } : { $ref: `#/components/schemas/${schema}` },
      },
    },
  };
}

const COMMON_RESPONSES = {
  '400': errorResponse('Bad input: the error says what to send instead.'),
  '401': errorResponse('Missing or wrong API key.'),
  '405': errorResponse('Only GET and HEAD are accepted.'),
  '500': errorResponse('Something went wrong on our side.'),
};

const ENGLISH_PARAM = () =>
  param('english', 'false leaves out the JPS 1917 English translation, default true.', { type: 'boolean' });

function param(
  name: string,
  description: string,
  schema: Record<string, unknown>,
  required = false,
) {
  return { name, in: 'query', required, description, schema };
}

export const OPENAPI = {
  openapi: '3.1.0',
  info: {
    title: 'Parperaos gematria API',
    version: '1.0.0',
    description:
      'A gematria index of Tanach: values, phrases, verses, daf yomi and parsha. ' +
      'Every route is GET, needs Authorization: Bearer <key>, and answers JSON. ' +
      'Matches, verses and page matches that come from a pasuk carry the English of the whole pasuk. ' +
      'An English spelling of a name or Hebrew word (Moshe, Sarah) is accepted, read as Hebrew, and the answer says in assumed which spelling it used. ' +
      'Send english=false to leave the translation out. ' +
      'English: The Holy Scriptures: A New Translation (JPS 1917), public domain, via Sefaria.',
  },
  servers: [{ url: 'https://gematria-api.siachshai.online' }],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', description: 'The class key, sent as Authorization: Bearer <key>.' },
    },
    schemas: { Error: ERROR_SCHEMA, ...COMPONENT_SCHEMAS },
  },
  paths: {
    '/': {
      get: {
        summary: 'A short index of the routes, with one example each.',
        operationId: 'index',
        responses: { '200': jsonResponse('The route index.'), ...COMMON_RESPONSES },
      },
    },
    '/v1/openapi.json': {
      get: {
        summary: 'This document.',
        operationId: 'openapi',
        responses: { '200': jsonResponse('The OpenAPI 3.1 document.'), ...COMMON_RESPONSES },
      },
    },
    '/v1/lookup': {
      get: {
        summary: 'Number, word or name to its value and top matches.',
        operationId: 'lookup',
        parameters: [
          param('q', 'A number, a Hebrew word or a name, or arithmetic on them with + - * / and parentheses, for example "ראובן + שמעון - חנה". An English spelling such as Moshe or Sarah is accepted and read as Hebrew; the answer says which spelling was assumed.', { type: 'string' }, true),
          param('book', 'Book name, alias or slug, for example genesis, Genesis or Bereshit.', { type: 'string' }),
          param('section', 'One part of Tanach.', { type: 'string', enum: ['torah', 'neviim', 'ksuvim'] }),
          param('parsha', 'Parsha name, slug or Hebrew name, for example bereshit, Bereshit or בראשית.', { type: 'string' }),
          param('words', 'Only phrases of this many words.', { type: 'integer', minimum: 1, maximum: 5 }),
          param('method', 'Gematria method, default standard.', { type: 'string' }),
          param('limit', 'How many matches to return, default 20.', { type: 'integer', minimum: 1, maximum: 100 }),
          param('within', 'Also return values up to this far from the exact one, exact matches first, default 0.', { type: 'integer', minimum: 0, maximum: 10 }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The value, its matches and how rare the value is; rarity is null for methods other than standard.', 'Lookup'), ...COMMON_RESPONSES },
      },
    },
    '/v1/breakdown': {
      get: {
        summary: 'The arithmetic letter by letter, in every method.',
        operationId: 'breakdown',
        parameters: [param('q', 'Hebrew text to break down, or an English spelling such as Moshe, read as Hebrew; the answer says which spelling was assumed.', { type: 'string' }, true)],
        responses: { '200': jsonResponse('Letters, words and totals in every method.', 'Breakdown'), ...COMMON_RESPONSES },
      },
    },
    '/v1/check': {
      get: {
        summary: 'Is this gematria claim right, and how rare is it.',
        operationId: 'check',
        parameters: [
          param('claim', 'A claim of the form "משיח = נחש", each side may use + - * / and parentheses. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.', { type: 'string' }, true),
        ],
        responses: { '200': jsonResponse('The two sides, the verdict and the methods that work.', 'Check'), ...COMMON_RESPONSES },
      },
    },
    '/v1/solve': {
      get: {
        summary: 'Finds the words that fill the gap in an equation.',
        operationId: 'solve',
        parameters: [
          param('equation', 'An equation with exactly one ?, for example "משה + ? = תורה"; + - * / and parentheses work.', { type: 'string' }, true),
          param('limit', 'How many matches to return.', { type: 'integer', minimum: 1, maximum: 100 }),
          param('within', 'Also return values up to this far from the exact one, exact matches first, default 0.', { type: 'integer', minimum: 0, maximum: 10 }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The unknown value and the words that have it.', 'Solve'), ...COMMON_RESPONSES },
      },
    },
    '/v1/connect': {
      get: {
        summary: 'Links two or more names: shared values, the sum, and bridges.',
        operationId: 'connect',
        parameters: [
          param('names', 'Two to five names, separated by commas or +. English spellings such as Moshe or Sarah are accepted; the answer says which spelling was assumed for each.', { type: 'string' }, true),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('Shared values, sum matches and bridges between the names.', 'Connect'), ...COMMON_RESPONSES },
      },
    },
    '/v1/combine': {
      get: {
        summary: 'Arithmetic on two to six names that equals a pasuk or phrase in a parsha, book or chapter.',
        operationId: 'combine',
        parameters: [
          param('names', 'Two to six names, separated by commas or +. English spellings such as Moshe or Sarah are accepted; the answer says which spelling was assumed for each.', { type: 'string' }, true),
          param('parsha', 'Parsha name, slug or Hebrew name; send this or book.', { type: 'string' }),
          param('book', 'Book name, alias or slug; send this or parsha.', { type: 'string' }),
          param('chapter', 'One chapter of the book.', { type: 'integer', minimum: 1, maximum: 150 }),
          param('limit', 'How many results to return, default 10.', { type: 'integer', minimum: 1, maximum: 100 }),
          param('use_all', 'false to let some names go unused, default true.', { type: 'boolean' }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The expressions, simplest first, with the text each one equals. Exactly one of parsha or book is required.', 'Combine'), ...COMMON_RESPONSES },
      },
    },
    '/v1/name-pasuk': {
      get: {
        summary: 'Pesukim that begin and end with the letters of a name.',
        operationId: 'namePasuk',
        parameters: [param('name', 'A name, in Hebrew or in English letters (e.g. Sarah); the answer says which Hebrew spelling was assumed.', { type: 'string' }, true), ENGLISH_PARAM()],
        responses: { '200': jsonResponse('The pesukim, their sources and their English.', 'NamePasuk'), ...COMMON_RESPONSES },
      },
    },
    '/v1/simcha': {
      get: {
        summary: 'A vort for a simcha: names, date or parsha, and the week around them.',
        operationId: 'simcha',
        parameters: [
          param('names', 'One to five names, separated by commas or +. English spellings are accepted; the answer says which spelling was assumed for each.', { type: 'string' }, true),
          param('date', 'Civil date, YYYY-MM-DD; default today.', { type: 'string', format: 'date' }),
          param('parsha', 'Parsha name, slug or Hebrew name, instead of the date, for example bereshit or Bereishis.', { type: 'string' }),
          param('occasion', 'What is being celebrated.', {
            type: 'string',
            enum: ['bar-mitzvah', 'bas-mitzvah', 'wedding', 'bris', 'birthday', 'kiddush', 'other'],
          }),
          param('age', 'Age, for a birthday.', { type: 'integer', minimum: 1, maximum: 130 }),
          param('il', 'true for Eretz Yisrael, default false.', { type: 'boolean' }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The names, the day, the parsha and the matches.', 'Simcha'), ...COMMON_RESPONSES },
      },
    },
    '/v1/acrostic': {
      get: {
        summary: 'Roshei and sofei teivos: the phrases whose words spell the letters.',
        operationId: 'acrostic',
        parameters: [
          param('letters', 'Two to twenty letters, in Hebrew or in English letters (e.g. Elul); the answer says which Hebrew spelling was assumed.', { type: 'string' }, true),
          param('end', 'first for roshei teivos, last for sofei teivos.', { type: 'string', enum: ['first', 'last'] }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The verses and the phrase that spells the letters.', 'Acrostic'), ...COMMON_RESPONSES },
      },
    },
    '/v1/phrase': {
      get: {
        summary: 'Every pasuk where a Hebrew word or phrase stands, with its English.',
        operationId: 'phrase',
        parameters: [
          param('q', 'A word or phrase, in Hebrew or in English letters (e.g. Moshe); the answer says which Hebrew spelling was assumed. Whole words only; nikud and teamim are ignored.', { type: 'string' }, true),
          param('limit', 'How many pesukim to return, default 20.', { type: 'integer', minimum: 1, maximum: 100 }),
          param('offset', 'How many pesukim to skip, default 0.', { type: 'integer', minimum: 0 }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The total counts and one page of pesukim in Tanach order.', 'Phrase'), ...COMMON_RESPONSES },
      },
    },
    '/v1/skips': {
      get: {
        summary: 'Equidistant letter skips in one book, with the number expected by chance.',
        operationId: 'skips',
        parameters: [
          param('word', 'Three to twelve Hebrew letters.', { type: 'string' }, true),
          param('book', 'Book name, alias or slug, for example genesis, Genesis or Bereshit.', { type: 'string' }, true),
          param('max_skip', 'Largest skip to try, default 50.', { type: 'integer', minimum: 2, maximum: 500 }),
        ],
        responses: { '200': jsonResponse('The skips found and the number expected by chance.', 'Skips'), ...COMMON_RESPONSES },
      },
    },
    '/v1/verse': {
      get: {
        summary: 'One pasuk in depth, or a range or whole perek with the value of each pasuk and the total.',
        operationId: 'exploreVerse',
        parameters: [
          param('ref', 'A pasuk, a range inside one chapter or a whole chapter: Genesis 1:1, Genesis 1:1-5, Psalms 23 or בראשית א:א. At most 90 verses.', { type: 'string' }, true),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('For one pasuk: the verse, its English, its words and its matches. For a range or chapter: each pasuk with its value and English, and the total.', 'VerseOrPassage'), ...COMMON_RESPONSES },
      },
    },
    '/v1/baal-haturim': {
      get: {
        summary: 'What the Kitzur Baal HaTurim says, by pasuk, word or number.',
        operationId: 'baalHaturim',
        parameters: [
          param('ref', 'A verse reference.', { type: 'string' }),
          param('q', 'A Hebrew word or a number.', { type: 'string' }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The Kitzur Baal HaTurim comments found, each with its own verse and that verse in English.', 'BaalHaturim'), ...COMMON_RESPONSES },
      },
    },
    '/v1/daf': {
      get: {
        summary: 'The daf of the day, or a daf asked for: its matches and the parsha bridge.',
        operationId: 'daf',
        parameters: [
          param('q', 'A word, name or number to look for on the daf. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.', { type: 'string' }),
          param('ref', 'A daf such as Temurah 4 or ברכות ב.', { type: 'string' }),
          param('date', 'Civil date, YYYY-MM-DD; default today.', { type: 'string', format: 'date' }),
          param('tz', 'Timezone, default America/New_York.', { type: 'string' }),
          param('il', 'true for Eretz Yisrael, default false.', { type: 'boolean' }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The daf, its matches and the bridges to the parsha.', 'Daf'), ...COMMON_RESPONSES },
      },
    },
    '/v1/today': {
      get: {
        summary: 'Hebrew date, parsha, daf, the year value and one find for the day.',
        operationId: 'today',
        parameters: [
          param('q', 'A word, name or number, to make the day personal. English spellings are accepted and read as Hebrew; the answer says which spelling was assumed.', { type: 'string' }),
          param('date', 'Civil date, YYYY-MM-DD; default today.', { type: 'string', format: 'date' }),
          param('tz', 'Timezone, default America/New_York.', { type: 'string' }),
          param('il', 'true for Eretz Yisrael, default false.', { type: 'boolean' }),
          ENGLISH_PARAM(),
        ],
        responses: { '200': jsonResponse('The day: Hebrew date, parsha, daf and one find.', 'Today'), ...COMMON_RESPONSES },
      },
    },
    '/v1/health': {
      get: {
        summary: 'Whether the API is up, what corpus it holds and how much of it, from the counts kept in meta.',
        operationId: 'health',
        responses: { '200': jsonResponse('ok, the corpus name and the row counts from meta, with no local path.', 'Health'), ...COMMON_RESPONSES },
      },
    },
  },
};
