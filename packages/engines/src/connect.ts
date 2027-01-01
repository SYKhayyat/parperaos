import { InputError, METHODS, valueOf, type IndexStore } from '@parperaos/core';
import type { Connect } from './types';
import { EnglishBatch, applyEnglishAll, dropSelfMatches, entryMatch, type Ctx } from './shared';
import { assumedField, assumedList, assumedNote, readQuery } from './assumed';

export interface ConnectInput {
  names: string[];
  english?: boolean;
}

function splitNames(input: ConnectInput): string[] {
  const raw: unknown = input.names;
  if (typeof raw === 'string') return raw.split(/[,+]/).map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  throw new InputError('bad_parameter', 'names must be a list of 2 to 5 names.', 'Send names separated by commas, for example משה,אהרן.');
}

export async function connect(store: IndexStore, input: ConnectInput, ctx: Ctx): Promise<Connect> {
  void ctx;
  const list = splitNames(input);
  if (list.length < 2 || list.length > 5) {
    throw new InputError('bad_parameter', `Connect needs 2 to 5 names, and got ${list.length}.`, 'Send 2 to 5 names separated by commas or plus signs.');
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
  const sameValue = names.every((n) => n.value === names[0].value);
  const difference = names.length === 2 ? Math.abs(names[0].value - names[1].value) : sameValue ? 0 : null;

  const nameTexts = names.map((n) => n.text);
  const sumMatches = dropSelfMatches((await store.lookup(sum, { limit: 5 })).map(entryMatch), nameTexts);

  const bridges: Connect['bridges'] = [];
  for (let i = 0; i + 1 < names.length; i++) {
    const a = names[i];
    const b = names[i + 1];
    const gap = Math.abs(a.value - b.value);
    const matches = gap >= 1 ? dropSelfMatches((await store.lookup(gap, { limit: 5 })).map(entryMatch), nameTexts) : [];
    bridges.push({ from: a.text, to: b.text, gap, matches });
  }

  const englishBatch = new EnglishBatch(input.english);
  for (const match of sumMatches) englishBatch.add(match.source);
  for (const bridge of bridges) for (const match of bridge.matches) englishBatch.add(match.source);
  const english = await englishBatch.load(store);
  applyEnglishAll(sumMatches, english);
  for (const bridge of bridges) applyEnglishAll(bridge.matches, english);

  const sharedByMethod: Connect['sharedByMethod'] = [];
  for (const method of Object.values(METHODS)) {
    const values = names.map((n) => valueOf(n.text, method.id));
    const seen = new Set<number>();
    for (const v of values) {
      if (values.filter((x) => x === v).length >= 2 && !seen.has(v)) {
        seen.add(v);
        sharedByMethod.push({ method: method.id, value: v });
      }
    }
  }

  const notes: string[] = read.map(assumedNote);
  if (sumMatches.length === 0) notes.push(`No phrase in Tanach has the sum ${sum}.`);
  for (const bridge of bridges) {
    if (bridge.gap === 0) notes.push(`${bridge.from} and ${bridge.to} have the same value.`);
    else if (bridge.matches.length === 0) notes.push(`No phrase in Tanach has the gap ${bridge.gap} between ${bridge.from} and ${bridge.to}.`);
  }

  return {
    names,
    sum,
    difference,
    sameValue,
    sumMatches,
    bridges,
    sharedByMethod,
    notes,
    ...assumedField(read),
  };
}
