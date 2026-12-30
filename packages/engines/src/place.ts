import {
  BOOKS,
  DOUBLE_PARSHIYOS,
  InputError,
  PARSHIYOS,
  normalize,
  parshaFor,
  type BookSection,
  type IndexStore,
  type LookupFilter,
  type VerseRow,
} from '@parperaos/core';
import { checkTimezone, civilDateAt, type Ctx } from './shared';

/** Where to look, as the caller typed it. Every search that takes a place takes some of these. */
export interface PlaceInput {
  book?: string;
  chapter?: number;
  section?: BookSection;
  /** A parsha, a double one such as Matot-Masei, or this, next or last week. */
  parsha?: string;
  /** Which reading "this week" follows: Eretz Yisrael or, by default, the rest of the world. */
  il?: boolean;
}

/** One parsha, or the two of a double one. */
export interface ParshaPlace {
  slugs: string[];
  en: string;
  he: string;
  /** Set when it was asked for as a week: which parsha that turned out to be. */
  note?: string;
}

/** The same place after its names are read. */
export interface Place {
  book?: { slug: string; en: string };
  chapter?: number;
  section?: BookSection;
  parsha?: ParshaPlace;
}

const SECTIONS: readonly string[] = ['torah', 'neviim', 'ksuvim'];

function foldName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u05F3\u05F4'"`׳״.\-_\s]/g, '')
    .trim();
}

function resolveBook(input: string): { slug: string; en: string } {
  const raw = input.trim();
  const lower = raw.toLowerCase();
  const folded = foldName(raw);
  const book = BOOKS.find(
    (b) =>
      b.slug === raw ||
      b.slug === lower ||
      b.en.toLowerCase() === lower ||
      foldName(b.en) === folded ||
      foldName(b.he) === folded ||
      b.aliases.some((a) => a.toLowerCase() === lower || foldName(a) === folded),
  );
  if (!book) {
    throw new InputError('bad_reference', `There is no book called ${input}.`, 'Send a book name, alias or slug, for example genesis, Genesis or Bereshit.');
  }
  return { slug: book.slug, en: book.en };
}

const PARSHA_ALIASES: Record<string, string[]> = {
  bereshit: ['bereishit', 'bereshis', 'bereishis', 'beraishit'],
  noach: ['noah'],
  'lech-lecha': ['lech lecha', 'lech lechah'],
  vayera: ['vayeira', 'vayaira'],
  'chayei-sara': ['chayei sara', 'chaye sara', 'chaye sarah', 'chayei sarah'],
  toldot: ['toldos'],
  vayetzei: ['vayetze', 'vayaitzei'],
  vayishlach: ['vayishlah'],
  vayeshev: ['vayaishev'],
  miketz: ['mikeitz'],
  shemot: ['shemos', 'shemoth'],
  vaera: ["va'eira"],
  beshalach: ['beshalah'],
  yitro: ['yisro', 'yithro'],
  terumah: ['trumah'],
  tetzaveh: ['titzaveh'],
  'ki-tisa': ['ki tissa'],
  vayakhel: ['vayakheil'],
  pekudei: ['pkudei'],
  tzav: ['tsav'],
  shmini: ['shemini'],
  tazria: ['tazriah'],
  metzora: ['metzorah'],
  'achrei-mot': ['acharei mot', 'achrei mos', 'acharei mos'],
  bechukotai: ['bechukosai', 'bchukosai'],
  nasso: ['naso'],
  behaalotcha: ["beha'alotcha", 'behaaloscha', "beha'aloscha"],
  shlach: ['shelach'],
  korach: ['korah'],
  chukat: ['chukas', 'hukat'],
  pinchas: ['pinhas'],
  matot: ['mattot', 'matos'],
  masei: ['masey'],
  devarim: ['dvarim'],
  vaetchanan: ["va'eschanan"],
  eikev: ['ekev', 'aikev'],
  reeh: ["re'eh"],
  'ki-teitzei': ['ki seitzei', 'ki tetzei', 'ki taitzei'],
  'ki-tavo': ['ki savo'],
  vayeilech: ['vayelech'],
  haazinu: ["ha'azinu"],
  'vzot-haberachah': ['vzos habracha', 'vzot habracha', "v'zot haberachah", 'vzot haberachah'],
};

// Days from today, by the folded name of the week.
const WEEKS: Record<string, number> = {
  thisweek: 0, thisparsha: 0, thisweeksparsha: 0, השבוע: 0, פרשתהשבוע: 0,
  nextweek: 7, nextparsha: 7, nextweeksparsha: 7, השבועהבא: 7, שבועהבא: 7,
  lastweek: -7, lastparsha: -7, lastweeksparsha: -7, השבועשעבר: -7, שבועשעבר: -7,
};

const WEEK_NAMES: Record<number, string> = { 0: 'This week', 7: 'Next week', [-7]: 'Last week' };

const PARSHA_NAMES: readonly ReadonlySet<string>[] = PARSHIYOS.map(
  (p) => new Set([p.slug, p.en, p.he, normalize(p.he), ...(PARSHA_ALIASES[p.slug] ?? [])].map(foldName)),
);

function joined(parshiyos: readonly { slug: string; en: string; he: string }[]): ParshaPlace {
  return {
    slugs: parshiyos.map((p) => p.slug),
    en: parshiyos.map((p) => p.en).join('-'),
    he: parshiyos.map((p) => p.he).join('-'),
  };
}

function namedParsha(typed: string): ParshaPlace | null {
  for (const folded of new Set([foldName(typed), foldName(normalize(typed))])) {
    if (folded === '') continue;
    const one = PARSHA_NAMES.findIndex((names) => names.has(folded));
    if (one >= 0) return joined([PARSHIYOS[one]]);
    for (const [first, second] of DOUBLE_PARSHIYOS) {
      const isDouble = [...PARSHA_NAMES[first]].some(
        (name) => folded.startsWith(name) && PARSHA_NAMES[second].has(folded.slice(name.length)),
      );
      if (isDouble) return joined([PARSHIYOS[first], PARSHIYOS[second]]);
    }
  }
  return null;
}

function addDays(civil: string, days: number): string {
  return new Date(Date.parse(`${civil}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function parshaOfNamedWeek(days: number, today: string, il: boolean): ParshaPlace | null {
  const date = addDays(today, days);
  const parsha = parshaOfWeek(date, il);
  if (!parsha) return null;
  const week = parshaFor(date, { il });
  const where = il ? ' in Eretz Yisrael' : '';
  const note = week.special
    ? `${WEEK_NAMES[days]}, Shabbos ${week.shabbos}, is ${week.special}${where}, so the next parsha read was used: ${parsha.en}, Shabbos ${week.next!.shabbos}.`
    : `${WEEK_NAMES[days]}'s parsha${where} is ${parsha.en}, read on Shabbos ${week.shabbos}.`;
  return { ...parsha, note };
}

function resolveParsha(input: string, today: () => string, il: boolean): ParshaPlace {
  const folded = foldName(input);
  const parsha = Object.hasOwn(WEEKS, folded) ? parshaOfNamedWeek(WEEKS[folded], today(), il) : namedParsha(input);
  if (!parsha) {
    throw new InputError('bad_parameter', `There is no parsha called ${input}.`, 'Send a parsha name, slug or Hebrew name, for example bereshit, Bereshit or בראשית, or this week, next week or last week.');
  }
  return parsha;
}

/** Weeks are counted from `date`, or from today when there is none. */
export function readPlace(input: PlaceInput, ctx: Ctx, date?: string): Place {
  const place: Place = {};
  if (input.book !== undefined) place.book = resolveBook(input.book);
  if (input.chapter !== undefined) {
    if (!Number.isInteger(input.chapter) || input.chapter < 1) {
      throw new InputError('bad_parameter', 'chapter must be a whole number from 1.', 'Send a chapter number, for example chapter=23.');
    }
    place.chapter = input.chapter;
  }
  if (input.section !== undefined) {
    if (!SECTIONS.includes(input.section)) {
      throw new InputError('bad_parameter', `There is no section called ${input.section}.`, 'Use section=torah, neviim or ksuvim.');
    }
    place.section = input.section;
  }
  if (input.parsha !== undefined) {
    place.parsha = resolveParsha(input.parsha, () => date ?? civilDateAt(ctx.now, checkTimezone(undefined)), !!input.il);
  }
  return place;
}

/** The place as an index filter. */
export function placeFilter(place: Place): Pick<LookupFilter, 'book' | 'section' | 'parshiyos'> {
  return {
    ...(place.book ? { book: place.book.slug } : {}),
    ...(place.section ? { section: place.section } : {}),
    ...(place.parsha ? { parshiyos: place.parsha.slugs } : {}),
  };
}

export async function parshaVerses(store: IndexStore, slugs: string[]): Promise<VerseRow[]> {
  const parts: VerseRow[] = [];
  for (const slug of slugs) parts.push(...(await store.versesInParsha(slug)));
  return parts;
}

/** The parsha of the week a civil date is in. In a Yom Tov week it is the next one read. */
export function parshaOfWeek(civil: string, il: boolean): ParshaPlace | null {
  const reading = parshaFor(civil, { il });
  const regular = reading.names.length > 0 ? reading : reading.next;
  return regular ? { slugs: regular.names, en: regular.en, he: regular.he } : null;
}
