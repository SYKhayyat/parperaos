import { InputError, LETTER_VALUES, FINAL_TO_REGULAR, normalize } from './text';
import { TRACTATES, SUB_TRACTATES, hebrewNumeral } from './calendar';

export type BookSection = 'torah' | 'neviim' | 'ksuvim';

export interface Book {
  slug: string;
  he: string;
  en: string;
  aliases: string[];
  section: BookSection;
}

export const BOOKS: Book[] = [
  { slug: 'genesis', he: 'בראשית', en: 'Genesis', aliases: ['Bereshis', 'Bereishis', 'Bereshit', 'Breishit', 'בראשית'], section: 'torah' },
  { slug: 'exodus', he: 'שמות', en: 'Exodus', aliases: ['Shemos', 'Shemot', 'Shmot', 'שמות'], section: 'torah' },
  { slug: 'leviticus', he: 'ויקרא', en: 'Leviticus', aliases: ['Vayikra', 'ויקרא'], section: 'torah' },
  { slug: 'numbers', he: 'במדבר', en: 'Numbers', aliases: ['Bamidbar', 'Bemidbar', 'במדבר'], section: 'torah' },
  { slug: 'deuteronomy', he: 'דברים', en: 'Deuteronomy', aliases: ['Devarim', 'Devorim', 'Dvarim', 'דברים'], section: 'torah' },
  { slug: 'joshua', he: 'יהושע', en: 'Joshua', aliases: ['Yehoshua', 'יהושע'], section: 'neviim' },
  { slug: 'judges', he: 'שופטים', en: 'Judges', aliases: ['Shoftim', 'Shofetim', 'שופטים'], section: 'neviim' },
  { slug: 'i-samuel', he: 'שמואל א', en: 'I Samuel', aliases: ['1 Samuel', 'First Samuel', 'Shmuel I', 'Shmuel Aleph', 'Shmuel Alef', 'שמואל א', 'ש״א'], section: 'neviim' },
  { slug: 'ii-samuel', he: 'שמואל ב', en: 'II Samuel', aliases: ['2 Samuel', 'Second Samuel', 'Shmuel II', 'Shmuel Bet', 'שמואל ב', 'ש״ב'], section: 'neviim' },
  { slug: 'i-kings', he: 'מלכים א', en: 'I Kings', aliases: ['1 Kings', 'First Kings', 'Melachim I', 'Melachim Aleph', 'מלכים א', 'מל״א'], section: 'neviim' },
  { slug: 'ii-kings', he: 'מלכים ב', en: 'II Kings', aliases: ['2 Kings', 'Second Kings', 'Melachim II', 'Melachim Bet', 'מלכים ב', 'מל״ב'], section: 'neviim' },
  { slug: 'isaiah', he: 'ישעיהו', en: 'Isaiah', aliases: ['Yeshayahu', 'Yishayahu', 'ישעיהו', 'ישעיה'], section: 'neviim' },
  { slug: 'jeremiah', he: 'ירמיהו', en: 'Jeremiah', aliases: ['Yirmiyahu', 'Yirmeyahu', 'ירמיהו', 'ירמיה'], section: 'neviim' },
  { slug: 'ezekiel', he: 'יחזקאל', en: 'Ezekiel', aliases: ['Yechezkel', 'Yehezkel', 'יחזקאל'], section: 'neviim' },
  { slug: 'hosea', he: 'הושע', en: 'Hosea', aliases: ['Hoshea', 'הושע'], section: 'neviim' },
  { slug: 'joel', he: 'יואל', en: 'Joel', aliases: ['Yoel', 'יואל'], section: 'neviim' },
  { slug: 'amos', he: 'עמוס', en: 'Amos', aliases: ['עמוס'], section: 'neviim' },
  { slug: 'obadiah', he: 'עובדיה', en: 'Obadiah', aliases: ['Ovadiah', 'Ovadia', 'Ovadyah', 'עובדיה'], section: 'neviim' },
  { slug: 'jonah', he: 'יונה', en: 'Jonah', aliases: ['Yonah', 'יונה'], section: 'neviim' },
  { slug: 'micah', he: 'מיכה', en: 'Micah', aliases: ['Michah', 'Mikha', 'מיכה'], section: 'neviim' },
  { slug: 'nahum', he: 'נחום', en: 'Nahum', aliases: ['Nachum', 'נחום'], section: 'neviim' },
  { slug: 'habakkuk', he: 'חבקוק', en: 'Habakkuk', aliases: ['Havakkuk', 'Chavakuk', 'Habakuk', 'חבקוק'], section: 'neviim' },
  { slug: 'zephaniah', he: 'צפניה', en: 'Zephaniah', aliases: ['Tzephaniah', 'Tzephania', 'צפניה'], section: 'neviim' },
  { slug: 'haggai', he: 'חגי', en: 'Haggai', aliases: ['Chaggai', 'חגי'], section: 'neviim' },
  { slug: 'zechariah', he: 'זכריה', en: 'Zechariah', aliases: ['Zachariah', 'Zecharia', 'Zekharia', 'זכריה'], section: 'neviim' },
  { slug: 'malachi', he: 'מלאכי', en: 'Malachi', aliases: ['מלאכי'], section: 'neviim' },
  { slug: 'psalms', he: 'תהילים', en: 'Psalms', aliases: ['Psalm', 'Tehillim', 'Tehilim', 'תהלים', 'תהילים'], section: 'ksuvim' },
  { slug: 'proverbs', he: 'משלי', en: 'Proverbs', aliases: ['Mishlei', 'Mishle', 'משלי'], section: 'ksuvim' },
  { slug: 'job', he: 'איוב', en: 'Job', aliases: ['Iyov', 'איוב'], section: 'ksuvim' },
  { slug: 'song-of-songs', he: 'שיר השירים', en: 'Song of Songs', aliases: ['Shir HaShirim', 'Song of Solomon', 'Canticles', 'שיר השירים', 'שה״ש'], section: 'ksuvim' },
  { slug: 'ruth', he: 'רות', en: 'Ruth', aliases: ['Rus', 'Rut', 'רות'], section: 'ksuvim' },
  { slug: 'lamentations', he: 'איכה', en: 'Lamentations', aliases: ['Eichah', 'Eicha', 'איכה'], section: 'ksuvim' },
  { slug: 'ecclesiastes', he: 'קהלת', en: 'Ecclesiastes', aliases: ['Koheles', 'Kohelet', 'Koheleth', 'קהלת'], section: 'ksuvim' },
  { slug: 'esther', he: 'אסתר', en: 'Esther', aliases: ['אסתר'], section: 'ksuvim' },
  { slug: 'daniel', he: 'דניאל', en: 'Daniel', aliases: ['דניאל'], section: 'ksuvim' },
  { slug: 'ezra', he: 'עזרא', en: 'Ezra', aliases: ['עזרא'], section: 'ksuvim' },
  { slug: 'nehemiah', he: 'נחמיה', en: 'Nehemiah', aliases: ['Nechemia', 'Nechemyah', 'נחמיה'], section: 'ksuvim' },
  { slug: 'i-chronicles', he: 'דברי הימים א', en: 'I Chronicles', aliases: ['1 Chronicles', 'Divrei HaYamim I', 'דברי הימים א', 'דה״א'], section: 'ksuvim' },
  { slug: 'ii-chronicles', he: 'דברי הימים ב', en: 'II Chronicles', aliases: ['2 Chronicles', 'Divrei HaYamim II', 'דברי הימים ב', 'דה״ב'], section: 'ksuvim' },
];

function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u05F3\u05F4'"`׳״.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function hebrewNumber(s: string): number | null {
  const letters = [...s].filter((ch) => LETTER_VALUES[ch] !== undefined);
  if (letters.length === 0) return null;
  let sum = 0;
  for (const ch of letters) sum += LETTER_VALUES[FINAL_TO_REGULAR[ch] ?? ch];
  return sum > 0 ? sum : null;
}

interface AliasEntry<T> {
  key: string;
  value: T;
}

const BOOK_ALIASES: AliasEntry<Book>[] = (() => {
  const list: AliasEntry<Book>[] = [];
  for (const b of BOOKS) {
    for (const name of [b.slug, b.en, b.he, ...b.aliases]) {
      list.push({ key: fold(name), value: b });
    }
  }
  return list.sort((a, b) => b.key.length - a.key.length);
})();

function matchBook(input: string): { book: Book; rest: string } | null {
  const folded = fold(input);
  for (const entry of BOOK_ALIASES) {
    if (!entry.key) continue;
    if (folded === entry.key) return { book: entry.value, rest: '' };
    if (folded.startsWith(entry.key + ' ')) return { book: entry.value, rest: folded.slice(entry.key.length).trim() };
  }
  return null;
}

function parsePart(s: string): number | null {
  const trimmed = s.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  if (/^[\u05D0-\u05EA\u05F3\u05F4]+$/.test(trimmed)) return hebrewNumber(trimmed);
  return null;
}

export interface Ref {
  book: string;
  chapter: number;
  verse: number;
}

export function parseRef(s: string): Ref {
  const matched = matchBook(s);
  if (!matched) throw new InputError('bad_reference', `Unknown book in reference: ${s}`, 'Try a reference like Genesis 1:1 or בראשית א:א.');
  const rest = matched.rest.replace(/[\u05F3\u05F4'"]/g, '');
  const m = /^(.+?)\s*[:,]\s*(.+)$/.exec(rest) ?? /^(\S+)\s+(\S+)$/.exec(rest);
  if (!m) throw new InputError('bad_reference', `Missing chapter and verse in reference: ${s}`, 'Try a reference like Genesis 1:1 or בראשית א:א.');
  const chapter = parsePart(m[1]);
  const verse = parsePart(m[2]);
  if (chapter === null || verse === null || chapter < 1 || verse < 1) {
    throw new InputError('bad_reference', `Cannot read chapter and verse in reference: ${s}`, 'Try a reference like Genesis 1:1 or בראשית א:א.');
  }
  return { book: matched.book.slug, chapter, verse };
}

export interface PassageRef {
  book: string;
  chapter: number;
  from: number | null;
  to: number | null;
}

const PASSAGE_HINT = 'Try a range like Genesis 1:1-5 or a whole chapter like Psalms 23.';

export function parsePassage(s: string): PassageRef | null {
  const matched = matchBook(s);
  if (!matched || /\d\.\d/.test(s)) return null;
  const rest = matched.rest.replace(/[\u05F3\u05F4'"]/g, '');
  const book = matched.book.slug;
  const range = /^([^\s:,]+)\s*[:,\s]\s*([^\s:,]+?)\s*[-\u2013\u2014\u05BE]\s*(.+)$/.exec(rest);
  if (range) {
    const [chapter, from, to] = [range[1], range[2], range[3]].map(parsePart);
    if (!chapter || !from || !to) {
      throw new InputError('bad_reference', `Cannot read the range in reference: ${s}. A range stays inside one chapter.`, PASSAGE_HINT);
    }
    if (to < from) throw new InputError('bad_reference', `The range runs backwards in reference: ${s}`, PASSAGE_HINT);
    return { book, chapter, from, to };
  }
  const chapter = parsePart(rest);
  return chapter ? { book, chapter, from: null, to: null } : null;
}

export function formatRef(book: string, chapter: number, verse: number): { en: string; he: string } {
  const found = BOOKS.find((b) => b.slug === book);
  if (!found) throw new InputError('bad_reference', `Unknown book: ${book}`, 'Send a book slug like genesis.');
  return {
    en: `${found.en} ${chapter}:${verse}`,
    he: `${found.he} ${hebrewNumeral(chapter).replace(/[\u05F3\u05F4]/g, '')}:${hebrewNumeral(verse).replace(/[\u05F3\u05F4]/g, '')}`,
  };
}

export interface DafRef {
  tractate: string;
  daf: number;
  amud: 'a' | 'b' | null;
}

const TRACTATE_ALIASES: AliasEntry<{ slug: string }>[] = (() => {
  const extras: Record<string, string[]> = {
    berakhot: ['berachos', 'berachot', 'berakhot', 'brachos', 'ברכות'],
    shabbat: ['shabbos', 'shabbat', 'שבת'],
    eruvin: ['eruvin', 'עירובין'],
    pesachim: ['pesachim', 'פסחים'],
    shekalim: ['shekalim', 'שקלים'],
    yoma: ['yoma', 'יומא'],
    sukkah: ['sukkah', 'sukkos', 'סוכה'],
    beitzah: ['beitzah', 'beitzah', 'ביצה'],
    'rosh-hashanah': ['rosh hashana', 'rosh hashanah', 'ראש השנה'],
    taanit: ['taanis', 'taanit', 'תענית'],
    megillah: ['megillah', 'מגילה'],
    'moed-katan': ['moed katan', 'מועד קטן'],
    chagigah: ['chagigah', 'חגיגה'],
    yevamot: ['yevamos', 'yevamot', 'יבמות'],
    ketubot: ['kesubos', 'ketubot', 'כתובות'],
    nedarim: ['nedarim', 'נדרים'],
    nazir: ['nazir', 'נזיר'],
    sotah: ['sotah', 'סוטה'],
    gittin: ['gittin', 'גיטין'],
    kiddushin: ['kiddushin', 'קידושין'],
    'bava-kamma': ['bava kamma', 'bava kama', 'בבא קמא'],
    'bava-metzia': ['bava metzia', 'bava metziah', 'בבא מציעא'],
    'bava-batra': ['bava basra', 'bava batra', 'בבא בתרא'],
    sanhedrin: ['sanhedrin', 'סנהדרין'],
    makkot: ['makkos', 'makkot', 'מכות'],
    shevuot: ['shevuos', 'shevuot', 'שבועות'],
    'avodah-zarah': ['avodah zarah', 'avodah zarrah', 'עבודה זרה'],
    horayot: ['horayos', 'horayot', 'הוריות'],
    zevachim: ['zevachim', 'זבחים'],
    menachot: ['menachos', 'menachot', 'מנחות'],
    chullin: ['chullin', 'חולין'],
    bekhorot: ['bechoros', 'bekhorot', 'בכורות'],
    arakhin: ['arachin', 'arakhin', 'ערכין'],
    temurah: ['temurah', 'תמורה'],
    keritot: ['kerisos', 'keritot', 'כריתות'],
    meilah: ['meilah', 'מעילה'],
    niddah: ['niddah', 'nida', 'נידה'],
    kinnim: ['kinnim', 'קינים'],
    tamid: ['tamid', 'תמיד'],
    middot: ['midos', 'middot', 'מידות'],
  };
  const list: AliasEntry<{ slug: string }>[] = [];
  const slugs = new Set<string>();
  for (const t of TRACTATES) slugs.add(t.slug);
  for (const s of SUB_TRACTATES) slugs.add(s.slug);
  for (const slug of slugs) {
    const names = new Set<string>(extras[slug] ?? []);
    const en = TRACTATES.find((t) => t.slug === slug)?.en ?? SUB_TRACTATES.find((t) => t.slug === slug)?.en;
    const he = TRACTATES.find((t) => t.slug === slug)?.he ?? SUB_TRACTATES.find((t) => t.slug === slug)?.he;
    names.add(slug); names.add(slug.replace(/-/g, ' '));
    if (en) names.add(en);
    if (he) names.add(he);
    for (const name of names) list.push({ key: fold(name), value: { slug } });
  }
  return list.sort((a, b) => b.key.length - a.key.length);
})();

export function parseDaf(s: string): DafRef {
  const folded = fold(s);
  let tractate: string | null = null;
  let rest = '';
  for (const entry of TRACTATE_ALIASES) {
    if (!entry.key) continue;
    if (folded === entry.key) {
      tractate = entry.value.slug;
      rest = '';
      break;
    }
    if (folded.startsWith(entry.key + ' ')) {
      tractate = entry.value.slug;
      rest = folded.slice(entry.key.length).trim();
      break;
    }
  }
  if (!tractate) throw new InputError('bad_reference', `Unknown tractate in daf reference: ${s}`, 'Try a daf like Berachos 2a or ברכות ב.');
  rest = rest.replace(/[.:]+$/g, '').trim();
  if (!rest) throw new InputError('bad_reference', `Missing daf number in: ${s}`, 'Try a daf like Berachos 2a or ברכות ב.');
  let daf: number | null = null;
  let amud: 'a' | 'b' | null = null;
  const eng = /^(\d+)(?:\s*([ab]))?$/.exec(rest.replace(/\s+/g, ' '));
  if (eng) {
    daf = Number(eng[1]);
    const letter = eng[2];
    if (letter === 'a' || letter === 'b') amud = letter;
  } else {
    const tokens = rest.split(' ').filter(Boolean);
    if (tokens.length >= 1) {
      const num = parsePart(tokens[0]);
      if (num !== null) {
        daf = num;
        const tail = tokens.slice(1).join(' ');
        if (/^\u05E2?[\u05F3\u05F4"']?[\u05D0]$/.test(tail) || tail === 'א' || tail === 'עא') amud = 'a';
        else if (/^\u05E2?[\u05F3\u05F4"']?[\u05D1]$/.test(tail) || tail === 'ב' || tail === 'עב') amud = 'b';
        else if (tail === '') amud = null;
      }
    }
  }
  if (daf === null || daf < 2 || !Number.isInteger(daf)) {
    throw new InputError('bad_reference', `Cannot read a daf from: ${s}`, 'Try a daf like Berachos 2a or ברכות ב.');
  }
  return { tractate, daf, amud };
}
