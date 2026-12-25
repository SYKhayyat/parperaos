import { InputError, parseQuery, parseRef, type IndexStore, type BaalHaturimRow } from '@parperaos/core';
import type { BaalHaturim } from './types';
import { sourceOf, type Ctx } from './shared';

export interface BaalHaturimInput {
  ref?: string;
  q?: string;
  limit?: number;
}

export async function baalHaturim(store: IndexStore, input: BaalHaturimInput, ctx: Ctx): Promise<BaalHaturim> {
  void ctx;
  if (input.ref === undefined && input.q === undefined) {
    throw new InputError('missing_parameter', 'Kitzur Baal HaTurim needs a ref or a query.', 'Send ref=Genesis 1:1 or q=בראשית.');
  }
  const limit = input.limit ?? 20;
  let verseId: number | undefined;

  if (input.ref !== undefined) {
    const ref = parseRef(input.ref);
    const verse = await store.verse(ref.book, ref.chapter, ref.verse);
    if (!verse) {
      throw new InputError('not_found', `There is no verse at ${input.ref}.`, 'Check the chapter and verse, for example Genesis 1:1.');
    }
    verseId = verse.id;
  }

  let text: string | undefined;
  if (input.q !== undefined && input.q !== '') {
    const parsed = parseQuery(input.q);
    text = parsed.kind === 'text' ? parsed.text : String(parsed.value);
  }

  const rows: BaalHaturimRow[] = await store.baalHaturim({ verseId, text, limit });
  const items = rows.slice(0, limit).map((row) => ({
    source: sourceOf(row.book, row.chapter, row.verse),
    text: row.text,
    mentionsGematria: row.mentionsGematria,
  }));

  const notes: string[] = ['The comments are from the Kitzur Baal HaTurim.'];
  if (items.length === 0) notes.push('No Kitzur Baal HaTurim comment was found.');

  return { items, notes };
}
