import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';

describe('memoryStore', () => {
  it('builds entries ranked by value with ranks in order', async () => {
    const store = memoryStore();
    const rows = await store.lookup(913, { limit: 10 });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.map((r) => r.rank)).toEqual([...rows.map((r) => r.rank)].sort((a, b) => a - b));
    expect(new Set(rows.map((r) => r.rank)).size).toBe(rows.length);
    expect(rows.some((r) => r.text === 'בראשית')).toBe(true);
  });

  it('flags repeated phrases once with their count', async () => {
    const store = memoryStore();
    const rows = await store.lookup(26, { limit: 100, includeRepeats: true });
    const repeated = rows.find((r) => r.occurrences > 1);
    expect(repeated).toBeDefined();
    expect(repeated!.isRepeat).toBe(false);
    const all = await store.lookup(repeated!.value, { limit: 100, includeRepeats: true });
    expect(all.filter((r) => r.text === repeated!.text && r.isRepeat).length).toBe(repeated!.occurrences - 1);
  });

  it('finds a phrase by text, with its value stats', async () => {
    const store = memoryStore();
    const found = await store.findText('בראשית ברא אלהים');
    expect(found).not.toBeNull();
    expect(found!.value).toBe(1202);
    const stats = await store.valueStats(1202);
    expect(stats.distinctTexts).toBeGreaterThan(0);
    expect(stats.allDistinctTexts).toBeGreaterThan(stats.distinctTexts);
  });

  it('gives verses by their ends and by acrostic, and the letters of a book', async () => {
    const store = memoryStore();
    const ends = await store.versesByEnds('מ', 'ה', 10);
    expect(ends.some((v) => v.book === 'exodus' && v.verse === 17)).toBe(true);
    const acro = await store.acrostic('אלול', 'first', 10);
    expect(acro.some((v) => v.book === 'song-of-songs' && v.verse === 3)).toBe(true);
    const info = await store.bookLetters('genesis');
    expect(info.letters.length).toBeGreaterThan(0);
    expect(info.verseStarts[0]).toEqual({ chapter: 1, verse: 1, at: 0 });
  });

  it('serves the daf rows, the Baal HaTurim rows and the meta', async () => {
    const store = memoryStore();
    const dafRows = await store.daf('berakhot', 2);
    expect(dafRows).toHaveLength(1);
    expect(dafRows[0].amud).toBe('a');
    const comments = await store.baalHaturim({ verseId: 1, limit: 10 });
    expect(comments).toHaveLength(2);
    const meta = await store.meta();
    expect(meta.daf_text_source).toContain('Girsa');
  });
});
