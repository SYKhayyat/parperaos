import { z } from 'zod';

const assumedSchema = z
  .array(
    z.object({
      typed: z.string(),
      used: z.string(),
      value: z.number(),
      from: z.enum(['name_list', 'transliteration']),
      others: z.array(z.object({ hebrew: z.string(), value: z.number() })),
    }),
  )
  .optional();

const sourceSchema = z.object({
  book: z.string(),
  chapter: z.number(),
  verse: z.number(),
  en: z.string(),
  he: z.string(),
});

const matchSchema = z.object({
  text: z.string(),
  value: z.number(),
  kind: z.enum(['verse', 'sequence']),
  words: z.number(),
  occurrences: z.number(),
  source: sourceSchema,
  isUnit: z.boolean(),
  reading: z.literal('kri').optional(),
  english: z.string().optional(),
  difference: z.number().optional(),
});

const raritySchema = z.object({
  distinctTexts: z.number(),
  percent: z.number(),
  label: z.enum(['very rare', 'rare', 'uncommon', 'common']),
  note: z.string(),
});

const pageMatchSchema = z.object({
  text: z.string(),
  value: z.number(),
  words: z.number(),
  isUnit: z.boolean(),
  where: z.string(),
  english: z.string().optional(),
});

const dafInfoSchema = z.object({
  tractate: z.string(),
  en: z.string(),
  he: z.string(),
  daf: z.number(),
  approximate: z.boolean(),
  textSource: z.string(),
});

const namePasukSchema = z.object({
  name: z.string(),
  first: z.string(),
  last: z.string(),
  count: z.number(),
  verses: z.array(
    z.object({
      text: z.string(),
      textMarked: z.string(),
      source: sourceSchema,
      containsName: z.boolean(),
      english: z.string().optional(),
    }),
  ),
  assumed: assumedSchema,
  notes: z.array(z.string()),
});

export const lookupOutput = z.object({
  query: z.string(),
  kind: z.enum(['number', 'text']),
  text: z.string().nullable(),
  value: z.number(),
  method: z.string(),
  count: z.number(),
  matches: z.array(matchSchema),
  nearest: z.array(matchSchema).optional(),
  rarity: raritySchema.nullable(),
  appearsInTanach: matchSchema.nullable(),
  filters: z.record(z.union([z.string(), z.number()])),
  assumed: assumedSchema,
  notes: z.array(z.string()),
  expression: z
    .object({
      text: z.string(),
      terms: z.array(z.object({ text: z.string(), value: z.number() })),
      result: z.number(),
    })
    .optional(),
});

export const breakdownOutput = z.object({
  text: z.string(),
  assumed: assumedSchema,
  letterCount: z.number(),
  wordCount: z.number(),
  standard: z.object({
    letters: z.array(z.object({ letter: z.string(), value: z.number() })),
    words: z.array(z.object({ word: z.string(), value: z.number() })),
    total: z.number(),
  }),
  methods: z.array(
    z.object({
      id: z.string(),
      he: z.string(),
      en: z.string(),
      value: z.number(),
      describe: z.string(),
    }),
  ),
});

export const checkOutput = z.object({
  claim: z.string(),
  sides: z.array(
    z.object({
      expression: z.string(),
      value: z.number(),
      terms: z.array(z.object({ text: z.string(), value: z.number(), factor: z.number() })),
    }),
  ),
  correct: z.boolean(),
  difference: z.number(),
  worksWith: z.array(z.object({ method: z.string(), en: z.string(), note: z.string() })),
  methodsTried: z.number(),
  rarity: raritySchema,
  verdict: z.string(),
  assumed: assumedSchema,
});

export const solveOutput = z.object({
  equation: z.string(),
  unknownValue: z.number(),
  matches: z.array(matchSchema),
  nearest: z.array(matchSchema).optional(),
  notes: z.array(z.string()),
});

export const connectOutput = z.object({
  names: z.array(z.object({ text: z.string(), value: z.number() })),
  sum: z.number(),
  difference: z.number().nullable(),
  sameValue: z.boolean(),
  sumMatches: z.array(matchSchema),
  bridges: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      gap: z.number(),
      matches: z.array(matchSchema),
    }),
  ),
  sharedByMethod: z.array(z.object({ method: z.string(), value: z.number() })),
  assumed: assumedSchema,
  notes: z.array(z.string()),
});

export const combineOutput = z.object({
  names: z.array(z.object({ text: z.string(), value: z.number() })),
  place: z.object({ kind: z.enum(['parsha', 'book', 'chapter']), en: z.string() }),
  useAll: z.boolean(),
  totalFound: z.number(),
  results: z.array(
    z.object({
      expression: z.string(),
      arithmetic: z.string(),
      value: z.number(),
      text: z.string(),
      kind: z.enum(['verse', 'sequence']),
      words: z.number(),
      isUnit: z.boolean(),
      source: sourceSchema,
      pasuk: z.string(),
      english: z.string().optional(),
    }),
  ),
  cut: z.boolean(),
  notes: z.array(z.string()),
  assumed: assumedSchema,
});

export const namePasukOutput = namePasukSchema;

export const acrosticOutput = z.object({
  letters: z.string(),
  end: z.enum(['first', 'last']),
  verses: z.array(
    z.object({
      text: z.string(),
      phrase: z.string(),
      source: sourceSchema,
      english: z.string().optional(),
    }),
  ),
  assumed: assumedSchema,
  notes: z.array(z.string()),
});

export const phraseOutput = z.object({
  phrase: z.string(),
  words: z.number(),
  total: z.number(),
  occurrences: z.number(),
  limit: z.number(),
  offset: z.number(),
  verses: z.array(
    z.object({
      text: z.string(),
      times: z.number(),
      reading: z.literal('kri').optional(),
      source: sourceSchema,
      english: z.string().optional(),
    }),
  ),
  notes: z.array(z.string()),
  assumed: assumedSchema,
});

export const skipsOutput = z.object({
  word: z.string(),
  book: z.string(),
  found: z.array(
    z.object({
      skip: z.number(),
      start: sourceSchema,
      end: sourceSchema,
    }),
  ),
  totalFound: z.number(),
  expectedByChance: z.number(),
  note: z.string(),
});

export const exploreVerseOutput = z.object({
  source: sourceSchema,
  value: z.number(),
  letterCount: z.number(),
  wordCount: z.number(),
  parsha: z.string().nullable().optional(),
  text: z.string().optional(),
  textMarked: z.string().optional(),
  english: z.string().optional(),
  words: z.array(z.object({ word: z.string(), value: z.number() })).optional(),
  sameValue: z.array(matchSchema).optional(),
  rarity: raritySchema.optional(),
  baalHaturim: z.array(z.string()).optional(),
  verses: z
    .array(z.object({ source: sourceSchema, text: z.string(), value: z.number(), english: z.string().optional() }))
    .optional(),
  verseCount: z.number().optional(),
});

export const baalHaturimOutput = z.object({
  items: z.array(
    z.object({
      source: sourceSchema,
      text: z.string(),
      mentionsGematria: z.boolean(),
      english: z.string().optional(),
    }),
  ),
  notes: z.array(z.string()),
});

export const dafOutput = z.object({
  daf: dafInfoSchema,
  date: z.string().nullable(),
  query: z.object({ text: z.string().nullable(), value: z.number() }).nullable(),
  matches: z.array(pageMatchSchema),
  bridges: z.array(
    z.object({
      value: z.number(),
      onDaf: pageMatchSchema,
      inParsha: pageMatchSchema,
    }),
  ),
  parsha: z.string().nullable(),
  assumed: assumedSchema,
  notes: z.array(z.string()),
});

export const todayOutput = z.object({
  date: z.string(),
  timezone: z.string(),
  hebrew: z.object({
    he: z.string(),
    year: z.number(),
    yearValue: z.number(),
    yearMatches: z.array(matchSchema),
  }),
  parsha: z.object({
    en: z.string(),
    he: z.string(),
    special: z.string().optional(),
    shabbos: z.string(),
  }),
  daf: dafInfoSchema,
  find: z
    .object({
      value: z.number(),
      onDaf: pageMatchSchema,
      inParsha: pageMatchSchema,
    })
    .nullable(),
  personal: z
    .object({
      text: z.string(),
      value: z.number(),
      inParsha: z.array(pageMatchSchema),
      onDaf: z.array(pageMatchSchema),
      inTanach: z.array(matchSchema),
    })
    .nullable(),
  assumed: assumedSchema,
  notes: z.array(z.string()),
});

export const simchaOutput = z.object({
  names: z.array(z.object({ text: z.string(), value: z.number() })),
  sum: z.number(),
  date: z.string().nullable(),
  hebrewDate: z.string().nullable(),
  parsha: z.object({ en: z.string(), he: z.string() }).nullable(),
  year: z.object({ he: z.string(), value: z.number() }).nullable(),
  parshaMatches: z.array(
    z.object({
      for: z.string(),
      matches: z.array(pageMatchSchema),
    }),
  ),
  tanachMatches: z.array(matchSchema),
  pesukim: z.array(namePasukSchema),
  daf: dafInfoSchema.nullable(),
  dafMatches: z.array(pageMatchSchema),
  tehillim: z
    .object({ kapitel: z.number(), firstVerse: z.string(), firstVerseEnglish: z.string().optional() })
    .nullable(),
  assumed: assumedSchema,
  notes: z.array(z.string()),
});
