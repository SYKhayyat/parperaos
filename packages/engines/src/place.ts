import {
  BOOKS,
  InputError,
  PARSHIYOS,
  normalize,
  parshaFor,
  type BookSection,
  type IndexStore,
  type LookupFilter,
  type VerseRow,
} from '@parperaos/core';

/** Where to look, as the caller typed it. Every search that takes a place takes some of these. */
export interface PlaceInput {
  book?: string;
  chapter?: number;
  section?: BookSection;
  parsha?: string;
}

/** One parsha, or the two of a double one. */
export interface ParshaPlace {
  slugs: string[];
  en: string;
  he: string;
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

function resolveParsha(input: string): ParshaPlace {
  const raw = input.trim();
  const folded = foldName(raw);
  const parsha = PARSHIYOS.find(
    (p) =>
      p.slug === raw.toLowerCase() ||
      foldName(p.slug) === folded ||
      foldName(p.en) === folded ||
      foldName(p.he) === folded ||
      foldName(normalize(raw)) === foldName(p.he) ||
      (PARSHA_ALIASES[p.slug] ?? []).some((a) => foldName(a) === folded),
  );
  if (!parsha) {
    throw new InputError('bad_parameter', `There is no parsha called ${input}.`, 'Send a parsha name, slug or Hebrew name, for example bereshit, Bereshit or בראשית.');
  }
  return { slugs: [parsha.slug], en: parsha.en, he: parsha.he };
}

export function readPlace(input: PlaceInput): Place {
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
  if (input.parsha !== undefined) place.parsha = resolveParsha(input.parsha);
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
