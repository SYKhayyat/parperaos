import {
  InputError,
  dafFor,
  parshaFor,
  toHebrew,
  valueOf,
  type IndexStore,
} from '@parperaos/core';
import type { NamePasuk, Simcha } from './types';
import {
  addSeqRefs,
  applySeqEnglish,
  dafPageSeqs,
  dafTextSource,
  pageValueMatches,
  parshaSeqsForSlugs,
  pickOnPage,
} from './page';
import { namePasukVerses } from './namePasuk';
import { assumedField, assumedList, assumedNote, readQuery } from './assumed';
import {
  EnglishBatch,
  applyEnglishAll,
  checkDate,
  checkTimezone,
  civilDateAt,
  entryMatch,
  refKey,
  resolveParsha,
  type Ctx,
  type EnglishRef,
} from './shared';

export interface SimchaInput {
  names: string[];
  date?: string;
  parsha?: string;
  occasion?: string;
  age?: number;
  il?: boolean;
  tz?: string;
  english?: boolean;
}

const OCCASIONS = ['bar-mitzvah', 'bas-mitzvah', 'wedding', 'bris', 'birthday', 'kiddush', 'other'];

function nameList(input: SimchaInput): string[] {
  const raw: unknown = input.names;
  let list: string[];
  if (typeof raw === 'string') list = raw.split(/[,+]/).map((s) => s.trim()).filter(Boolean);
  else if (Array.isArray(raw)) list = raw.map((s) => String(s).trim()).filter(Boolean);
  else throw new InputError('bad_parameter', 'names must be a list of 1 to 5 names.', 'Send names separated by commas, for example משה,אהרן.');
  if (list.length < 1 || list.length > 5) {
    throw new InputError('bad_parameter', `Simcha needs 1 to 5 names, and got ${list.length}.`, 'Send 1 to 5 names separated by commas or plus signs.');
  }
  return list;
}

function tehillimKapitel(occasion: string, age: number | undefined): number | null {
  if (occasion === 'birthday') {
    if (age === undefined) {
      throw new InputError('bad_parameter', 'A birthday needs an age.', 'Send age, for example age=13.');
    }
    return age + 1;
  }
  if (occasion === 'bar-mitzvah') return (age ?? 13) + 1;
  if (occasion === 'bas-mitzvah') return (age ?? 12) + 1;
  return null;
}

export async function simcha(store: IndexStore, input: SimchaInput, ctx: Ctx): Promise<Simcha> {
  const list = nameList(input);
  const occasion = input.occasion ?? 'other';
  if (!OCCASIONS.includes(occasion)) {
    throw new InputError('bad_parameter', `There is no occasion called ${String(input.occasion)}.`, `Use one of: ${OCCASIONS.join(', ')}.`);
  }
  if (input.age !== undefined && (!Number.isInteger(input.age) || input.age < 0 || input.age > 150)) {
    throw new InputError('bad_parameter', 'age must be a whole number from 0 to 150.', 'Send age as a whole number, for example age=13.');
  }

  const readings = list.map(readQuery);
  const read = assumedList(readings.map((r) => r.assumed));
  const names = readings.map(({ parsed }, i) => {
    if (parsed.kind !== 'text') {
      throw new InputError('not_hebrew', `The name ${list[i]} is a number, not a name.`, 'Send the name in Hebrew letters, for example משה for Moshe.');
    }
    return { text: parsed.text, value: valueOf(parsed.text, 'standard') };
  });
  const sum = names.reduce((s, n) => s + n.value, 0);

  const zone = checkTimezone(input.tz);
  const il = !!input.il;
  const date = input.date !== undefined ? checkDate(input.date) : null;
  const notes: string[] = read.map(assumedNote);

  let hebrewDate: string | null = null;
  let year: Simcha['year'] = null;
  if (date) {
    const heb = toHebrew(date);
    hebrewDate = heb.he;
    year = { he: heb.heYear, value: heb.year % 1000 };
    notes.push('The Hebrew date changes at nightfall, so the Hebrew date of the day is shown.');
  }

  let slugs: string[] = [];
  let parshaOut: Simcha['parsha'] = null;
  if (input.parsha !== undefined) {
    const p = resolveParsha(input.parsha);
    slugs = [p.slug];
    parshaOut = { en: p.en, he: p.he };
  } else if (date) {
    const reading = parshaFor(date, { il });
    if (reading.names.length > 0) {
      slugs = reading.names;
      parshaOut = { en: reading.en, he: reading.he };
    } else if (reading.next) {
      slugs = reading.next.names;
      parshaOut = { en: reading.next.en, he: reading.next.he };
    }
  } else {
    notes.push("No date was given, so this week's parsha was used.");
    const civil = civilDateAt(ctx.now, zone);
    const reading = parshaFor(civil, { il });
    if (reading.names.length > 0) {
      slugs = reading.names;
      parshaOut = { en: reading.en, he: reading.he };
    } else if (reading.next) {
      slugs = reading.next.names;
      parshaOut = { en: reading.next.en, he: reading.next.he };
    }
  }

  const parshaSeqs = slugs.length > 0 ? await parshaSeqsForSlugs(store, slugs) : [];
  const tanachMatches = (await store.lookup(sum, { limit: 5 })).map(entryMatch);

  const pesukim: NamePasuk[] = [];
  for (const n of names) pesukim.push(await namePasukVerses(store, { name: n.text }));

  let dafOut: Simcha['daf'] = null;
  let dafMatches: Simcha['dafMatches'] = [];
  if (date) {
    const info = dafFor(date);
    dafOut = {
      tractate: info.tractate,
      en: info.en,
      he: info.he,
      daf: info.daf,
      approximate: info.approximate,
      textSource: await dafTextSource(store),
    };
    if (info.approximate) {
      notes.push('Kinnim and Midos have no daf marks in the source, so this daf is approximate: one daf serves a perek.');
    }
    const rows = await store.daf(info.tractate, info.daf);
    const dafSeqs = dafPageSeqs(rows, info.en, info.daf);
    const wanted = new Set<number>([...names.map((n) => n.value), sum]);
    dafMatches = pickOnPage(dafSeqs.filter((s) => wanted.has(s.value)), 5, false);
  }

  let tehillim: Simcha['tehillim'] = null;
  let tehillimSource: EnglishRef | null = null;
  const kapitel = tehillimKapitel(occasion, input.age);
  if (kapitel !== null) {
    if (kapitel < 1 || kapitel > 150) {
      notes.push(`Tehillim has 150 chapters; there is no kapitel ${kapitel}.`);
    } else {
      const rows = await store.chapter('psalms', kapitel);
      const first = rows.find((r) => r.verse === 1);
      if (first) {
        tehillim = { kapitel, firstVerse: first.text };
        tehillimSource = { book: first.book, chapter: first.chapter, verse: first.verse };
      } else notes.push(`Kapitel ${kapitel} of Tehillim is not in the index.`);
    }
  }

  const englishBatch = new EnglishBatch(input.english);
  addSeqRefs(englishBatch, parshaSeqs);
  for (const match of tanachMatches) englishBatch.add(match.source);
  for (const pasuk of pesukim) for (const verse of pasuk.verses) englishBatch.add(verse.source);
  if (tehillimSource) englishBatch.add(tehillimSource);
  const english = await englishBatch.load(store);
  applySeqEnglish(parshaSeqs, english);
  applyEnglishAll(tanachMatches, english);
  for (const pasuk of pesukim) applyEnglishAll(pasuk.verses, english);
  if (tehillim && tehillimSource) {
    const firstVerseEnglish = english.get(refKey(tehillimSource));
    if (firstVerseEnglish !== undefined) tehillim.firstVerseEnglish = firstVerseEnglish;
  }

  const parshaMatches = names.map((n) => ({
    for: n.text,
    matches: pageValueMatches(parshaSeqs, n.value, 5),
  }));

  if (tanachMatches.length === 0) notes.push(`No phrase in Tanach has the sum ${sum}.`);
  if (slugs.length > 0) {
    for (const pm of parshaMatches) {
      if (pm.matches.length === 0) notes.push(`No phrase in the parsha has the value of ${pm.for}.`);
    }
  }

  return {
    names,
    sum,
    date,
    hebrewDate,
    parsha: parshaOut,
    year,
    parshaMatches,
    tanachMatches,
    pesukim,
    daf: dafOut,
    dafMatches,
    tehillim,
    notes,
    ...assumedField(read),
  };
}
