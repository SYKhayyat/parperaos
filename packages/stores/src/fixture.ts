import { plainText } from '@parperaos/core';
import type { Query, SqlValue } from './driver';

function insert(table: string, row: Record<string, SqlValue>): Query {
  const cols = Object.keys(row);
  return {
    sql: `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    params: Object.values(row),
  };
}

// Values were added up by hand: בראשית 913, ברא 203, אלהים 86 -> 1202.
// והארץ 302, היתה 420, תהו 411 -> 1133. ויכלו 72, השמים 395, והארץ 302 -> 769.
// ואלה 42, שמות 746, בני 62 -> 850. משיח = נחש = 358.
export function seedStatements(): Query[] {
  const verses: Record<string, SqlValue>[] = [
    {
      id: 1, book: 'genesis', chapter: 1, verse: 1, parsha: 'bereshit',
      text: 'בראשית ברא אלהים',
      text_marked: 'בְּרֵאשִׁית בָּרָא אֱלֹהִים',
      value: 1202, first_letters: 'בבא', last_letters: 'תאמ',
    },
    {
      id: 2, book: 'genesis', chapter: 1, verse: 2, parsha: 'bereshit',
      text: 'והארץ היתה תהו',
      text_marked: 'וְהָאָרֶץ הָיְתָה תֹהוּ',
      value: 1133, first_letters: 'והת', last_letters: 'צהו',
    },
    {
      id: 3, book: 'genesis', chapter: 2, verse: 1, parsha: 'bereshit',
      text: 'ויכלו השמים והארץ',
      text_marked: 'וַיְכֻלּוּ הַשָּׁמַיִם וְהָאָרֶץ',
      value: 769, first_letters: 'והו', last_letters: 'ומצ',
    },
    {
      id: 4, book: 'exodus', chapter: 1, verse: 1, parsha: 'shemot',
      text: 'ואלה שמות בני',
      text_marked: 'וְאֵלֶּה שְׁמוֹת בְּנֵי',
      value: 850, first_letters: 'ושב', last_letters: 'התי',
    },
  ];

  const entries: Record<string, SqlValue>[] = [
    { value: 913, rank: 1, text: 'בראשית', kind: 'sequence', words: 1, book: 'genesis', chapter: 1, verse: 1, word_start: 1, is_unit: 1, occurrences: 2, is_repeat: 0, reading: 'ksiv' },
    { value: 913, rank: 2, text: 'בראשית', kind: 'sequence', words: 1, book: 'genesis', chapter: 2, verse: 1, word_start: 1, is_unit: 1, occurrences: 2, is_repeat: 1, reading: 'ksiv' },
    { value: 1116, rank: 1, text: 'בראשית ברא', kind: 'sequence', words: 2, book: 'genesis', chapter: 1, verse: 1, word_start: 1, is_unit: 0, occurrences: 1, is_repeat: 0, reading: 'ksiv' },
    { value: 1202, rank: 1, text: 'בראשית ברא אלהים', kind: 'verse', words: 3, book: 'genesis', chapter: 1, verse: 1, word_start: 1, is_unit: 1, occurrences: 1, is_repeat: 0, reading: 'ksiv' },
    { value: 358, rank: 1, text: 'משיח', kind: 'sequence', words: 1, book: 'exodus', chapter: 1, verse: 1, word_start: 1, is_unit: 1, occurrences: 1, is_repeat: 0, reading: 'ksiv' },
    { value: 358, rank: 2, text: 'נחש', kind: 'sequence', words: 1, book: 'genesis', chapter: 1, verse: 2, word_start: 2, is_unit: 1, occurrences: 1, is_repeat: 0, reading: 'ksiv' },
    { value: 358, rank: 3, text: 'משיח', kind: 'sequence', words: 1, book: 'genesis', chapter: 1, verse: 1, word_start: 1, is_unit: 1, occurrences: 2, is_repeat: 1, reading: 'kri' },
  ];

  const texts: Record<string, SqlValue>[] = [
    { text: 'בראשית', value: 913, rank: 1 },
    { text: 'משיח', value: 358, rank: 1 },
    { text: 'נחש', value: 358, rank: 2 },
    { text: 'בראשית ברא אלהים', value: 1202, rank: 1 },
    { text: 'בראשית ברא', value: 1116, rank: 1 },
  ];

  const methods: Record<string, SqlValue>[] = [
    { method: 'standard', value: 913, rank: 1, text: 'בראשית', kind: 'sequence', words: 1, book: 'genesis', chapter: 1, verse: 1 },
    { method: 'kolel', value: 914, rank: 1, text: 'בראשית', kind: 'sequence', words: 1, book: 'genesis', chapter: 1, verse: 1 },
    { method: 'kolel', value: 1117, rank: 1, text: 'בראשית ברא', kind: 'sequence', words: 2, book: 'genesis', chapter: 1, verse: 1 },
    { method: 'standard', value: 358, rank: 1, text: 'משיח', kind: 'sequence', words: 1, book: 'exodus', chapter: 1, verse: 1 },
    { method: 'standard', value: 358, rank: 2, text: 'נחש', kind: 'sequence', words: 1, book: 'genesis', chapter: 1, verse: 2 },
  ];

  const baalTexts: [number, number, string, number][] = [
    [1, 1, 'בראשית — לשון ברא', 0],
    [2, 1, 'ברא אלהים בגימטריא אלף', 1],
    [3, 4, 'ואלה שמות — לשון בני ישראל', 0],
  ];
  const baal: Record<string, SqlValue>[] = baalTexts.map(([id, verseId, text, gematria]) => ({
    id, verse_id: verseId, text, text_plain: plainText(text), mentions_gematria: gematria,
  }));

  const dapim: Record<string, SqlValue>[] = [
    { ref: 'berakhot-2a', tractate: 'berakhot', daf: 2, amud: 'a', text: 'תנא משמיה דרבי יוחנן', approximate: 0 },
    { ref: 'berakhot-2b', tractate: 'berakhot', daf: 2, amud: 'b', text: 'אמר רבי חנינא', approximate: 0 },
    { ref: 'kinnim-23a', tractate: 'kinnim', daf: 23, amud: 'a', text: 'קינים אינן אלא על הטומאה', approximate: 1 },
  ];

  const english: Record<string, SqlValue>[] = [
    { book: 'genesis', chapter: 1, verse: 1, text: 'In the beginning God created the heaven and the earth.' },
    { book: 'genesis', chapter: 1, verse: 2, text: 'Now the earth was unformed and void, and darkness was upon the face of the deep; and the spirit of God hovered over the face of the waters.' },
    { book: 'genesis', chapter: 2, verse: 1, text: 'And the heaven and the earth were finished, and all the host of them.' },
    { book: 'exodus', chapter: 1, verse: 1, text: 'NOW THESE are the names of the sons of Israel, who came into Egypt with Jacob; every man came with his household:' },
  ];

  const meta: Record<string, SqlValue>[] = [
    { key: 'corpus', value: 'Miqra al pi haMesorah' },
    { key: 'distinct_texts', value: '5' },
  ];

  const stats: Record<string, SqlValue>[] = [
    { value: 358, distinct_texts: 2, total_rows: 3 },
    { value: 913, distinct_texts: 1, total_rows: 2 },
  ];

  const bookLetters: Record<string, SqlValue>[] = [
    {
      book: 'genesis',
      letters: 'בראשיתבראאלהיםוהארצהיתהתהוויכלוהשמיםוהארץ',
      verse_starts_json: JSON.stringify([
        { chapter: 1, verse: 1, at: 0 },
        { chapter: 1, verse: 2, at: 14 },
        { chapter: 2, verse: 1, at: 26 },
      ]),
    },
  ];

  return [
    ...verses.map((r) => insert('verses', r)),
    ...entries.map((r) => insert('entries', r)),
    ...texts.map((r) => insert('texts', r)),
    ...methods.map((r) => insert('method_values', r)),
    ...baal.map((r) => insert('baal_haturim', r)),
    ...dapim.map((r) => insert('dapim', r)),
    ...english.map((r) => insert('english', r)),
    ...meta.map((r) => insert('meta', r)),
    ...stats.map((r) => insert('value_stats', r)),
    ...bookLetters.map((r) => insert('book_letters', r)),
  ];
}
