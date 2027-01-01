import {
  dafFor,
  parshaFor,
  toHebrew,
  valueOf,
  type IndexStore,
} from '@parperaos/core';
import type { Assumed, Match, Today } from './types';
import {
  addSeqRefs,
  applySeqEnglish,
  buildBridges,
  dafPageSeqs,
  dafTextSource,
  pageValueMatches,
  parshaPageSeqs,
} from './page';
import {
  EnglishBatch,
  applyEnglishAll,
  checkDate,
  checkTimezone,
  civilDateAt,
  dropSelfMatches,
  entryMatch,
  type Ctx,
} from './shared';
import { parshaOfWeek, parshaVerses } from './place';
import { assumedField, assumedList, assumedNote, readQuery } from './assumed';

export interface TodayInput {
  q?: string;
  date?: string;
  tz?: string;
  il?: boolean;
  english?: boolean;
}

export async function today(store: IndexStore, input: TodayInput, ctx: Ctx): Promise<Today> {
  const zone = checkTimezone(input.tz);
  const date = input.date !== undefined ? checkDate(input.date) : civilDateAt(ctx.now, zone);
  const il = !!input.il;

  const heb = toHebrew(date);
  const yearValue = heb.year % 1000;
  const yearMatches = (await store.lookup(yearValue, { limit: 5 })).map(entryMatch);

  const reading = parshaFor(date, { il });
  const parshaOut: Today['parsha'] = { en: reading.en, he: reading.he, shabbos: reading.shabbos };
  if (reading.special) parshaOut.special = reading.special;

  const info = dafFor(date);
  const dafOut: Today['daf'] = {
    tractate: info.tractate,
    en: info.en,
    he: info.he,
    daf: info.daf,
    approximate: info.approximate,
    textSource: await dafTextSource(store),
  };

  const rows = await store.daf(info.tractate, info.daf);
  const dafSeqs = dafPageSeqs(rows, info.en, info.daf);
  const parsha = parshaOfWeek(date, il);
  const parshaSeqs = parsha ? parshaPageSeqs(await parshaVerses(store, parsha.slugs)) : [];

  const englishBatch = new EnglishBatch(input.english);
  for (const match of yearMatches) englishBatch.add(match.source);
  addSeqRefs(englishBatch, parshaSeqs);

  let query: { text: string; value: number; inTanach: Match[] } | null = null;
  let read: Assumed[] = [];
  if (input.q !== undefined && input.q !== '') {
    const { parsed, assumed } = readQuery(input.q);
    read = assumedList([assumed]);
    let text: string;
    let value: number;
    if (parsed.kind === 'text') {
      text = parsed.text;
      value = valueOf(text, 'standard');
    } else {
      text = input.q.trim();
      value = parsed.value;
    }
    const inTanach = dropSelfMatches((await store.lookup(value, { limit: 5 })).map(entryMatch), [text]);
    for (const match of inTanach) englishBatch.add(match.source);
    query = { text, value, inTanach };
  }

  const english = await englishBatch.load(store);
  applyEnglishAll(yearMatches, english);
  applySeqEnglish(parshaSeqs, english);
  if (query) applyEnglishAll(query.inTanach, english);

  const bridges = await buildBridges(store, dafSeqs, parshaSeqs);
  const best = bridges.length > 0 ? bridges[0] : null;

  const notes: string[] = read.map(assumedNote);
  notes.push('The Hebrew date changes at nightfall, so the Hebrew date of the day is shown.');
  if (info.approximate) {
    notes.push('Kinnim and Midos have no daf marks in the source, so this daf is approximate: one daf serves a perek.');
  }
  if (!best) notes.push("No phrase of two words or more on the daf shares a value with a phrase in the week's parsha.");

  let personal: Today['personal'] = null;
  if (query) {
    const inParsha = dropSelfMatches(pageValueMatches(parshaSeqs, query.value, 5), [query.text]);
    const onDaf = dropSelfMatches(pageValueMatches(dafSeqs, query.value, 5), [query.text]);
    personal = { text: query.text, value: query.value, inParsha, onDaf, inTanach: query.inTanach };
    if (query.inTanach.length === 0 && onDaf.length === 0 && inParsha.length === 0) {
      notes.push(`No phrase in Tanach, on the daf or in the parsha has the value ${query.value}.`);
    }
  }

  return {
    date,
    timezone: zone,
    hebrew: { he: heb.he, year: heb.year, yearValue, yearMatches },
    parsha: parshaOut,
    daf: dafOut,
    find: best ? { value: best.value, onDaf: best.onDaf, inParsha: best.inParsha } : null,
    personal,
    notes,
    ...assumedField(read),
  };
}
