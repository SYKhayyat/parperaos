import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { METHODS, type MethodId } from '@parperaos/core';
import { z } from 'zod';
import type {
  Acrostic,
  BaalHaturim,
  Breakdown,
  Check,
  Combine,
  Connect,
  Daf,
  ExploreVerse,
  Lookup,
  NamePasuk,
  Simcha,
  Skips,
  Solve,
  Today,
} from '@parperaos/engines';
import type { ApiClient, Query } from './api.js';
import { ApiFailure, UNAVAILABLE_MESSAGE } from './api.js';
import * as out from './outputs.js';
import {
  renderAcrostic,
  renderBaalHaturim,
  renderBreakdown,
  renderCheck,
  renderCombine,
  renderConnect,
  renderDaf,
  renderExploreVerse,
  renderLookup,
  renderNamePasuk,
  renderSimcha,
  renderSkips,
  renderSolve,
  renderToday,
} from './render.js';

const readOnly = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };

const HEBREW_ONLY = 'Hebrew letters only; write an English name in Hebrew first, e.g. Moshe → משה.';
const DIGITS_ONLY = 'A number must be digits: Hebrew numerals are read as a word.';
const METHOD_IDS = Object.keys(METHODS) as [MethodId, ...MethodId[]];

interface ToolResult {
  content: { type: 'text'; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

type Shape = Record<string, z.ZodTypeAny>;

interface ToolConfig {
  title: string;
  description: string;
  inputSchema: Shape;
  outputSchema: z.ZodTypeAny;
  annotations: typeof readOnly;
}

function addTool<Args>(
  server: McpServer,
  name: string,
  config: ToolConfig,
  handler: (args: Args) => Promise<ToolResult>,
): void {
  const register = (server as unknown as {
    registerTool: (toolName: string, toolConfig: unknown, callback: (args: unknown) => Promise<unknown>) => unknown;
  }).registerTool.bind(server);
  register(name, config, handler as (args: unknown) => Promise<unknown>);
}

async function run<T>(call: () => Promise<T>, render: (data: T) => string): Promise<ToolResult> {
  try {
    const data = await call();
    return {
      content: [{ type: 'text', text: render(data) }],
      structuredContent: data as unknown as Record<string, unknown>,
    };
  } catch (error) {
    if (error instanceof ApiFailure) {
      if (error.kind === 'bad_input') {
        return {
          content: [{ type: 'text', text: `${error.message}${error.hint ? `\nHint: ${error.hint}` : ''}` }],
          isError: true,
        };
      }
      return { content: [{ type: 'text', text: UNAVAILABLE_MESSAGE }], isError: true };
    }
    console.error('unexpected error in a gematria tool:', error instanceof Error ? error.message : String(error));
    return { content: [{ type: 'text', text: UNAVAILABLE_MESSAGE }], isError: true };
  }
}

const lookupInput = {
  q: z.string().describe(`A Hebrew word or name, or a number, e.g. משה or 345. ${HEBREW_ONLY} ${DIGITS_ONLY}`),
  book: z
    .string()
    .optional()
    .describe('Limit to one book of Tanach: English name, common spelling, slug or a Hebrew name in Hebrew letters (Genesis, Bereshit, genesis, בראשית), e.g. Genesis or בראשית'),
  section: z.enum(['torah', 'neviim', 'ksuvim']).optional().describe('Limit to one section of Tanach, e.g. torah'),
  parsha: z
    .string()
    .optional()
    .describe('Limit to one parsha: English name, common spelling, slug or a Hebrew name in Hebrew letters (Bereishit, bereshit, בראשית), e.g. bereshit or בראשית'),
  words: z.number().int().min(1).max(5).optional().describe('Only phrases of exactly this many words, 1 to 5, e.g. 2'),
  method: z
    .enum(METHOD_IDS)
    .optional()
    .describe('Leave out unless the user names a method, e.g. gadol. gadol counts finals 500-900, katan drops the zeros, kolel adds one, milui spells each letter out, im_haosiyos adds the letters, atbash and albam swap letters, siduri numbers the letters 1-22, boneh sums running totals, perati squares each letter'),
  limit: z.number().int().min(1).max(100).optional().describe('How many matches to return, 1 to 100, e.g. 10 (default 20)'),
};
type LookupArgs = z.infer<z.ZodObject<typeof lookupInput>>;

const breakdownInput = {
  q: z.string().describe(`Hebrew text to break down, e.g. משה. ${HEBREW_ONLY}`),
};
type BreakdownArgs = z.infer<z.ZodObject<typeof breakdownInput>>;

const checkInput = {
  claim: z.string().describe(`A claim with two sides joined by =, e.g. משיח = נחש or 2 * חי + 322 = משיח. ${HEBREW_ONLY}`),
};
type CheckArgs = z.infer<z.ZodObject<typeof checkInput>>;

const solveInput = {
  equation: z.string().describe(`An equation with one ?, e.g. משה + ? = תורה. ${HEBREW_ONLY}`),
  limit: z.number().int().min(1).max(100).optional().describe('How many matches to return, 1 to 100, e.g. 10 (default 20)'),
};
type SolveArgs = z.infer<z.ZodObject<typeof solveInput>>;

const connectInput = {
  names: z.string().describe(`Two to five Hebrew names, comma or + separated, e.g. חיים + שרה. ${HEBREW_ONLY}`),
};
type ConnectArgs = z.infer<z.ZodObject<typeof connectInput>>;

const combineInput = {
  names: z.string().describe(`Two to six Hebrew names or phrases, comma or + separated, e.g. משה, אהרן, מרים. ${HEBREW_ONLY}`),
  parsha: z
    .string()
    .optional()
    .describe('Parsha to search, instead of book: English name, common spelling, slug or a Hebrew name in Hebrew letters (Beshalach, beshalach, בשלח), e.g. beshalach or בשלח'),
  book: z
    .string()
    .optional()
    .describe('Book to search, instead of parsha: English name, common spelling, slug or a Hebrew name in Hebrew letters (Psalms, Tehillim, psalms, תהלים), e.g. Psalms or תהלים'),
  chapter: z.number().int().min(1).max(150).optional().describe('Only this chapter of the book, e.g. 23'),
  limit: z.number().int().min(1).max(100).optional().describe('How many results to return, 1 to 100, e.g. 5 (default 10)'),
  use_all: z.boolean().optional().describe('False lets some names go unused, e.g. false (default true: each name exactly once)'),
};
type CombineArgs = z.infer<z.ZodObject<typeof combineInput>>;

const namePasukInput = {
  name: z.string().describe(`A Hebrew name, e.g. שרה. ${HEBREW_ONLY}`),
};
type NamePasukArgs = z.infer<z.ZodObject<typeof namePasukInput>>;

const simchaInput = {
  names: z.string().describe(`One to five Hebrew names, comma or + separated, e.g. חיים + שרה. ${HEBREW_ONLY}`),
  date: z.string().optional().describe('Civil date of the simcha as YYYY-MM-DD, e.g. 2026-03-15'),
  parsha: z
    .string()
    .optional()
    .describe('Parsha to build the vort from: English name, common spelling, slug or a Hebrew name in Hebrew letters (Ki Tavo, ki-tavo, כי תבוא), e.g. ki-tavo or כי תבוא'),
  occasion: z
    .enum(['bar-mitzvah', 'bas-mitzvah', 'wedding', 'bris', 'birthday', 'kiddush', 'other'])
    .optional()
    .describe('Kind of simcha, e.g. bar-mitzvah'),
  age: z.number().int().min(1).max(130).optional().describe('Age being celebrated for a birthday, e.g. 30'),
  il: z.boolean().optional().describe('True for Eretz Yisrael parsha and dates, e.g. true'),
};
type SimchaArgs = z.infer<z.ZodObject<typeof simchaInput>>;

const acrosticInput = {
  letters: z.string().describe(`Two to twenty Hebrew letters, e.g. אלול. ${HEBREW_ONLY}`),
  end: z.enum(['first', 'last']).optional().describe('Take the first letter of each word or the last, e.g. first'),
};
type AcrosticArgs = z.infer<z.ZodObject<typeof acrosticInput>>;

const skipsInput = {
  word: z.string().describe(`A Hebrew word of 3 to 12 letters, e.g. תורה. ${HEBREW_ONLY}`),
  book: z
    .string()
    .describe('One book of Tanach: English name, common spelling, slug or a Hebrew name in Hebrew letters (Genesis, Bereshit, genesis, בראשית), e.g. Genesis or בראשית'),
  max_skip: z.number().int().min(2).max(500).optional().describe('Largest skip to search, 2 to 500, e.g. 50 (default 50)'),
};
type SkipsArgs = z.infer<z.ZodObject<typeof skipsInput>>;

const verseInput = {
  ref: z.string().describe('A pasuk reference, e.g. Genesis 1:1 or בראשית א:א'),
};
type VerseArgs = z.infer<z.ZodObject<typeof verseInput>>;

const dafInput = {
  q: z.string().optional().describe(`A Hebrew name or word, or a number, e.g. משה or 345. ${HEBREW_ONLY} ${DIGITS_ONLY}`),
  ref: z.string().optional().describe('A daf to look at, e.g. Temurah 4 or Berachos 2a'),
  date: z.string().optional().describe('Civil date of the daf as YYYY-MM-DD, e.g. 2026-03-15'),
  tz: z.string().optional().describe('Timezone for the date, e.g. America/New_York'),
  il: z.boolean().optional().describe('True for Eretz Yisrael parsha, e.g. true'),
};
type DafArgs = z.infer<z.ZodObject<typeof dafInput>>;

const todayInput = {
  q: z.string().optional().describe(`A Hebrew name or word to make it personal, e.g. משה. ${HEBREW_ONLY}`),
  date: z.string().optional().describe('Civil date as YYYY-MM-DD, e.g. 2026-03-15 (default today)'),
  tz: z.string().optional().describe('Timezone for the date, e.g. America/New_York'),
  il: z.boolean().optional().describe('True for Eretz Yisrael parsha, e.g. true'),
};
type TodayArgs = z.infer<z.ZodObject<typeof todayInput>>;

const baalHaturimInput = {
  ref: z.string().optional().describe('A pasuk reference, e.g. Genesis 1:1'),
  q: z.string().optional().describe(`A Hebrew word or a number, e.g. שרה or 345. ${HEBREW_ONLY}`),
};
type BaalHaturimArgs = z.infer<z.ZodObject<typeof baalHaturimInput>>;

export function registerTools(server: McpServer, api: ApiClient): void {
  addTool<LookupArgs>(
    server,
    'gematria_lookup',
    {
      title: 'Gematria of a word, name or number',
      description:
        'Finds the gematria value of a Hebrew word or name, or the words and pesukim worth a given number. It returns the value, the top matches with source, the English of each pasuk (JPS 1917) and a rarity note. Matches come in order: whole pesukim first, then phrases the trop reads as one unit, more frequent phrases earlier, each phrase once with its count. Use it for "What is my name\'s gematria?" or "What in Tanach equals 345?". Put a Hebrew word or name (משה) or a number (345) in q; optional book, section, parsha, words, method and limit narrow the list. For the arithmetic use gematria_breakdown; to test a claim use check_gematria_claim; to fill a gap use solve_gematria_equation; to combine several names use combine_names.',
      inputSchema: lookupInput,
      outputSchema: out.lookupOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/lookup', { ...args } as Query) as Promise<Lookup>,
        renderLookup,
      ),
  );

  addTool<BreakdownArgs>(
    server,
    'gematria_breakdown',
    {
      title: 'The arithmetic letter by letter',
      description:
        'Shows the arithmetic of one Hebrew word or phrase letter by letter and in every method: each letter\'s value, each word\'s total, and the total for standard, gadol, katan and the rest. Use it for "How do you get 345 from משה?" or to check someone\'s arithmetic. It returns the letter count, word count, the letters with their values, and every method with its explanation. Put the Hebrew text (up to 100 letters) in q. To find other words with the same value use gematria_lookup; to test a claim that two sides are equal use check_gematria_claim.',
      inputSchema: breakdownInput,
      outputSchema: out.breakdownOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/breakdown', { q: args.q }) as Promise<Breakdown>,
        renderBreakdown,
      ),
  );

  addTool<CheckArgs>(
    server,
    'check_gematria_claim',
    {
      title: 'Is this gematria vort true?',
      description:
        'Checks one gematria claim: whether the two sides are equal, by which method, or how far off it is. It returns each side\'s value and terms, correct or not, the difference, the methods in which it works, how many methods were tried, and how rare the value is. Use it for "I heard a vort that משיח equals נחש — is it true?". Put the whole claim in claim, like "משיח = נחש" or "2 * חי + 322 = משיח", with +, - and a factor like 2 * word. To find what fills a gap use solve_gematria_equation; to see one word\'s arithmetic use gematria_breakdown.',
      inputSchema: checkInput,
      outputSchema: out.checkOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/check', { claim: args.claim }) as Promise<Check>,
        renderCheck,
      ),
  );

  addTool<SolveArgs>(
    server,
    'solve_gematria_equation',
    {
      title: 'Fill the gap in a gematria equation',
      description:
        'Finds the Hebrew words and phrases that fill the gap in a gematria equation with exactly one "?". It returns the number the unknown must have and the Tanach phrases worth that number, with sources, rarity, notes and the English of the pasuk each match stands in (JPS 1917). Use it for "משה + ? = תורה" or "2 * חי + ? = ישראל". Put the equation in equation, with one ?, terms joined by + or -, and a factor like 2 * word. To check an equation that has no gap use check_gematria_claim; to list everything worth one number use gematria_lookup; to break down a word letter by letter use gematria_breakdown; to have operations chosen for names use combine_names.',
      inputSchema: solveInput,
      outputSchema: out.solveOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/solve', { ...args } as Query) as Promise<Solve>,
        renderSolve,
      ),
  );

  addTool<ConnectArgs>(
    server,
    'connect_names',
    {
      title: 'What links two or more names',
      description:
        'Links two to five Hebrew names: each name\'s value, their sum, whether two share a value, the Tanach phrases worth the sum, and for each neighbouring pair what in Tanach equals the gap between them, with the methods in which the names meet. Every match and bridge phrase comes with the English of the whole pasuk it stands in (JPS 1917). Use it for "What connects חיים and שרה?" or "What do our names add up to?". Put 2 to 5 Hebrew names in names, separated by commas or +. For one name\'s own value and matches use gematria_lookup; for pesukim that begin and end with a name\'s letters use name_pasuk; for a whole simcha built from the names use simcha_vort; for arithmetic use combine_names.',
      inputSchema: connectInput,
      outputSchema: out.connectOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/connect', { names: args.names }) as Promise<Connect>,
        renderConnect,
      ),
  );

  addTool<CombineArgs>(
    server,
    'combine_names',
    {
      title: 'Arithmetic on names that equals a pasuk',
      description:
        'Finds arithmetic on 2 to 6 Hebrew names (+ − × ÷, exact only, parentheses), each name used once, that equals a pasuk, phrase or word in one parsha, book or chapter. It returns each expression with names and numbers, the value, the matching text, source, pasuk and English (JPS 1917), the total found and notes. So much freedom matches almost anything, so results are few, simplest first. Use it for "Can משה, אהרן and מרים make something in Beshalach?". Put names in names, and give parsha, or book with optional chapter. For the plain sum and gaps use connect_names; to fill a gap in your own equation use solve_gematria_equation; for one number use gematria_lookup.',
      inputSchema: combineInput,
      outputSchema: out.combineOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/combine', { ...args } as Query) as Promise<Combine>,
        renderCombine,
      ),
  );

  addTool<NamePasukArgs>(
    server,
    'name_pasuk',
    {
      title: 'Pesukim that begin and end with a name',
      description:
        'Finds the pesukim whose first word begins with the first letter of a Hebrew name and whose last word ends with its last letter — the verses said at the end of Shemoneh Esrei. It returns the name, its first and last letters, the count, and each pasuk in Hebrew with its English translation (JPS 1917), its source and whether it contains the name. Use it for "Which pasuk goes with the name שרה?" Put the name in Hebrew in name. For a whole simcha that includes this and more use simcha_vort; to spell a phrase from the initials of words in pesukim use find_acrostic; for a name\'s gematria use gematria_lookup.',
      inputSchema: namePasukInput,
      outputSchema: out.namePasukOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/name-pasuk', { name: args.name }) as Promise<NamePasuk>,
        renderNamePasuk,
      ),
  );

  addTool<SimchaArgs>(
    server,
    'simcha_vort',
    {
      title: 'A vort for a simcha',
      description:
        'Builds a vort for a simcha from the names: their values and sum, that week\'s parsha and the phrases in it worth those values, Tanach matches, name pesukim, the year\'s gematria, that day\'s daf with its matches, and for a birthday the kapitel Tehillim of the new year. Pesukim and matches carry the pasuk\'s English (JPS 1917), and so does the kapitel\'s first verse. Use it for "I need a vort for a bar mitzvah next week" or "Something for a wedding on 2026-03-15". Put 1 to 5 Hebrew names in names; optional date, parsha, occasion, age and il. For only the pasuk of a name use name_pasuk; for the daf alone use match_daf_yomi; for what is on today\'s daf and parsha use gematria_today.',
      inputSchema: simchaInput,
      outputSchema: out.simchaOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/simcha', { ...args } as Query) as Promise<Simcha>,
        renderSimcha,
      ),
  );

  addTool<AcrosticArgs>(
    server,
    'find_acrostic',
    {
      title: 'Acrostic: initials or final letters spell a phrase',
      description:
        'Finds pesukim whose first letters or last letters spell a Hebrew phrase — roshei teivos and sofei teivos. It returns the letters, which end was matched, and each pasuk with the phrase, its source and the English of the whole pasuk (JPS 1917). Use it for "אלול — אני לדודי ודודי לי, where is that in Tanach?". Put 2 to 20 Hebrew letters in letters, and end as first or last. For pesukim that begin with a name\'s first letter and end with its last use name_pasuk; for letters at equal steps through a book use find_letter_skips; for the value of a word or phrase use gematria_lookup.',
      inputSchema: acrosticInput,
      outputSchema: out.acrosticOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/acrostic', { ...args } as Query) as Promise<Acrostic>,
        renderAcrostic,
      ),
  );

  addTool<SkipsArgs>(
    server,
    'find_letter_skips',
    {
      title: 'Letter skips (dilugim) in one book',
      description:
        'Looks for a Hebrew word spelled at equal letter steps (dilugim) inside one book of Tanach, in both directions. It returns each find with its skip and start and end source, the total found, and the number of finds expected by pure chance, which the note says means nothing follows. Use it for "Is תורה spelled in skips in Genesis?". Put a 3 to 12 letter Hebrew word in word, the book in book (required), and optional max_skip. For letters running consecutively through the words of a pasuk use find_acrostic; for a word\'s ordinary value and matches use gematria_lookup.',
      inputSchema: skipsInput,
      outputSchema: out.skipsOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/skips', { ...args } as Query) as Promise<Skips>,
        renderSkips,
      ),
  );

  addTool<VerseArgs>(
    server,
    'explore_verse',
    {
      title: 'Explore one pasuk',
      description:
        'Explores one pasuk: its gematria value, letter and word counts, its value word by word, the English translation of the pasuk (JPS 1917), other pesukim and phrases with the same value (each with the English of its own pasuk), how rare that value is, its parsha and any Kitzur Baal HaTurim comment on it. Use it for "What is the gematria of Genesis 1:1?" or "What has the same value as the first pasuk of the Torah?". Put a reference in ref like "Genesis 1:1", "Bereishis 1:1" or "בראשית א:א". For Kitzur Baal HaTurim by word or number instead of a whole pasuk use search_baal_haturim; for one word\'s arithmetic use gematria_breakdown; for a bare number or name use gematria_lookup.',
      inputSchema: verseInput,
      outputSchema: out.exploreVerseOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/verse', { ref: args.ref }) as Promise<ExploreVerse>,
        renderExploreVerse,
      ),
  );

  addTool<DafArgs>(
    server,
    'match_daf_yomi',
    {
      title: 'A name, word or number on the daf',
      description:
        'Finds a name, word or number on today\'s daf or any daf or date: the tractate and daf, the date, and the phrases on the daf with that value. The daf has no English; a bridge\'s parsha side carries its pasuk\'s English (JPS 1917). With no name in q it returns only the phrases the daf shares with this week\'s parsha (the bridges), rarest first. Use it for "Anything on today\'s daf for my name?" or "What is on the daf for 2026-03-15?". Put the Hebrew word or number in q; give ref (e.g. "Temurah 4" or "Berachos 2a") or date, with tz and il. For the whole day — Hebrew date, parsha and year\'s gematria — use gematria_today; for a simcha use simcha_vort.',
      inputSchema: dafInput,
      outputSchema: out.dafOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/daf', { ...args } as Query) as Promise<Daf>,
        renderDaf,
      ),
  );

  addTool<TodayArgs>(
    server,
    'gematria_today',
    {
      title: 'Today in gematria',
      description:
        'The day in gematria: the Hebrew date, this week\'s parsha, today\'s daf, the gematria of the Hebrew year with matches, and one find shared by the daf and the parsha. A name makes it personal, with that name\'s value in the parsha, on the daf and in Tanach. Pesukim and their matches carry the English of the pasuk (JPS 1917); the daf has none. Use it for "What is today in gematria?" or "Anything for my name today?". Put an optional Hebrew name or word in q, and optional date, tz and il. For one specific daf alone use match_daf_yomi; for a simcha with names and a date use simcha_vort; for a plain lookup of a word or number use gematria_lookup.',
      inputSchema: todayInput,
      outputSchema: out.todayOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/today', { ...args } as Query) as Promise<Today>,
        renderToday,
      ),
  );

  addTool<BaalHaturimArgs>(
    server,
    'search_baal_haturim',
    {
      title: 'What the Kitzur Baal HaTurim said',
      description:
        'Searches what the Kitzur Baal HaTurim wrote, by pasuk, by Hebrew word or by number. It returns each comment with its own source, the English of that pasuk (JPS 1917) and whether it mentions gematria, plus notes. Use it for "What does the Kitzur Baal HaTurim say on Genesis 1:1?" or "Any Kitzur Baal HaTurim on the word שרה?". Give ref (e.g. "Genesis 1:1") or q as a Hebrew word or a number; give at least one. To explore a whole pasuk — its value, word-by-word values, matches and rarity — use explore_verse; for the value of a word or number use gematria_lookup.',
      inputSchema: baalHaturimInput,
      outputSchema: out.baalHaturimOutput,
      annotations: readOnly,
    },
    async (args) =>
      run(
        () => api.get('/v1/baal-haturim', { ...args } as Query) as Promise<BaalHaturim>,
        renderBaalHaturim,
      ),
  );
}
