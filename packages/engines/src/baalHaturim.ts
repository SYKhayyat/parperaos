import { InputError, parseQuery, parseRef, type IndexStore, type BaalHaturimRow, type Ref } from '@parperaos/core';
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
    throw new InputError('missing_parameter', 'Baal HaTurim needs a ref or a query.', 'Send ref=Genesis 1:1 or q=בראשית.');
  }
  const limit = input.limit ?? 20;
  let ref: Ref | null = null;
  let rows: BaalHaturimRow[] = [];

  if (input.ref !== undefined) {
    ref = parseRef(input.ref);
    const verse = await store.verse(ref.book, ref.chapter, ref.verse);
    if (!verse) {
      throw new InputError('not_found', `There is no verse at ${input.ref}.`, 'Check the chapter and verse, for example Genesis 1:1.');
    }
    rows = await store.baalHaturim({ verseId: verse.id, limit });
  }

  if (input.q !== undefined && input.q !== '') {
    const parsed = parseQuery(input.q);
    let text: string;
    if (parsed.kind === 'text') text = parsed.text;
    else text = String(parsed.value);
    const found = await store.baalHaturim({ text, limit });
    if (ref === null) rows = found;
    else {
      const ids = new Set(rows.map((r) => r.id));
      for (const row of found) if (!ids.has(row.id)) rows.push(row);
    }
  }

  const source = ref ? sourceOf(ref.book, ref.chapter, ref.verse) : { book: '', chapter: 0, verse: 0, en: '', he: '' };
  const items = rows.slice(0, limit).map((row) => ({
    source,
    text: row.text,
    mentionsGematria: row.mentionsGematria,
  }));

  const notes: string[] = [];
  if (items.length === 0) notes.push('No Baal HaTurim comment was found.');
  if (!ref && items.length > 0) notes.push('Pass a ref to see the verse of each comment.');

  return { items, notes };
}
