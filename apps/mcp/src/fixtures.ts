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
  Phrase,
  Simcha,
  Skips,
  Solve,
  Today,
} from '@parperaos/engines';

export const API_BASE = 'https://gematria-api.test';
export const BEARER = 'mcp-test-key';

const genesis1_1 = { book: 'genesis', chapter: 1, verse: 1, en: 'Genesis 1:1', he: 'בראשית א:א' };
const exodus2_10 = { book: 'exodus', chapter: 2, verse: 10, en: 'Exodus 2:10', he: 'שמות ב:י' };
const ENGLISH = {
  genesis1_1: 'In the beginning God created the heaven and the earth.',
  genesis17_1: 'And when Abram was ninety years old and nine, the LORD appeared to Abram, and said unto him: ‘I am God Almighty; walk before Me, and be thou wholehearted.',
  exodus2_10: 'And the child grew, and she brought him unto Pharaoh’s daughter, and he became her son. And she called his name Moses, and said: ‘Because I drew him out of the water.’',
  psalms118_5: 'Out of my straits I called upon the LORD; He answered me with great enlargement.',
  deuteronomy26_1: 'And it shall be, when thou art come in unto the land which the LORD thy God giveth thee for an inheritance, and dost possess it, and dwell therein;',
};

export const lookupFixture: Lookup = {
  query: 'משה',
  kind: 'text',
  text: 'משה',
  value: 345,
  number: { hebrew: 'שמ״ה', year: { hebrew: 5345, civil: '1584-1585' }, factors: [[3, 115], [5, 69], [15, 23]] },
  method: 'standard',
  count: 1,
  total: 1,
  limit: 20,
  offset: 0,
  matches: [
    {
      text: 'אל שדי',
      value: 345,
      kind: 'sequence',
      words: 2,
      occurrences: 1,
      source: { book: 'genesis', chapter: 17, verse: 1, en: 'Genesis 17:1', he: 'בראשית יז:א' },
      isUnit: true,
      english: ENGLISH.genesis17_1,
    },
  ],
  rarity: {
    distinctTexts: 1204,
    percent: 0.388,
    label: 'common',
    note: '1204 of 310000 different phrases in Tanach have this value, so a match is easy to find.',
  },
  appearsInTanach: {
    text: 'משה',
    value: 345,
    kind: 'sequence',
    words: 1,
    occurrences: 1,
    source: exodus2_10,
    isUnit: true,
    english: ENGLISH.exodus2_10,
  },
  filters: {},
  notes: ['Standard gematria.'],
};

export const breakdownFixture: Breakdown = {
  text: 'משה',
  letterCount: 3,
  wordCount: 1,
  standard: {
    letters: [
      { letter: 'מ', value: 40 },
      { letter: 'ש', value: 300 },
      { letter: 'ה', value: 5 },
    ],
    words: [{ word: 'משה', value: 345 }],
    total: 345,
  },
  methods: [
    { id: 'standard', he: 'סטנדרטי', en: 'Standard', value: 345, describe: 'Regular letter values.' },
    { id: 'kolel', he: 'כולל', en: 'Kolel', value: 346, describe: 'Standard plus one.' },
  ],
};

export const checkFixture: Check = {
  claim: 'משיח = נחש',
  sides: [
    { expression: 'משיח', value: 358, terms: [{ text: 'משיח', value: 358, factor: 1 }] },
    { expression: 'נחש', value: 358, terms: [{ text: 'נחש', value: 358, factor: 1 }] },
  ],
  correct: true,
  difference: 0,
  worksWith: [{ method: 'standard', en: 'Standard', note: 'both sides are 358' }],
  methodsTried: 1,
  rarity: {
    distinctTexts: 40,
    percent: 0.013,
    label: 'rare',
    note: '40 of 310000 different phrases in Tanach have this value.',
  },
  verdict: 'The claim is right in standard gematria.',
};

export const solveFixture: Solve = {
  equation: 'משה + ? = תורה',
  unknownValue: 266,
  total: 0,
  limit: 20,
  offset: 0,
  matches: [],
  notes: ['No phrases of that value were found.'],
};

export const connectFixture: Connect = {
  names: [
    { text: 'חיים', value: 68 },
    { text: 'שרה', value: 505 },
  ],
  sum: 573,
  difference: 437,
  sameValue: false,
  sumMatches: [],
  bridges: [{ from: 'חיים', to: 'שרה', gap: 437, matches: [] }],
  sharedByMethod: [],
  notes: [],
};

export const combineFixture: Combine = {
  names: [
    { text: 'חיים', value: 68 },
    { text: 'שרה', value: 505 },
  ],
  place: { kind: 'parsha', en: 'Beshalach' },
  useAll: true,
  totalFound: 1,
  results: [
    {
      expression: 'חיים + שרה',
      arithmetic: '68 + 505',
      value: 573,
      text: 'חיים שרה',
      kind: 'sequence',
      words: 2,
      isUnit: true,
      source: { book: 'exodus', chapter: 14, verse: 1, en: 'Exodus 14:1', he: 'שמות יד:א' },
      pasuk: 'חיים שרה',
    },
  ],
  cut: false,
  notes: [],
};

export const namePasukFixture: NamePasuk = {
  name: 'מיכה',
  first: 'מ',
  last: 'ה',
  count: 1,
  verses: [
    {
      text: 'מן המצר קראתי יה ענני במרחב יה',
      textMarked: 'מן המצר קראתי יה ענני במרחב יה',
      source: { book: 'psalms', chapter: 118, verse: 5, en: 'Psalms 118:5', he: 'תהלים קיח:ה' },
      containsName: false,
      english: ENGLISH.psalms118_5,
    },
  ],
  notes: ['Pesukim are sorted with those containing the name first.'],
};

export const simchaFixture: Simcha = {
  names: [
    { text: 'חיים', value: 68 },
    { text: 'שרה', value: 505 },
  ],
  sum: 573,
  date: '2026-03-15',
  hebrewDate: null,
  parsha: { en: 'Ki Tavo', he: 'כי תבוא' },
  year: null,
  parshaMatches: [
    {
      for: 'חיים',
      matches: [
        {
          text: 'ויבן',
          value: 68,
          words: 1,
          isUnit: true,
          where: 'Deuteronomy 26:1',
          english: ENGLISH.deuteronomy26_1,
        },
      ],
    },
  ],
  tanachMatches: [],
  pesukim: [namePasukFixture],
  daf: { tractate: 'temurah', en: 'Temurah', he: 'תמורה', daf: 4, approximate: false, textSource: 'Girsa' },
  dafMatches: [],
  tehillim: null,
  vort: {
    idea: 'The parsha Ki Tavo (כי תבוא) has a phrase worth 68 — the same as חיים.',
    link: {
      for: 'חיים',
      text: 'ויבן',
      value: 68,
      kind: 'parsha',
      where: 'Deuteronomy 26:1',
      source: { book: 'deuteronomy', chapter: 26, verse: 1, en: 'Deuteronomy 26:1', he: 'דברים כו:א' },
      pasuk: 'והיה כי תבוא',
      english: ENGLISH.deuteronomy26_1,
    },
    connection:
      'חיים is worth 68. The same number belongs to ויבן (68), in the parsha Ki Tavo (כי תבוא), Deuteronomy 26:1: “והיה כי תבוא”. In English: “' +
      ENGLISH.deuteronomy26_1 +
      '”. The name and the phrase share one number, and the pasuk is where the idea sits.',
    takeaway: 'A thought to carry: חיים and ויבן are tied together by 68.',
    followUps: ['Show the other matches', 'Show the pasuk for the name'],
  },
  notes: [],
};

export const acrosticFixture: Acrostic = {
  letters: 'אלול',
  end: 'first',
  verses: [
    {
      text: 'אני לדודי ודודי לי',
      phrase: 'אני לדודי ודודי לי',
      source: { book: 'song-of-songs', chapter: 6, verse: 3, en: 'Song of Songs 6:3', he: 'שיר השירים ו:ג' },
      english: 'I am my beloved’s, and my beloved is mine, That feedeth among the lilies.’',
    },
  ],
  notes: [],
};

export const phraseFixture: Phrase = {
  phrase: 'לך לך',
  words: 2,
  total: 1,
  occurrences: 1,
  limit: 20,
  offset: 0,
  verses: [
    {
      text: 'ויאמר יהוה אל אברם לך לך',
      times: 1,
      source: { book: 'genesis', chapter: 12, verse: 1, en: 'Genesis 12:1', he: 'בראשית יב:א' },
      english: 'Now the LORD said unto Abram: ‘Get thee out of thy country.’',
    },
  ],
  notes: [],
};

export const skipsFixture: Skips = {
  word: 'תורה',
  book: 'genesis',
  found: [],
  totalFound: 0,
  expectedByChance: 0,
  note: 'Nothing follows from a find.',
};

export const verseFixture: ExploreVerse = {
  source: genesis1_1,
  parsha: 'bereshit',
  text: 'בראשית ברא אלהים את השמים ואת הארץ',
  textMarked: 'בראשית ברא אלהים את השמים ואת הארץ',
  english: ENGLISH.genesis1_1,
  value: 2701,
  letterCount: 28,
  wordCount: 7,
  words: [
    { word: 'בראשית', value: 913 },
    { word: 'ברא', value: 203 },
    { word: 'אלהים', value: 86 },
    { word: 'את', value: 401 },
    { word: 'השמים', value: 395 },
    { word: 'ואת', value: 407 },
    { word: 'הארץ', value: 296 },
  ],
  sameValue: [],
  rarity: {
    distinctTexts: 1,
    percent: 0.0004,
    label: 'very rare',
    note: '1 of 310000 different phrases in Tanach has this value.',
  },
  baalHaturim: [],
};

export const baalHaturimFixture: BaalHaturim = { items: [], notes: ['No Baal HaTurim comments found.'] };

export const dafFixture: Daf = {
  daf: { tractate: 'temurah', en: 'Temurah', he: 'תמורה', daf: 4, approximate: false, textSource: 'Girsa' },
  date: '2026-12-24',
  query: { text: null, value: 345 },
  matches: [],
  bridges: [],
  parsha: null,
  notes: [],
};

export const todayFixture: Today = {
  date: '2026-12-24',
  timezone: 'America/New_York',
  hebrew: { he: 'כ״ד כסלו תשפ״ז', year: 5787, yearValue: 787, yearMatches: [] },
  parsha: { en: 'Vayigash', he: 'ויגש', shabbos: '2026-12-26' },
  daf: { tractate: 'temurah', en: 'Temurah', he: 'תמורה', daf: 4, approximate: false, textSource: 'Girsa' },
  find: null,
  personal: null,
  notes: [],
};

export const FIXTURES: Record<string, unknown> = {
  '/v1/lookup': lookupFixture,
  '/v1/breakdown': breakdownFixture,
  '/v1/check': checkFixture,
  '/v1/solve': solveFixture,
  '/v1/connect': connectFixture,
  '/v1/combine': combineFixture,
  '/v1/name-pasuk': namePasukFixture,
  '/v1/simcha': simchaFixture,
  '/v1/acrostic': acrosticFixture,
  '/v1/phrase': phraseFixture,
  '/v1/skips': skipsFixture,
  '/v1/verse': verseFixture,
  '/v1/daf': dafFixture,
  '/v1/today': todayFixture,
  '/v1/baal-haturim': baalHaturimFixture,
};

export interface CapturedCall {
  url: URL;
  init: RequestInit | undefined;
}

export function makeFakeFetch(calls: CapturedCall[]): (url: string, init?: RequestInit) => Promise<Response> {
  return async (url, init) => {
    const parsed = new URL(url);
    calls.push({ url: parsed, init });
    const body = FIXTURES[parsed.pathname];
    if (body === undefined) {
      return new Response(
        JSON.stringify({ error: { code: 'not_found', message: 'No such route.', hint: 'Check the path.' } }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
}

export const TOOL_CALLS: { name: string; path: string; args: Record<string, unknown> }[] = [
  { name: 'gematria_lookup', path: '/v1/lookup', args: { q: 'משה', method: 'standard', limit: 5 } },
  { name: 'gematria_breakdown', path: '/v1/breakdown', args: { q: 'משה' } },
  { name: 'check_gematria_claim', path: '/v1/check', args: { claim: 'משיח = נחש' } },
  { name: 'solve_gematria_equation', path: '/v1/solve', args: { equation: 'משה + ? = תורה', limit: 5 } },
  { name: 'connect_names', path: '/v1/connect', args: { names: 'חיים, שרה' } },
  { name: 'combine_names', path: '/v1/combine', args: { names: 'חיים, שרה', parsha: 'beshalach', limit: 5, use_all: true } },
  { name: 'name_pasuk', path: '/v1/name-pasuk', args: { name: 'מיכה' } },
  {
    name: 'simcha_vort',
    path: '/v1/simcha',
    args: { names: 'חיים, שרה', date: '2026-03-15', occasion: 'wedding', il: true },
  },
  { name: 'find_phrase', path: '/v1/phrase', args: { q: 'לך לך', limit: 20 } },
  { name: 'find_acrostic', path: '/v1/acrostic', args: { letters: 'אלול', end: 'first' } },
  { name: 'find_letter_skips', path: '/v1/skips', args: { word: 'תורה', book: 'Genesis', max_skip: 50 } },
  { name: 'explore_verse', path: '/v1/verse', args: { ref: 'Genesis 1:1' } },
  { name: 'match_daf_yomi', path: '/v1/daf', args: { q: 'משה', date: '2026-12-24', il: false } },
  { name: 'gematria_today', path: '/v1/today', args: { q: 'משה', date: '2026-12-24' } },
  { name: 'search_baal_haturim', path: '/v1/baal-haturim', args: { ref: 'Genesis 1:1' } },
];
