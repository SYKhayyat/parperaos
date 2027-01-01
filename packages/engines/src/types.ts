import type { SpellSource } from '@parperaos/core';

export interface Assumed {
  typed: string;
  used: string;
  value: number;
  from: SpellSource;
  others: { hebrew: string; value: number }[];
}

export interface Match {
  text: string;
  value: number;
  kind: 'verse' | 'sequence';
  words: number;
  occurrences: number;
  source: { book: string; chapter: number; verse: number; en: string; he: string };
  isUnit: boolean;
  reading?: 'kri';
  english?: string;
  /** This match's value minus the value asked for; set only on searches that go beyond the exact value. */
  difference?: number;
}

export interface NumberProfile {
  hebrew: string;
  /** Only when the number reads as a Hebrew year. */
  year?: { hebrew: number; civil: string };
  /** Every pair of whole numbers that multiply to it, without 1; empty for a prime. */
  factors: [number, number][];
}

export interface Rarity {
  distinctTexts: number;
  percent: number;
  label: 'very rare' | 'rare' | 'uncommon' | 'common';
  note: string;
}

export interface ExpressionReport {
  text: string;
  terms: { text: string; value: number }[];
  result: number;
}

export interface Lookup {
  /** Present when the query was arithmetic; value is then its result. */
  expression?: ExpressionReport;
  query: string;
  kind: 'number' | 'text';
  text: string | null;
  value: number;
  number: NumberProfile;
  method: string;
  /** How many are in this answer; total is how many there are. */
  count: number;
  total: number;
  limit: number;
  offset: number;
  matches: Match[];
  rarity: Rarity | null;
  appearsInTanach: Match | null;
  filters: Record<string, string | number>;
  /** Closest values with matches, given only when `matches` is empty. */
  nearest?: Match[];
  notes: string[];
  assumed?: Assumed[];
}

export interface Breakdown {
  text: string;
  letterCount: number;
  wordCount: number;
  standard: {
    letters: { letter: string; value: number }[];
    words: { word: string; value: number }[];
    total: number;
  };
  methods: { id: string; he: string; en: string; value: number; describe: string }[];
  assumed?: Assumed[];
}

export interface Check {
  claim: string;
  sides: {
    expression: string;
    value: number;
    terms: { text: string; value: number; factor: number }[];
  }[];
  correct: boolean;
  difference: number;
  worksWith: { method: string; en: string; note: string }[];
  methodsTried: number;
  rarity: Rarity;
  verdict: string;
  assumed?: Assumed[];
}

export interface Solve {
  equation: string;
  unknownValue: number;
  total: number;
  limit: number;
  offset: number;
  matches: Match[];
  /** Closest values with matches, given only when `matches` is empty. */
  nearest?: Match[];
  notes: string[];
}

export interface Connect {
  names: { text: string; value: number }[];
  sum: number;
  difference: number | null;
  sameValue: boolean;
  sumMatches: Match[];
  bridges: { from: string; to: string; gap: number; matches: Match[] }[];
  sharedByMethod: { method: string; value: number }[];
  notes: string[];
  assumed?: Assumed[];
}

export interface CombineResult {
  expression: string;
  arithmetic: string;
  value: number;
  text: string;
  kind: 'verse' | 'sequence';
  words: number;
  isUnit: boolean;
  source: Match['source'];
  pasuk: string;
  english?: string;
}

export interface Combine {
  names: { text: string; value: number }[];
  place: { kind: 'parsha' | 'book' | 'chapter'; en: string };
  useAll: boolean;
  totalFound: number;
  results: CombineResult[];
  cut: boolean;
  notes: string[];
  assumed?: Assumed[];
}

export interface NamePasuk {
  name: string;
  first: string;
  last: string;
  count: number;
  verses: {
    text: string;
    textMarked: string;
    source: Match['source'];
    containsName: boolean;
    english?: string;
  }[];
  notes: string[];
  assumed?: Assumed[];
}

export interface PhraseVerse {
  text: string;
  times: number;
  reading?: 'kri';
  source: Match['source'];
  english?: string;
}

export interface Phrase {
  phrase: string;
  words: number;
  total: number;
  occurrences: number;
  limit: number;
  offset: number;
  verses: PhraseVerse[];
  notes: string[];
  assumed?: Assumed[];
}

export interface Acrostic {
  letters: string;
  end: 'first' | 'last';
  verses: { text: string; phrase: string; source: Match['source']; english?: string }[];
  notes: string[];
  assumed?: Assumed[];
}

export interface Skips {
  word: string;
  book: string;
  found: { skip: number; start: Match['source']; end: Match['source'] }[];
  totalFound: number;
  expectedByChance: number;
  note: string;
}

export interface PassageVerse {
  source: Match['source'];
  text: string;
  value: number;
  english?: string;
}

export interface ExplorePassage {
  source: Match['source'];
  verses: PassageVerse[];
  verseCount: number;
  value: number;
  letterCount: number;
  wordCount: number;
}

export interface ExploreVerse {
  source: Match['source'];
  parsha: string | null;
  text: string;
  textMarked: string;
  english?: string;
  value: number;
  letterCount: number;
  wordCount: number;
  words: { word: string; value: number }[];
  sameValue: Match[];
  rarity: Rarity;
  baalHaturim: string[];
}

export interface BaalHaturim {
  items: { source: Match['source']; text: string; mentionsGematria: boolean; english?: string }[];
  notes: string[];
}

export interface PageMatch {
  text: string;
  value: number;
  words: number;
  isUnit: boolean;
  where: string;
  english?: string;
}

export interface Daf {
  daf: {
    tractate: string;
    en: string;
    he: string;
    daf: number;
    approximate: boolean;
    textSource: string;
  };
  date: string | null;
  query: { text: string | null; value: number } | null;
  matches: PageMatch[];
  bridges: { value: number; onDaf: PageMatch; inParsha: PageMatch }[];
  parsha: string | null;
  notes: string[];
  assumed?: Assumed[];
}

export interface Today {
  date: string;
  timezone: string;
  hebrew: {
    he: string;
    year: number;
    yearValue: number;
    yearMatches: Match[];
  };
  parsha: { en: string; he: string; special?: string; shabbos: string };
  daf: Daf['daf'];
  find: { value: number; onDaf: PageMatch; inParsha: PageMatch } | null;
  personal: {
    text: string;
    value: number;
    inParsha: PageMatch[];
    onDaf: PageMatch[];
    inTanach: Match[];
  } | null;
  notes: string[];
  assumed?: Assumed[];
}

export type VortKind = 'parsha' | 'tanach' | 'name-pasuk' | 'daf' | 'tehillim';

export interface VortLink {
  /** The name, or names joined with +, the link is for. */
  for: string;
  /** The phrase sharing the value; the name itself for name-pasuk; the opening pasuk for Tehillim. */
  text: string;
  /** The shared gematria value; for Tehillim, the kapitel number. */
  value: number;
  kind: VortKind;
  where: string;
  source?: Match['source'];
  pasuk?: string;
  english?: string;
}

export interface Vort {
  /** A one-sentence opening for the occasion and the name. */
  idea: string;
  link: VortLink | null;
  /** Plain sentences explaining the link and why the two sides go together. */
  connection: string;
  /** A short warm closing line. */
  takeaway: string;
  /** Simple follow-ups to offer for more. */
  followUps: string[];
}

export interface Simcha {
  names: { text: string; value: number }[];
  sum: number;
  date: string | null;
  hebrewDate: string | null;
  parsha: { en: string; he: string } | null;
  year: { he: string; value: number } | null;
  parshaMatches: { for: string; matches: PageMatch[] }[];
  tanachMatches: Match[];
  pesukim: NamePasuk[];
  daf: Daf['daf'] | null;
  dafMatches: PageMatch[];
  tehillim: { kapitel: number; firstVerse: string; firstVerseEnglish?: string } | null;
  vort: Vort | null;
  notes: string[];
  assumed?: Assumed[];
}

export interface ApiError {
  error: { code: string; message: string; hint: string };
}
