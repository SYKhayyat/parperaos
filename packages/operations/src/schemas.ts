// The shape of every answer, as JSON Schema. The OpenAPI document serves these as they
// are, and the MCP server builds its output schemas from them.
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

function nullable(schema: Record<string, unknown>) {
  return { oneOf: [schema, { type: 'null' }] };
}

function arrayOf(items: Record<string, unknown>) {
  return { type: 'array', items };
}

const ENGLISH_DESCRIPTION =
  'The whole pasuk the item stands in, in the JPS 1917 English translation (The Holy Scriptures: A New Translation, public domain, via Sefaria), as plain text.';

const ASSUMED_NOTE =
  'One item for each English name or word that was read as Hebrew; absent when the input was Hebrew letters or a number. The answer was computed from used, so tell the user which spelling was assumed and offer the other spellings: the spelling changes the number.';

const Assumed = {
  type: 'object',
  required: ['typed', 'used', 'value', 'from', 'others'],
  properties: {
    typed: { type: 'string', description: 'The English spelling the caller sent.' },
    used: { type: 'string', description: 'The Hebrew spelling the input was read as; the value was computed from this.' },
    value: { type: 'integer', description: 'Standard gematria of used.' },
    from: {
      type: 'string',
      enum: ['name_list', 'transliteration'],
      description: 'name_list when the spelling is a common Hebrew name, transliteration when it was guessed by rule and should be checked.',
    },
    others: arrayOf({
      type: 'object',
      required: ['hebrew', 'value'],
      properties: {
        hebrew: { type: 'string', description: 'Another likely Hebrew spelling, best first.' },
        value: { type: 'integer', description: 'Standard gematria of hebrew.' },
      },
    }),
  },
};

const assumedField = () => arrayOf(ref('Assumed'));

const SOURCE = {
  type: 'object',
  required: ['book', 'chapter', 'verse', 'en', 'he'],
  properties: {
    book: { type: 'string' },
    chapter: { type: 'integer' },
    verse: { type: 'integer' },
    en: { type: 'string' },
    he: { type: 'string' },
  },
};

const MATCH = {
  type: 'object',
  required: ['text', 'value', 'kind', 'words', 'occurrences', 'source', 'isUnit'],
  properties: {
    text: { type: 'string' },
    value: { type: 'integer' },
    kind: { type: 'string', enum: ['verse', 'sequence'] },
    words: { type: 'integer' },
    occurrences: { type: 'integer' },
    source: ref('Source'),
    isUnit: { type: 'boolean' },
    difference: { type: 'integer', description: 'value minus the value asked for; only on searches beyond the exact value' },
    reading: { type: 'string', enum: ['kri'] },
    english: { type: 'string', description: ENGLISH_DESCRIPTION },
  },
};

const PAGE_MATCH = {
  type: 'object',
  required: ['text', 'value', 'words', 'isUnit', 'where'],
  properties: {
    text: { type: 'string' },
    value: { type: 'integer' },
    words: { type: 'integer' },
    isUnit: { type: 'boolean' },
    where: { type: 'string', description: 'The daf and amud, or a pasuk reference such as Genesis 1:1.' },
    english: {
      type: 'string',
      description: `${ENGLISH_DESCRIPTION} A PageMatch from the daf's own Gemara text has no english.`,
    },
  },
};

const RARITY = {
  type: 'object',
  required: ['distinctTexts', 'percent', 'label', 'note'],
  properties: {
    distinctTexts: { type: 'integer' },
    percent: { type: 'number' },
    label: { type: 'string', enum: ['very rare', 'rare', 'uncommon', 'common'] },
    note: { type: 'string' },
  },
};

const DAF_INFO = {
  type: 'object',
  required: ['tractate', 'en', 'he', 'daf', 'approximate', 'textSource'],
  properties: {
    tractate: { type: 'string' },
    en: { type: 'string' },
    he: { type: 'string' },
    daf: { type: 'integer' },
    approximate: { type: 'boolean' },
    textSource: { type: 'string' },
  },
};

const PAGE = {
  total: { type: 'integer', description: 'How many matches there are in all; offset reaches the rest.' },
  limit: { type: 'integer' },
  offset: { type: 'integer' },
} as const;

const NAME_PASUK = {
  type: 'object',
  required: ['name', 'first', 'last', 'count', 'verses', 'notes'],
  properties: {
    name: { type: 'string' },
    first: { type: 'string' },
    last: { type: 'string' },
    count: { type: 'integer' },
    verses: arrayOf({
      type: 'object',
      required: ['text', 'textMarked', 'source', 'containsName'],
      properties: {
        text: { type: 'string' },
        textMarked: { type: 'string' },
        source: ref('Source'),
        containsName: { type: 'boolean' },
        english: { type: 'string', description: ENGLISH_DESCRIPTION },
      },
    }),
    assumed: { ...assumedField(), description: ASSUMED_NOTE },
    notes: arrayOf({ type: 'string' }),
  },
};

const VORT = {
  type: 'object',
  required: ['idea', 'link', 'connection', 'takeaway', 'followUps'],
  properties: {
    idea: { type: 'string', description: 'A one-sentence opening for the occasion and the name.' },
    link: nullable({
      type: 'object',
      required: ['for', 'text', 'value', 'kind', 'where'],
      properties: {
        for: { type: 'string', description: 'The name, or names joined with +, the link is for.' },
        text: {
          type: 'string',
          description: 'The phrase sharing the value; the name itself for a name-pasuk link; the opening pasuk for a Tehillim link.',
        },
        value: { type: 'integer', description: 'The shared gematria value; for a Tehillim link, the kapitel number.' },
        kind: { type: 'string', enum: ['parsha', 'tanach', 'name-pasuk', 'daf', 'tehillim'] },
        where: { type: 'string', description: 'Source reference, e.g. Genesis 17:1, Temurah 4a, Psalms 23:1.' },
        source: ref('Source'),
        pasuk: { type: 'string', description: 'The whole pasuk in Hebrew, when the link comes from a pasuk.' },
        english: { type: 'string', description: ENGLISH_DESCRIPTION },
      },
    }),
    connection: {
      type: 'string',
      description: 'Plain sentences explaining the link: what each side is, and why they go together.',
    },
    takeaway: { type: 'string', description: 'A short warm closing line.' },
    followUps: arrayOf({ type: 'string', description: 'A simple follow-up the assistant can offer for more.' }),
  },
};

const NOTES = arrayOf({ type: 'string' });
const FINDS = {
  type: 'object',
  required: ['value', 'onDaf', 'inParsha'],
  properties: {
    value: { type: 'integer' },
    onDaf: ref('PageMatch'),
    inParsha: ref('PageMatch'),
  },
};

export const COMPONENT_SCHEMAS = {
  Assumed,
  Source: SOURCE,
  Match: MATCH,
  PageMatch: PAGE_MATCH,
  Rarity: RARITY,
  NumberProfile: {
    type: 'object',
    required: ['hebrew', 'factors'],
    properties: {
      hebrew: { type: 'string', description: 'The number in Hebrew letters.' },
      year: {
        type: 'object',
        description: 'Only when the number reads as a Hebrew year: 5000 to 6000, or 100 to 999 with the 5000 left out.',
        required: ['hebrew', 'civil'],
        properties: { hebrew: { type: 'integer' }, civil: { type: 'string', description: 'The civil years it runs over, e.g. 2026-2027.' } },
      },
      factors: { ...arrayOf(arrayOf({ type: 'integer' })), description: 'Every pair of whole numbers that multiply to it, without 1; empty for a prime.' },
    },
  },
  Lookup: {
    type: 'object',
    required: ['query', 'kind', 'text', 'value', 'number', 'method', 'count', 'total', 'limit', 'offset', 'matches', 'rarity', 'appearsInTanach', 'filters', 'notes'],
    properties: {
      query: { type: 'string' },
      kind: { type: 'string', enum: ['number', 'text'] },
      text: { type: ['string', 'null'] },
      value: { type: 'integer' },
      number: ref('NumberProfile'),
      method: { type: 'string' },
      count: { type: 'integer', description: 'How many matches are in this answer.' },
      ...PAGE,
      matches: arrayOf(ref('Match')),
      nearest: arrayOf(ref('Match')),
      rarity: nullable(ref('Rarity')),
      appearsInTanach: nullable(ref('Match')),
      filters: { type: 'object', additionalProperties: { type: ['string', 'number'] } },
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
      notes: NOTES,
      expression: {
        type: 'object',
        required: ['text', 'terms', 'result'],
        properties: {
          text: { type: 'string' },
          terms: arrayOf({
            type: 'object',
            required: ['text', 'value'],
            properties: { text: { type: 'string' }, value: { type: 'integer' } },
          }),
          result: { type: 'integer' },
        },
      },
    },
  },
  Breakdown: {
    type: 'object',
    required: ['text', 'letterCount', 'wordCount', 'standard', 'methods'],
    properties: {
      text: { type: 'string' },
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
      letterCount: { type: 'integer' },
      wordCount: { type: 'integer' },
      standard: {
        type: 'object',
        required: ['letters', 'words', 'total'],
        properties: {
          letters: arrayOf({
            type: 'object',
            required: ['letter', 'value'],
            properties: { letter: { type: 'string' }, value: { type: 'integer' } },
          }),
          words: arrayOf({
            type: 'object',
            required: ['word', 'value'],
            properties: { word: { type: 'string' }, value: { type: 'integer' } },
          }),
          total: { type: 'integer' },
        },
      },
      methods: arrayOf({
        type: 'object',
        required: ['id', 'he', 'en', 'value', 'describe'],
        properties: {
          id: { type: 'string' },
          he: { type: 'string' },
          en: { type: 'string' },
          value: { type: 'integer' },
          describe: { type: 'string' },
        },
      }),
    },
  },
  Check: {
    type: 'object',
    required: ['claim', 'sides', 'correct', 'difference', 'worksWith', 'methodsTried', 'rarity', 'verdict'],
    properties: {
      claim: { type: 'string' },
      sides: arrayOf({
        type: 'object',
        required: ['expression', 'value', 'terms'],
        properties: {
          expression: { type: 'string' },
          value: { type: 'integer' },
          terms: arrayOf({
            type: 'object',
            required: ['text', 'value', 'factor'],
            properties: {
              text: { type: 'string' },
              value: { type: 'integer' },
              factor: { type: 'integer' },
            },
          }),
        },
      }),
      correct: { type: 'boolean' },
      difference: { type: 'integer' },
      worksWith: arrayOf({
        type: 'object',
        required: ['method', 'en', 'note'],
        properties: { method: { type: 'string' }, en: { type: 'string' }, note: { type: 'string' } },
      }),
      methodsTried: { type: 'integer' },
      rarity: ref('Rarity'),
      verdict: { type: 'string' },
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
    },
  },
  Solve: {
    type: 'object',
    required: ['equation', 'unknownValue', 'total', 'limit', 'offset', 'matches', 'notes'],
    properties: {
      equation: { type: 'string' },
      unknownValue: { type: 'integer' },
      ...PAGE,
      matches: arrayOf(ref('Match')),
      nearest: arrayOf(ref('Match')),
      notes: NOTES,
    },
  },
  Connect: {
    type: 'object',
    required: ['names', 'sum', 'difference', 'sameValue', 'sumMatches', 'bridges', 'sharedByMethod', 'notes'],
    properties: {
      names: arrayOf({
        type: 'object',
        required: ['text', 'value'],
        properties: { text: { type: 'string' }, value: { type: 'integer' } },
      }),
      sum: { type: 'integer' },
      difference: { type: ['integer', 'null'] },
      sameValue: { type: 'boolean' },
      sumMatches: arrayOf(ref('Match')),
      bridges: arrayOf({
        type: 'object',
        required: ['from', 'to', 'gap', 'matches'],
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          gap: { type: 'integer' },
          matches: arrayOf(ref('Match')),
        },
      }),
      sharedByMethod: arrayOf({
        type: 'object',
        required: ['method', 'value'],
        properties: { method: { type: 'string' }, value: { type: 'integer' } },
      }),
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
      notes: NOTES,
    },
  },
  Combine: {
    type: 'object',
    required: ['names', 'place', 'useAll', 'totalFound', 'results', 'cut', 'notes'],
    properties: {
      names: arrayOf({
        type: 'object',
        required: ['text', 'value'],
        properties: { text: { type: 'string' }, value: { type: 'integer' } },
      }),
      place: {
        type: 'object',
        required: ['kind', 'en'],
        properties: { kind: { type: 'string', enum: ['parsha', 'book', 'chapter'] }, en: { type: 'string' } },
      },
      useAll: { type: 'boolean' },
      totalFound: { type: 'integer' },
      results: arrayOf({
        type: 'object',
        required: ['expression', 'arithmetic', 'value', 'text', 'kind', 'words', 'isUnit', 'source', 'pasuk'],
        properties: {
          expression: { type: 'string' },
          arithmetic: { type: 'string' },
          value: { type: 'integer' },
          text: { type: 'string' },
          kind: { type: 'string', enum: ['verse', 'sequence'] },
          words: { type: 'integer' },
          isUnit: { type: 'boolean' },
          source: ref('Source'),
          pasuk: { type: 'string' },
          english: { type: 'string', description: ENGLISH_DESCRIPTION },
        },
      }),
      cut: { type: 'boolean' },
      notes: NOTES,
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
    },
  },
  NamePasuk: NAME_PASUK,
  Vort: VORT,
  Acrostic: {
    type: 'object',
    required: ['letters', 'end', 'verses', 'notes'],
    properties: {
      letters: { type: 'string' },
      end: { type: 'string', enum: ['first', 'last'] },
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
      verses: arrayOf({
        type: 'object',
        required: ['text', 'phrase', 'source'],
        properties: {
          text: { type: 'string' },
          phrase: { type: 'string' },
          source: ref('Source'),
          english: { type: 'string', description: ENGLISH_DESCRIPTION },
        },
      }),
      notes: NOTES,
    },
  },
  Phrase: {
    type: 'object',
    required: ['phrase', 'words', 'total', 'occurrences', 'limit', 'offset', 'verses', 'notes'],
    properties: {
      phrase: { type: 'string' },
      words: { type: 'integer' },
      total: { type: 'integer', description: 'Pesukim that hold the phrase, before paging.' },
      occurrences: { type: 'integer', description: 'Times the phrase stands; one pasuk may hold it twice.' },
      limit: { type: 'integer' },
      offset: { type: 'integer' },
      verses: arrayOf({
        type: 'object',
        required: ['text', 'times', 'source'],
        properties: {
          text: { type: 'string', description: 'The whole pasuk as written.' },
          times: { type: 'integer' },
          reading: { type: 'string', enum: ['kri'], description: 'Set when the phrase is only how the pasuk is read.' },
          source: ref('Source'),
          english: { type: 'string', description: ENGLISH_DESCRIPTION },
        },
      }),
      notes: NOTES,
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
    },
  },
  Skips: {
    type: 'object',
    required: ['word', 'book', 'found', 'totalFound', 'expectedByChance', 'note'],
    properties: {
      word: { type: 'string' },
      book: { type: 'string' },
      found: arrayOf({
        type: 'object',
        required: ['skip', 'start', 'end'],
        properties: { skip: { type: 'integer' }, start: ref('Source'), end: ref('Source') },
      }),
      totalFound: { type: 'integer' },
      expectedByChance: { type: 'number' },
      note: { type: 'string' },
    },
  },
  VerseOrPassage: { oneOf: [ref('ExploreVerse'), ref('ExplorePassage')] },
  ExplorePassage: {
    type: 'object',
    required: ['source', 'verses', 'verseCount', 'value', 'letterCount', 'wordCount'],
    properties: {
      source: ref('Source'),
      verses: arrayOf({
        type: 'object',
        required: ['source', 'text', 'value'],
        properties: {
          source: ref('Source'),
          text: { type: 'string' },
          value: { type: 'integer' },
          english: { type: 'string', description: ENGLISH_DESCRIPTION },
        },
      }),
      verseCount: { type: 'integer' },
      value: { type: 'integer', description: 'The total of all the verse values.' },
      letterCount: { type: 'integer' },
      wordCount: { type: 'integer' },
    },
  },
  ExploreVerse: {
    type: 'object',
    required: ['source', 'parsha', 'text', 'textMarked', 'value', 'letterCount', 'wordCount', 'words', 'sameValue', 'rarity', 'baalHaturim'],
    properties: {
      source: ref('Source'),
      parsha: { type: ['string', 'null'] },
      text: { type: 'string' },
      textMarked: { type: 'string' },
      english: { type: 'string', description: ENGLISH_DESCRIPTION },
      value: { type: 'integer' },
      letterCount: { type: 'integer' },
      wordCount: { type: 'integer' },
      words: arrayOf({
        type: 'object',
        required: ['word', 'value'],
        properties: { word: { type: 'string' }, value: { type: 'integer' } },
      }),
      sameValue: arrayOf(ref('Match')),
      rarity: ref('Rarity'),
      baalHaturim: arrayOf({ type: 'string' }),
    },
  },
  BaalHaturim: {
    type: 'object',
    required: ['items', 'notes'],
    properties: {
      items: arrayOf({
        type: 'object',
        required: ['source', 'text', 'mentionsGematria'],
        properties: {
          source: ref('Source'),
          text: { type: 'string' },
          mentionsGematria: { type: 'boolean' },
          english: { type: 'string', description: ENGLISH_DESCRIPTION },
        },
      }),
      notes: NOTES,
    },
  },
  Daf: {
    type: 'object',
    required: ['daf', 'date', 'query', 'matches', 'bridges', 'parsha', 'notes'],
    properties: {
      daf: ref('DafInfo'),
      date: { type: ['string', 'null'] },
      query: nullable({
        type: 'object',
        required: ['text', 'value'],
        properties: { text: { type: ['string', 'null'] }, value: { type: 'integer' } },
      }),
      matches: arrayOf(ref('PageMatch')),
      bridges: arrayOf({
        type: 'object',
        required: ['value', 'onDaf', 'inParsha'],
        properties: { value: { type: 'integer' }, onDaf: ref('PageMatch'), inParsha: ref('PageMatch') },
      }),
      parsha: { type: ['string', 'null'] },
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
      notes: NOTES,
    },
  },
  Today: {
    type: 'object',
    required: ['date', 'timezone', 'hebrew', 'parsha', 'daf', 'find', 'personal', 'notes'],
    properties: {
      date: { type: 'string' },
      timezone: { type: 'string' },
      hebrew: {
        type: 'object',
        required: ['he', 'year', 'yearValue', 'yearMatches'],
        properties: {
          he: { type: 'string' },
          year: { type: 'integer' },
          yearValue: { type: 'integer' },
          yearMatches: arrayOf(ref('Match')),
        },
      },
      parsha: {
        type: 'object',
        required: ['en', 'he', 'shabbos'],
        properties: {
          en: { type: 'string' },
          he: { type: 'string' },
          special: { type: 'string' },
          shabbos: { type: 'string' },
        },
      },
      daf: ref('DafInfo'),
      find: nullable(FINDS),
      personal: nullable({
        type: 'object',
        required: ['text', 'value', 'inParsha', 'onDaf', 'inTanach'],
        properties: {
          text: { type: 'string' },
          value: { type: 'integer' },
          inParsha: arrayOf(ref('PageMatch')),
          onDaf: arrayOf(ref('PageMatch')),
          inTanach: arrayOf(ref('Match')),
        },
      }),
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
      notes: NOTES,
    },
  },
  Simcha: {
    type: 'object',
    required: ['names', 'sum', 'date', 'hebrewDate', 'parsha', 'year', 'parshaMatches', 'tanachMatches', 'pesukim', 'daf', 'dafMatches', 'tehillim', 'vort', 'notes'],
    properties: {
      names: arrayOf({
        type: 'object',
        required: ['text', 'value'],
        properties: { text: { type: 'string' }, value: { type: 'integer' } },
      }),
      sum: { type: 'integer' },
      date: { type: ['string', 'null'] },
      hebrewDate: { type: ['string', 'null'] },
      parsha: nullable({
        type: 'object',
        required: ['en', 'he'],
        properties: { en: { type: 'string' }, he: { type: 'string' } },
      }),
      year: nullable({
        type: 'object',
        required: ['he', 'value'],
        properties: { he: { type: 'string' }, value: { type: 'integer' } },
      }),
      parshaMatches: arrayOf({
        type: 'object',
        required: ['for', 'matches'],
        properties: { for: { type: 'string' }, matches: arrayOf(ref('PageMatch')) },
      }),
      tanachMatches: arrayOf(ref('Match')),
      pesukim: arrayOf(ref('NamePasuk')),
      daf: nullable(ref('DafInfo')),
      dafMatches: arrayOf(ref('PageMatch')),
      tehillim: nullable({
        type: 'object',
        required: ['kapitel', 'firstVerse'],
        properties: {
          kapitel: { type: 'integer' },
          firstVerse: { type: 'string' },
          firstVerseEnglish: { type: 'string', description: ENGLISH_DESCRIPTION },
        },
      }),
      vort: nullable(ref('Vort')),
      assumed: { ...assumedField(), description: ASSUMED_NOTE },
      notes: NOTES,
    },
  },
  DafInfo: DAF_INFO,
  Health: {
    type: 'object',
    required: ['ok', 'corpus', 'counts'],
    properties: {
      ok: { type: 'boolean', const: true },
      corpus: { type: ['string', 'null'] },
      counts: { type: 'object', additionalProperties: { type: 'integer' } },
    },
  },
};

export type SchemaName = keyof typeof COMPONENT_SCHEMAS;
