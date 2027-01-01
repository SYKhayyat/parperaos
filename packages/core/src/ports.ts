import type { MethodId } from './methods';

export interface Entry {
  value: number;
  rank: number;
  text: string;
  kind: 'verse' | 'sequence';
  words: number;
  book: string;
  chapter: number;
  verse: number;
  wordStart: number;
  isUnit: boolean;
  occurrences: number;
  isRepeat: boolean;
  reading: 'ksiv' | 'kri';
}

export interface VerseRow {
  id: number;
  book: string;
  chapter: number;
  verse: number;
  parsha: string | null;
  text: string;
  textMarked: string;
  value: number;
  firstLetters: string;
  lastLetters: string;
}

export interface MethodRow {
  method: MethodId;
  value: number;
  text: string;
  kind: 'verse' | 'sequence';
  words: number;
  book: string;
  chapter: number;
  verse: number;
  isUnit: boolean;
  occurrences: number;
}

export interface BaalHaturimRow {
  id: number;
  verseId: number;
  text: string;
  mentionsGematria: boolean;
  book: string;
  chapter: number;
  verse: number;
}

export interface DafRow {
  ref: string;
  tractate: string;
  daf: number;
  amud: 'a' | 'b' | null;
  text: string;
  approximate: boolean;
}

export interface LookupFilter {
  book?: string;
  section?: 'torah' | 'neviim' | 'ksuvim';
  /** One parsha, or the parshiyos read together that week. */
  parshiyos?: string[];
  words?: number;
  limit: number;
  /** How many to skip, in the order of the answer. */
  offset?: number;
  includeRepeats?: boolean;
  /** Leave out this text: a word is never its own match. */
  excludeText?: string;
}

export interface ValueStats {
  value: number;
  distinctTexts: number;
  totalRows: number;
  allDistinctTexts: number;
}

export interface PhrasePlace {
  book: string;
  chapter: number;
  verse: number;
  reading: 'ksiv' | 'kri';
}

export interface IndexStore {
  lookup(value: number, f: LookupFilter): Promise<Entry[]>;
  lookupMethod(method: MethodId, value: number, f: LookupFilter): Promise<MethodRow[]>;
  /** How many rows a lookup of each value has in all, whatever the limit and offset. */
  countByValue(method: MethodId, values: number[], f: Omit<LookupFilter, 'limit' | 'offset'>): Promise<number[]>;
  /** The closest value below and above `value` that has a phrase passing the filter. */
  nearestValues(method: MethodId, value: number, f: LookupFilter): Promise<number[]>;
  valueStats(value: number): Promise<ValueStats>;
  valueStatsMany(values: number[]): Promise<ValueStats[]>;
  findText(text: string): Promise<Entry | null>;
  verse(book: string, chapter: number, verse: number): Promise<VerseRow | null>;
  /** Every place a phrase of 1 to 3 words stands, one row per time it stands there. */
  phrasePlaces(value: number, text: string): Promise<PhrasePlace[]>;
  versesAt(refs: { book: string; chapter: number; verse: number }[]): Promise<VerseRow[]>;
  versesInParsha(slug: string): Promise<VerseRow[]>;
  chapter(book: string, chapter: number): Promise<VerseRow[]>;
  versesInBook(book: string): Promise<VerseRow[]>;
  versesByEnds(first: string, last: string, limit: number): Promise<VerseRow[]>;
  acrostic(letters: string, end: 'first' | 'last', limit: number): Promise<VerseRow[]>;
  bookLetters(book: string): Promise<{ letters: string; verseStarts: { chapter: number; verse: number; at: number }[] }>;
  baalHaturim(f: { verseId?: number; text?: string; onlyGematria?: boolean; limit: number }): Promise<BaalHaturimRow[]>;
  daf(tractate: string, daf: number): Promise<DafRow[]>;
  english(refs: { book: string; chapter: number; verse: number }[]): Promise<(string | null)[]>;
  meta(): Promise<Record<string, string>>;
}

export interface SourceVerse {
  book: string;
  chapter: number;
  verse: number;
  ksiv: string;
  kri: string | null;
}

export interface TextSource {
  name: string;
  licence: string;
  verses(): Iterable<SourceVerse> | AsyncIterable<SourceVerse>;
}

export const ENGLISH_TABLE_SQL = `CREATE TABLE IF NOT EXISTS english (
  book TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (book, chapter, verse)
) WITHOUT ROWID`;

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS entries (
  value INTEGER NOT NULL,
  rank INTEGER NOT NULL,
  text TEXT NOT NULL,
  kind TEXT NOT NULL,
  words INTEGER NOT NULL,
  book TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  word_start INTEGER NOT NULL,
  is_unit INTEGER NOT NULL,
  occurrences INTEGER NOT NULL,
  is_repeat INTEGER NOT NULL,
  reading TEXT NOT NULL,
  PRIMARY KEY (value, rank)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS verses (
  id INTEGER PRIMARY KEY,
  book TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  parsha TEXT,
  text TEXT NOT NULL,
  text_marked TEXT NOT NULL,
  value INTEGER NOT NULL,
  first_letters TEXT NOT NULL,
  last_letters TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS method_values (
  method TEXT NOT NULL,
  value INTEGER NOT NULL,
  rank INTEGER NOT NULL,
  text TEXT NOT NULL,
  kind TEXT NOT NULL,
  words INTEGER NOT NULL,
  book TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  PRIMARY KEY (method, value, rank)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS baal_haturim (
  id INTEGER PRIMARY KEY,
  verse_id INTEGER NOT NULL,
  text TEXT NOT NULL,
  text_plain TEXT NOT NULL DEFAULT '',
  mentions_gematria INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS dapim (
  ref TEXT PRIMARY KEY,
  tractate TEXT NOT NULL,
  daf INTEGER NOT NULL,
  amud TEXT,
  text TEXT NOT NULL,
  approximate INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS texts (
  text TEXT PRIMARY KEY,
  value INTEGER NOT NULL,
  rank INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS value_stats (
  value INTEGER PRIMARY KEY,
  distinct_texts INTEGER NOT NULL,
  total_rows INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS book_letters (
  book TEXT PRIMARY KEY,
  letters TEXT NOT NULL,
  verse_starts_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

${ENGLISH_TABLE_SQL};

CREATE INDEX IF NOT EXISTS idx_verses_ref ON verses(book, chapter, verse);
CREATE INDEX IF NOT EXISTS idx_verses_parsha ON verses(parsha);
CREATE INDEX IF NOT EXISTS idx_baal_haturim_verse ON baal_haturim(verse_id);
CREATE INDEX IF NOT EXISTS idx_dapim_daf ON dapim(tractate, daf);
CREATE INDEX IF NOT EXISTS idx_texts_value ON texts(value);
`;
