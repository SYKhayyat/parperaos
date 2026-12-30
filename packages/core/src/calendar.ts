import { InputError } from './text';

export interface Parsha {
  slug: string;
  he: string;
  en: string;
  book: string;
  from: [number, number];
  to: [number, number];
}

export const PARSHIYOS: Parsha[] = [
  { slug: 'bereshit', he: 'בראשית', en: "Bereshit", book: 'genesis', from: [1, 1], to: [6, 8] },
  { slug: 'noach', he: 'נח', en: "Noach", book: 'genesis', from: [6, 9], to: [11, 32] },
  { slug: 'lech-lecha', he: 'לך לך', en: "Lech Lecha", book: 'genesis', from: [12, 1], to: [17, 27] },
  { slug: 'vayera', he: 'וירא', en: "Vayera", book: 'genesis', from: [18, 1], to: [22, 24] },
  { slug: 'chayei-sara', he: 'חיי שרה', en: "Chayei Sara", book: 'genesis', from: [23, 1], to: [25, 18] },
  { slug: 'toldot', he: 'תולדות', en: "Toldot", book: 'genesis', from: [25, 19], to: [28, 9] },
  { slug: 'vayetzei', he: 'ויצא', en: "Vayetzei", book: 'genesis', from: [28, 10], to: [32, 3] },
  { slug: 'vayishlach', he: 'וישלח', en: "Vayishlach", book: 'genesis', from: [32, 4], to: [36, 43] },
  { slug: 'vayeshev', he: 'וישב', en: "Vayeshev", book: 'genesis', from: [37, 1], to: [40, 23] },
  { slug: 'miketz', he: 'מקץ', en: "Miketz", book: 'genesis', from: [41, 1], to: [44, 17] },
  { slug: 'vayigash', he: 'ויגש', en: "Vayigash", book: 'genesis', from: [44, 18], to: [47, 27] },
  { slug: 'vayechi', he: 'ויחי', en: "Vayechi", book: 'genesis', from: [47, 28], to: [50, 26] },
  { slug: 'shemot', he: 'שמות', en: "Shemot", book: 'exodus', from: [1, 1], to: [6, 1] },
  { slug: 'vaera', he: 'וארא', en: "Vaera", book: 'exodus', from: [6, 2], to: [9, 35] },
  { slug: 'bo', he: 'בא', en: "Bo", book: 'exodus', from: [10, 1], to: [13, 16] },
  { slug: 'beshalach', he: 'בשלח', en: "Beshalach", book: 'exodus', from: [13, 17], to: [17, 16] },
  { slug: 'yitro', he: 'יתרו', en: "Yitro", book: 'exodus', from: [18, 1], to: [20, 23] },
  { slug: 'mishpatim', he: 'משפטים', en: "Mishpatim", book: 'exodus', from: [21, 1], to: [24, 18] },
  { slug: 'terumah', he: 'תרומה', en: "Terumah", book: 'exodus', from: [25, 1], to: [27, 19] },
  { slug: 'tetzaveh', he: 'תצוה', en: "Tetzaveh", book: 'exodus', from: [27, 20], to: [30, 10] },
  { slug: 'ki-tisa', he: 'כי תשא', en: "Ki Tisa", book: 'exodus', from: [30, 11], to: [34, 35] },
  { slug: 'vayakhel', he: 'ויקהל', en: "Vayakhel", book: 'exodus', from: [35, 1], to: [38, 20] },
  { slug: 'pekudei', he: 'פקודי', en: "Pekudei", book: 'exodus', from: [38, 21], to: [40, 38] },
  { slug: 'vayikra', he: 'ויקרא', en: "Vayikra", book: 'leviticus', from: [1, 1], to: [5, 26] },
  { slug: 'tzav', he: 'צו', en: "Tzav", book: 'leviticus', from: [6, 1], to: [8, 36] },
  { slug: 'shmini', he: 'שמיני', en: "Shmini", book: 'leviticus', from: [9, 1], to: [11, 47] },
  { slug: 'tazria', he: 'תזריע', en: "Tazria", book: 'leviticus', from: [12, 1], to: [13, 59] },
  { slug: 'metzora', he: 'מצורע', en: "Metzora", book: 'leviticus', from: [14, 1], to: [15, 33] },
  { slug: 'achrei-mot', he: 'אחרי מות', en: "Achrei Mot", book: 'leviticus', from: [16, 1], to: [18, 30] },
  { slug: 'kedoshim', he: 'קדושים', en: "Kedoshim", book: 'leviticus', from: [19, 1], to: [20, 27] },
  { slug: 'emor', he: 'אמור', en: "Emor", book: 'leviticus', from: [21, 1], to: [24, 23] },
  { slug: 'behar', he: 'בהר', en: "Behar", book: 'leviticus', from: [25, 1], to: [26, 2] },
  { slug: 'bechukotai', he: 'בחוקתי', en: "Bechukotai", book: 'leviticus', from: [26, 3], to: [27, 34] },
  { slug: 'bamidbar', he: 'במדבר', en: "Bamidbar", book: 'numbers', from: [1, 1], to: [4, 20] },
  { slug: 'nasso', he: 'נשא', en: "Nasso", book: 'numbers', from: [4, 21], to: [7, 89] },
  { slug: 'behaalotcha', he: 'בהעלותך', en: "Beha'alotcha", book: 'numbers', from: [8, 1], to: [12, 16] },
  { slug: 'shlach', he: 'שלח', en: "Sh'lach", book: 'numbers', from: [13, 1], to: [15, 41] },
  { slug: 'korach', he: 'קרח', en: "Korach", book: 'numbers', from: [16, 1], to: [18, 32] },
  { slug: 'chukat', he: 'חקת', en: "Chukat", book: 'numbers', from: [19, 1], to: [22, 1] },
  { slug: 'balak', he: 'בלק', en: "Balak", book: 'numbers', from: [22, 2], to: [25, 9] },
  { slug: 'pinchas', he: 'פנחס', en: "Pinchas", book: 'numbers', from: [25, 10], to: [30, 1] },
  { slug: 'matot', he: 'מטות', en: "Matot", book: 'numbers', from: [30, 2], to: [32, 42] },
  { slug: 'masei', he: 'מסעי', en: "Masei", book: 'numbers', from: [33, 1], to: [36, 13] },
  { slug: 'devarim', he: 'דברים', en: "Devarim", book: 'deuteronomy', from: [1, 1], to: [3, 22] },
  { slug: 'vaetchanan', he: 'ואתחנן', en: "Vaetchanan", book: 'deuteronomy', from: [3, 23], to: [7, 11] },
  { slug: 'eikev', he: 'עקב', en: "Eikev", book: 'deuteronomy', from: [7, 12], to: [11, 25] },
  { slug: 'reeh', he: 'ראה', en: "Re'eh", book: 'deuteronomy', from: [11, 26], to: [16, 17] },
  { slug: 'shoftim', he: 'שופטים', en: "Shoftim", book: 'deuteronomy', from: [16, 18], to: [21, 9] },
  { slug: 'ki-teitzei', he: 'כי תצא', en: "Ki Teitzei", book: 'deuteronomy', from: [21, 10], to: [25, 19] },
  { slug: 'ki-tavo', he: 'כי תבוא', en: "Ki Tavo", book: 'deuteronomy', from: [26, 1], to: [29, 8] },
  { slug: 'nitzavim', he: 'נצבים', en: "Nitzavim", book: 'deuteronomy', from: [29, 9], to: [30, 20] },
  { slug: 'vayeilech', he: 'וילך', en: "Vayeilech", book: 'deuteronomy', from: [31, 1], to: [31, 30] },
  { slug: 'haazinu', he: 'האזינו', en: "Ha'Azinu", book: 'deuteronomy', from: [32, 1], to: [32, 52] },
  { slug: 'vzot-haberachah', he: 'וזאת הברכה', en: "V'Zot HaBerachah", book: 'deuteronomy', from: [33, 1], to: [34, 12] },
];

export interface Tractate {
  slug: string;
  he: string;
  en: string;
  last: number;
}

export const TRACTATES: Tractate[] = [
  { slug: 'berakhot', he: 'ברכות', en: 'Berachos', last: 64 },
  { slug: 'shabbat', he: 'שבת', en: 'Shabbos', last: 157 },
  { slug: 'eruvin', he: 'עירובין', en: 'Eruvin', last: 105 },
  { slug: 'pesachim', he: 'פסחים', en: 'Pesachim', last: 121 },
  { slug: 'shekalim', he: 'שקלים', en: 'Shekalim', last: 22 },
  { slug: 'yoma', he: 'יומא', en: 'Yoma', last: 88 },
  { slug: 'sukkah', he: 'סוכה', en: 'Sukkah', last: 56 },
  { slug: 'beitzah', he: 'ביצה', en: 'Beitzah', last: 40 },
  { slug: 'rosh-hashanah', he: 'ראש השנה', en: 'Rosh Hashanah', last: 35 },
  { slug: 'taanit', he: 'תענית', en: 'Taanis', last: 31 },
  { slug: 'megillah', he: 'מגילה', en: 'Megillah', last: 32 },
  { slug: 'moed-katan', he: 'מועד קטן', en: 'Moed Katan', last: 29 },
  { slug: 'chagigah', he: 'חגיגה', en: 'Chagigah', last: 27 },
  { slug: 'yevamot', he: 'יבמות', en: 'Yevamos', last: 122 },
  { slug: 'ketubot', he: 'כתובות', en: 'Kesubos', last: 112 },
  { slug: 'nedarim', he: 'נדרים', en: 'Nedarim', last: 91 },
  { slug: 'nazir', he: 'נזיר', en: 'Nazir', last: 66 },
  { slug: 'sotah', he: 'סוטה', en: 'Sotah', last: 49 },
  { slug: 'gittin', he: 'גיטין', en: 'Gittin', last: 90 },
  { slug: 'kiddushin', he: 'קידושין', en: 'Kiddushin', last: 82 },
  { slug: 'bava-kamma', he: 'בבא קמא', en: 'Bava Kamma', last: 119 },
  { slug: 'bava-metzia', he: 'בבא מציעא', en: 'Bava Metzia', last: 119 },
  { slug: 'bava-batra', he: 'בבא בתרא', en: 'Bava Basra', last: 176 },
  { slug: 'sanhedrin', he: 'סנהדרין', en: 'Sanhedrin', last: 113 },
  { slug: 'makkot', he: 'מכות', en: 'Makkos', last: 24 },
  { slug: 'shevuot', he: 'שבועות', en: 'Shevuos', last: 49 },
  { slug: 'avodah-zarah', he: 'עבודה זרה', en: 'Avodah Zarah', last: 76 },
  { slug: 'horayot', he: 'הוריות', en: 'Horayos', last: 14 },
  { slug: 'zevachim', he: 'זבחים', en: 'Zevachim', last: 120 },
  { slug: 'menachot', he: 'מנחות', en: 'Menachos', last: 110 },
  { slug: 'chullin', he: 'חולין', en: 'Chullin', last: 142 },
  { slug: 'bekhorot', he: 'בכורות', en: 'Bechoros', last: 61 },
  { slug: 'arakhin', he: 'ערכין', en: 'Arachin', last: 34 },
  { slug: 'temurah', he: 'תמורה', en: 'Temurah', last: 34 },
  { slug: 'keritot', he: 'כריתות', en: 'Kerisos', last: 28 },
  { slug: 'meilah', he: 'מעילה', en: 'Meilah', last: 37 },
  { slug: 'niddah', he: 'נידה', en: 'Niddah', last: 73 },
];

export const SUB_TRACTATES: { slug: string; he: string; en: string; first: number; last: number; approximate: boolean }[] = [
  { slug: 'kinnim', he: 'קינים', en: 'Kinnim', first: 23, last: 25, approximate: true },
  { slug: 'tamid', he: 'תמיד', en: 'Tamid', first: 26, last: 33, approximate: false },
  { slug: 'middot', he: 'מידות', en: 'Midos', first: 34, last: 37, approximate: true },
];

interface CycleSegment {
  slug: string;
  he: string;
  en: string;
  first: number;
  last: number;
  approximate: boolean;
}

function buildDafCycle(): CycleSegment[] {
  const out: CycleSegment[] = [];
  for (const t of TRACTATES) {
    if (t.slug === 'meilah') {
      out.push({ slug: 'meilah', he: t.he, en: t.en, first: 2, last: 22, approximate: false });
      for (const s of SUB_TRACTATES) out.push({ slug: s.slug, he: s.he, en: s.en, first: s.first, last: s.last, approximate: s.approximate });
    } else {
      out.push({ slug: t.slug, he: t.he, en: t.en, first: 2, last: t.last, approximate: false });
    }
  }
  return out;
}

const CYCLE = buildDafCycle();
const CYCLE_LENGTH = CYCLE.reduce((s, t) => s + (t.last - t.first + 1), 0);
const AGES_START_CIVIL = '1975-06-24';

export function isLeapHebrewYear(year: number): boolean {
  return (7 * year + 1) % 19 < 7;
}

function elapsedDays(year: number): number {
  const months = Math.floor((235 * year - 234) / 19);
  const totalParts = 204 + 793 * months;
  const part = totalParts % 1080;
  const totalHours = 5 + 12 * months + Math.floor(totalParts / 1080);
  const hour = totalHours % 24;
  const raw = 1 + 29 * months + Math.floor(totalHours / 24);
  const weekday = raw % 7;
  if (!isLeapHebrewYear(year) && weekday === 2 && (hour > 9 || (hour === 9 && part >= 204))) {
    return raw + 2;
  }
  if (isLeapHebrewYear(year - 1) && weekday === 1 && (hour > 15 || (hour === 15 && part >= 589))) {
    return raw + 1;
  }
  let day = raw;
  if (hour >= 18) day += 1;
  if (day % 7 === 0 || day % 7 === 3 || day % 7 === 5) day += 1;
  return day;
}

const HEBREW_EPOCH = 347997;

export function roshHashanahJdn(year: number): number {
  return HEBREW_EPOCH + elapsedDays(year);
}

function yearDays(year: number): number {
  return roshHashanahJdn(year + 1) - roshHashanahJdn(year);
}

function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

function jdnToGregorian(jdn: number): [number, number, number] {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return [year, month, day];
}

function pad2(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

export function jdnToCivil(jdn: number): string {
  const [y, m, d] = jdnToGregorian(jdn);
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function parseCivil(civil: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(civil);
  if (!m) throw new InputError('bad_date', `Not a civil date: ${civil}`, 'Send a date as YYYY-MM-DD, for example 2026-12-24.');
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const jdn = gregorianToJdn(y, mo, d);
  if (jdnToCivil(jdn) !== civil) throw new InputError('bad_date', `Not a real date: ${civil}`, 'Send a date as YYYY-MM-DD, for example 2026-12-24.');
  return jdn;
}

export type HebrewMonth = number;

const MONTH_NAMES: Record<number, string> = {
  1: 'ניסן', 2: 'אייר', 3: 'סיון', 4: 'תמוז', 5: 'אב', 6: 'אלול',
  7: 'תשרי', 8: 'חשון', 9: 'כסלו', 10: 'טבת', 11: 'שבט', 12: 'אדר',
  13: 'אדר ב׳',
};

function monthName(month: number, leap: boolean): string {
  if (month === 12 && leap) return 'אדר א׳';
  return MONTH_NAMES[month];
}

function monthLengths(year: number): { month: number; length: number }[] {
  const leap = isLeapHebrewYear(year);
  const days = yearDays(year);
  const deficient = days === 353 || days === 383;
  const complete = days === 355 || days === 385;
  const list: { month: number; length: number }[] = [
    { month: 7, length: 30 },
    { month: 8, length: complete ? 30 : 29 },
    { month: 9, length: deficient ? 29 : 30 },
    { month: 10, length: 29 },
    { month: 11, length: 30 },
  ];
  if (leap) {
    list.push({ month: 12, length: 30 }, { month: 13, length: 29 });
  } else {
    list.push({ month: 12, length: 29 });
  }
  list.push(
    { month: 1, length: 30 },
    { month: 2, length: 29 },
    { month: 3, length: 30 },
    { month: 4, length: 29 },
    { month: 5, length: 30 },
    { month: 6, length: 29 },
  );
  return list;
}

export function hebrewToJdn(year: number, month: number, day: number): number {
  const months = monthLengths(year);
  const found = months.find((m) => m.month === month);
  if (!found) throw new InputError('bad_date', `No month ${month} in Hebrew year ${year}.`, 'Use month numbers 1-13 with Nisan = 1.');
  if (day < 1 || day > found.length) throw new InputError('bad_date', `No day ${day} in that Hebrew month.`, 'Send a real Hebrew date.');
  let offset = 0;
  for (const m of months) {
    if (m.month === month) break;
    offset += m.length;
  }
  return roshHashanahJdn(year) + offset + day - 1;
}

export function jdnToHebrew(jdn: number): { year: number; month: number; day: number } {
  let year = Math.floor((jdn - HEBREW_EPOCH) / 365.2468) + 1;
  while (jdn < roshHashanahJdn(year)) year--;
  while (jdn >= roshHashanahJdn(year + 1)) year++;
  let offset = jdn - roshHashanahJdn(year);
  for (const m of monthLengths(year)) {
    if (offset < m.length) return { year, month: m.month, day: offset + 1 };
    offset -= m.length;
  }
  throw new Error('Hebrew date conversion failed');
}

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת'];

export function hebrewNumeral(n: number): string {
  if (!Number.isInteger(n) || n <= 0) throw new InputError('bad_number', 'Hebrew numerals need a positive whole number.', 'Send a number from 1 up.');
  let out = '';
  const thousands = Math.floor(n / 1000);
  let rest = n % 1000;
  if (thousands > 0) {
    let t = '';
    let tt = thousands;
    while (tt >= 400) { t += 'ת'; tt -= 400; }
    while (tt >= 100) { t += 'ק'; tt -= 100; }
    if (tt > 0) t += ONES[tt];
    out += t + '׳';
  }
  let body = '';
  while (rest >= 400) { body += 'ת'; rest -= 400; }
  if (rest >= 100) { body += HUNDREDS[Math.floor(rest / 100)]; rest %= 100; }
  if (rest === 15) body += 'טו';
  else if (rest === 16) body += 'טז';
  else {
    const tens = Math.floor(rest / 10);
    const ones = rest % 10;
    if (tens > 0) body += TENS[tens];
    if (ones > 0) body += ONES[ones];
  }
  if (body) {
    if ([...body].length === 1) out += body + '׳';
    else out += [...body].slice(0, -1).join('') + '״' + [...body].slice(-1)[0];
  }
  return out;
}

export interface HebrewDate {
  year: number;
  month: number;
  day: number;
  monthName: string;
  he: string;
  heYear: string;
}

export function toHebrew(civil: string): HebrewDate {
  const { year, month, day } = jdnToHebrew(parseCivil(civil));
  const leap = isLeapHebrewYear(year);
  const mn = monthName(month, leap);
  const heYear = hebrewNumeral(year % 1000 === 0 ? year / 1000 : year % 1000);
  return {
    year, month, day, monthName: mn,
    he: `${hebrewNumeral(day)} ${mn} ${heYear}`,
    heYear,
  };
}

export function fromHebrew(year: number, month: number, day: number): string {
  return jdnToCivil(hebrewToJdn(year, month, day));
}

export interface DafInfo {
  ref: string;
  tractate: string;
  daf: number;
  he: string;
  en: string;
  approximate: boolean;
}

export function dafFor(civil: string): DafInfo {
  const jdn = parseCivil(civil);
  const base = gregorianToJdn(1975, 6, 24);
  if (jdn < base) {
    throw new InputError('daf_before_cycle_8', 'Daf yomi is supported from cycle 8 (1975-06-24) onward.', 'Send a date on or after 1975-06-24.');
  }
  let pos = (jdn - base) % CYCLE_LENGTH;
  for (const seg of CYCLE) {
    const count = seg.last - seg.first + 1;
    if (pos < count) {
      const daf = seg.first + pos;
      return { ref: `${seg.en} ${daf}`, tractate: seg.slug, daf, he: seg.he, en: seg.en, approximate: seg.approximate };
    }
    pos -= count;
  }
  throw new Error('daf cycle lookup failed');
}

function findTractate(name: string): { seg: CycleSegment; offset: number } {
  const normalized = name.trim().toLowerCase().replace(/[_'’]/g, ' ').replace(/\s+/g, '-');
  const hebrew = name.trim();
  const all: { slug: string; he: string; en: string; first: number; last: number; approximate: boolean }[] = [];
  for (const seg of CYCLE) all.push(seg);
  let offset = 0;
  for (const seg of all) {
    const names = [seg.slug, seg.en.toLowerCase().replace(/\s+/g, '-'), seg.en.toLowerCase(), seg.he];
    if (names.includes(normalized) || names.includes(name.trim().toLowerCase()) || seg.he === hebrew) {
      return { seg, offset };
    }
    offset += seg.last - seg.first + 1;
  }
  throw new InputError('bad_reference', `Unknown tractate: ${name}`, 'Send a masechta name, for example Berachos or ברכות.');
}

export function dateOfDaf(tractate: string, daf: number, afterCivil: string): string {
  const after = parseCivil(afterCivil);
  const base = gregorianToJdn(1975, 6, 24);
  if (after < base) {
    throw new InputError('daf_before_cycle_8', 'Daf yomi is supported from cycle 8 (1975-06-24) onward.', 'Send a date on or after 1975-06-24.');
  }
  const found = findTractate(tractate);
  if (!Number.isInteger(daf) || daf < found.seg.first || daf > found.seg.last) {
    throw new InputError('bad_reference', `No daf ${daf} in ${found.seg.en}.`, `Send a daf from ${found.seg.first} to ${found.seg.last}.`);
  }
  const pos = found.offset + (daf - found.seg.first);
  const cycle = Math.floor((after - base) / CYCLE_LENGTH);
  let jdn = base + cycle * CYCLE_LENGTH + pos;
  if (jdn < after) jdn += CYCLE_LENGTH;
  return jdnToCivil(jdn);
}

function nextShabbosOnOrAfter(jdn: number): number {
  return jdn + ((5 - (jdn % 7) + 7) % 7);
}

function specialDay(hy: number, hm: number, hd: number, il: boolean): string | null {
  if (hm === 7) {
    if (hd <= 2) return 'Rosh Hashanah';
    if (hd === 10) return 'Yom Kippur';
    if (hd >= 15 && hd <= 21) return hd === 15 ? 'Succos' : 'Chol HaMoed Succos';
    if (hd === 22) return il ? 'Simchas Torah' : 'Shemini Atzeres';
    if (hd === 23 && !il) return 'Simchas Torah';
  }
  if (hm === 1) {
    if (hd === 15 || (hd === 16 && !il)) return 'Pesach';
    if (hd >= 16 && hd <= 20) return 'Chol HaMoed Pesach';
    if (il ? hd === 21 : hd === 21 || hd === 22) return 'Pesach';
  }
  if (hm === 3) {
    if (hd === 6) return 'Shavuos';
    if (hd === 7 && !il) return 'Shavuos';
  }
  return null;
}

/** Parshiyos read together in some years, as positions in PARSHIYOS. */
export const DOUBLE_PARSHIYOS: ReadonlyMap<number, number> = new Map<number, number>([
  [21, 22], [26, 27], [28, 29], [31, 32], [38, 39], [41, 42], [50, 51],
]);

interface CycleSchedule {
  parsha: Map<number, number[]>;
  special: Map<number, string>;
}

function assignInterval(
  main: number[],
  startPos: number,
  endPos: number,
  startIdx: number,
  endIdx: number,
  preference: number[][],
  parsha: Map<number, number[]>,
): void {
  const slots = endPos - startPos + 1;
  if (slots <= 0) return;
  const total = endIdx - startIdx + 1;
  const need = total - slots;
  const available = preference.filter((p) => p[0] >= startIdx && p[1] <= endIdx);
  if (need < 0 || need > available.length) {
    throw new Error(`parsha schedule: cannot fit ${startIdx}-${endIdx} into ${slots} shabbosim (need ${need} doubles, have ${available.length})`);
  }
  const chosen = available.slice(0, need);
  const chosenMap = new Map(chosen.map((p) => [p[0], p[1]]));
  const bundles: number[][] = [];
  let i = startIdx;
  while (i <= endIdx) {
    const second = chosenMap.get(i);
    if (second !== undefined) {
      bundles.push([i, second]);
      i = second + 1;
    } else {
      bundles.push([i]);
      i++;
    }
  }
  if (bundles.length !== slots) {
    throw new Error(`parsha schedule: bundle count ${bundles.length} for ${slots} shabbosim`);
  }
  for (let k = 0; k < slots; k++) parsha.set(main[startPos + k], bundles[k]);
}

function buildCycle(cycleYear: number, il: boolean): CycleSchedule {
  const parsha = new Map<number, number[]>();
  const special = new Map<number, string>();
  const ST = hebrewToJdn(cycleYear, 7, 22) + (il ? 0 : 1);
  const STnext = hebrewToJdn(cycleYear + 1, 7, 22) + (il ? 0 : 1);
  const rhNext = hebrewToJdn(cycleYear + 1, 7, 1);
  const start = nextShabbosOnOrAfter(ST + 1);
  const main: number[] = [];
  const tail: number[] = [];
  for (let j = start; j <= STnext; j += 7) {
    const h = jdnToHebrew(j);
    const sp = specialDay(h.year, h.month, h.day, il);
    if (sp) {
      special.set(j, sp);
      continue;
    }
    if (j < rhNext) main.push(j);
    else if (j < STnext) tail.push(j);
  }

  const leap = isLeapHebrewYear(cycleYear);
  const pesachJdn = hebrewToJdn(cycleYear, 1, 15);
  const shavuosJdn = hebrewToJdn(cycleYear, 3, 6);
  const tishaJdn = hebrewToJdn(cycleYear, 5, 9);

  const lastBefore = (dateJdn: number, allowEqual: boolean): number => {
    let found = -1;
    for (let i = 0; i < main.length; i++) {
      if (allowEqual ? main[i] <= dateJdn : main[i] < dateJdn) found = i;
    }
    if (found < 0) throw new Error('parsha schedule: no shabbos before anchor');
    return found;
  };

  const p = lastBefore(pesachJdn, false);
  const q = lastBefore(shavuosJdn, false);
  const r = lastBefore(tishaJdn, true);
  const last = main.length - 1;

  const tA = leap ? p : 24;
  assignInterval(main, 0, p, 0, tA, [[21, 22]], parsha);

  const tB = leap ? tA + (q - p) : 33;
  const bPref = leap ? [] : [[26, 27], [28, 29], [31, 32]];
  assignInterval(main, p + 1, q, tA + 1, tB, bPref, parsha);

  assignInterval(main, q + 1, r, tB + 1, 43, [[41, 42], [38, 39]], parsha);

  const dEnd = tail.length >= 2 ? 50 : 51;
  assignInterval(main, r + 1, last, 44, dEnd, [[50, 51]], parsha);

  let nextIdx = dEnd === 51 ? 52 : 51;
  for (const j of tail) {
    if (nextIdx <= 52) {
      parsha.set(j, [nextIdx]);
      nextIdx++;
    }
  }
  return { parsha, special };
}

function lookupCycle(jdn: number, il: boolean): { cycleYear: number; schedule: CycleSchedule } {
  const h = jdnToHebrew(jdn);
  const st = hebrewToJdn(h.year, 7, 22) + (il ? 0 : 1);
  const cycleYear = jdn > st ? h.year : h.year - 1;
  return { cycleYear, schedule: buildCycle(cycleYear, il) };
}

export interface ParshaReading {
  names: string[];
  he: string;
  en: string;
  shabbos: string;
  special?: string;
  next?: ParshaReading;
}

function readingAt(jdn: number, il: boolean, schedule: CycleSchedule): { names: string[]; he: string; en: string; special?: string } {
  const sp = schedule.special.get(jdn);
  if (sp) return { names: [], he: sp, en: sp, special: sp };
  const idx = schedule.parsha.get(jdn) ?? [];
  if (idx.length === 0) return { names: [], he: '', en: '' };
  const names = idx.map((i) => PARSHIYOS[i].slug);
  const he = idx.map((i) => PARSHIYOS[i].he).join('-');
  const en = idx.map((i) => PARSHIYOS[i].en).join('-');
  return { names, he, en };
}

export function parshaFor(civil: string, opts: { il?: boolean } = {}): ParshaReading {
  const il = !!opts.il;
  const jdn = parseCivil(civil);
  const shabbos = jdn % 7 === 5 ? jdn : nextShabbosOnOrAfter(jdn + 1);
  const { schedule } = lookupCycle(shabbos, il);
  const reading = readingAt(shabbos, il, schedule);
  const result: ParshaReading = {
    ...reading,
    shabbos: jdnToCivil(shabbos),
  };
  if (reading.special) {
    let j = shabbos + 7;
    for (let guard = 0; guard < 6; guard++) {
      const { schedule: s2 } = lookupCycle(j, il);
      const r2 = readingAt(j, il, s2);
      if (!r2.special && r2.names.length > 0) {
        result.next = { ...r2, shabbos: jdnToCivil(j) };
        break;
      }
      j += 7;
    }
  }
  return result;
}
