import { InputError, METHODS, breakdown as coreBreakdown, letters, valueOf, type IndexStore } from '@parperaos/core';
import type { Breakdown } from './types';
import type { Ctx } from './shared';
import { assumedField, assumedList, readQuery } from './assumed';

export interface BreakdownInput {
  q: string;
}

export async function breakdown(store: IndexStore, input: BreakdownInput, ctx: Ctx): Promise<Breakdown> {
  void store;
  void ctx;
  const { parsed, assumed } = readQuery(input.q);
  if (parsed.kind !== 'text') {
    throw new InputError('not_hebrew', 'The breakdown works on Hebrew text, not a number.', 'Send Hebrew text, for example תורה.');
  }
  const text = parsed.text;
  const standard = coreBreakdown(text, 'standard');
  const methods = Object.values(METHODS).map((m) => ({
    id: m.id,
    he: m.he,
    en: m.en,
    value: valueOf(text, m.id),
    describe: m.describe,
  }));
  return {
    text,
    letterCount: letters(text).length,
    wordCount: parsed.words.length,
    standard,
    methods,
    ...assumedField(assumedList([assumed])),
  };
}
