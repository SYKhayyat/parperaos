import {
  InputError,
  SUB_TRACTATES,
  TRACTATES,
  dafFor,
  parseDaf,
  parshaFor,
  valueOf,
  type IndexStore,
} from '@parperaos/core';
import type { Daf, PageMatch } from './types';
import {
  addSeqRefs,
  applySeqEnglish,
  buildBridges,
  dafPageSeqs,
  dafTextSource,
  pageValueMatches,
  parshaSeqsForSlugs,
} from './page';
import {
  EnglishBatch,
  checkDate,
  checkTimezone,
  civilDateAt,
  type Ctx,
} from './shared';
import { assumedField, assumedList, assumedNote, readQuery } from './assumed';

export interface DafInput {
  q?: string;
  ref?: string;
  date?: string;
  tz?: string;
  il?: boolean;
  english?: boolean;
}

interface ResolvedDaf {
  tractate: string;
  en: string;
  he: string;
  daf: number;
  approximate: boolean;
  amud: 'a' | 'b' | null;
}

function tractateNames(slug: string): { en: string; he: string; approximate: boolean } | null {
  const main = TRACTATES.find((t) => t.slug === slug);
  if (main) return { en: main.en, he: main.he, approximate: false };
  const sub = SUB_TRACTATES.find((t) => t.slug === slug);
  if (sub) return { en: sub.en, he: sub.he, approximate: sub.approximate };
  return null;
}

export async function daf(store: IndexStore, input: DafInput, ctx: Ctx): Promise<Daf> {
  if (input.ref !== undefined && input.date !== undefined) {
    throw new InputError('bad_parameter', 'Give either a ref or a date, not both.', 'Send ref=Berachos 2a or date=2026-12-24.');
  }
  const zone = checkTimezone(input.tz);
  const il = !!input.il;
  const notes: string[] = [];

  let resolved: ResolvedDaf;
  let dateUsed: string | null = null;

  if (input.ref !== undefined) {
    const parsed = parseDaf(input.ref);
    const names = tractateNames(parsed.tractate);
    if (!names) {
      throw new InputError('bad_reference', `There is no tractate called ${parsed.tractate}.`, 'Try a daf like Berachos 2a.');
    }
    resolved = {
      tractate: parsed.tractate,
      en: names.en,
      he: names.he,
      daf: parsed.daf,
      approximate: names.approximate,
      amud: parsed.amud,
    };
  } else {
    dateUsed = input.date !== undefined ? checkDate(input.date) : civilDateAt(ctx.now, zone);
    const info = dafFor(dateUsed);
    resolved = {
      tractate: info.tractate,
      en: info.en,
      he: info.he,
      daf: info.daf,
      approximate: info.approximate,
      amud: null,
    };
    notes.push('The Hebrew date changes at nightfall, so the Hebrew date of the day is shown.');
  }

  const textSource = await dafTextSource(store);
  const dafOut: Daf['daf'] = {
    tractate: resolved.tractate,
    en: resolved.en,
    he: resolved.he,
    daf: resolved.daf,
    approximate: resolved.approximate,
    textSource,
  };
  if (resolved.approximate) {
    notes.push('Kinnim and Midos have no daf marks in the source, so this daf is approximate: one daf serves a perek.');
  }

  let rows = await store.daf(resolved.tractate, resolved.daf);
  if (resolved.amud !== null) rows = rows.filter((r) => r.amud === resolved.amud);
  const seqs = dafPageSeqs(rows, resolved.en, resolved.daf);

  const reading = input.q !== undefined && input.q !== '' ? readQuery(input.q) : null;
  const read = assumedList([reading?.assumed]);
  notes.unshift(...read.map(assumedNote));
  let queryValue: Daf['query'] = null;
  if (reading) {
    const { parsed } = reading;
    queryValue =
      parsed.kind === 'number'
        ? { text: null, value: parsed.value }
        : { text: parsed.text, value: valueOf(parsed.text, 'standard') };
  }

  const wantParsha = queryValue === null || dateUsed !== null;
  let parshaSlugs: string[] = [];
  let parshaOut: string | null = null;
  const readingDate = dateUsed ?? civilDateAt(ctx.now, zone);
  if (wantParsha) {
    const reading = parshaFor(readingDate, { il });
    if (reading.names.length > 0) {
      parshaSlugs = reading.names;
      parshaOut = reading.en;
    } else if (reading.next && reading.next.names.length > 0) {
      parshaSlugs = reading.next.names;
      parshaOut = reading.next.en;
    } else {
      parshaOut = reading.special ?? null;
    }
  }

  if (queryValue !== null) {
    const matches = pageValueMatches(seqs, queryValue.value, 20);
    if (matches.length === 0) {
      notes.push(`No phrase on ${resolved.en} ${resolved.daf} has the value ${queryValue.value}.`);
    }
    return {
      daf: dafOut,
      date: dateUsed,
      query: queryValue,
      matches,
      bridges: [],
      parsha: parshaOut,
      notes,
      ...assumedField(read),
    };
  }

  const parshaSeqs = parshaSlugs.length > 0 ? await parshaSeqsForSlugs(store, parshaSlugs) : [];
  const englishBatch = new EnglishBatch(input.english);
  addSeqRefs(englishBatch, parshaSeqs);
  applySeqEnglish(parshaSeqs, await englishBatch.load(store));
  const bridges = await buildBridges(store, seqs, parshaSeqs);
  const matches: PageMatch[] = [];
  if (bridges.length === 0) {
    notes.push("No phrase of two words or more on the daf shares a value with a phrase in the week's parsha.");
  }

  return {
    daf: dafOut,
    date: dateUsed,
    query: null,
    matches,
    bridges,
    parsha: parshaOut,
    notes,
  };
}
