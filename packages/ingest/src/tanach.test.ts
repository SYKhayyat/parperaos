import { describe, expect, it } from 'vitest';
import { WORKS_ROOT, readSegments } from './corpus';
import { checkTorahGate, loadTanach, parseVerse, TORAH_LETTER_COUNTS } from './tanach';

function rawSegment(slug: string, idPrefix: string): string {
  const seg = readSegments(`${WORKS_ROOT}/${slug}/segments.jsonl`).find((s) => s.id.startsWith(idPrefix));
  if (!seg) throw new Error(`no segment ${idPrefix} in ${slug}`);
  return seg.text;
}

describe('parseVerse', () => {
  it('reads genesis 1:1 as seven plain words', () => {
    const verse = parseVerse(rawSegment('genesis', 'girsa:genesis/1:1#'), 'genesis 1:1');
    expect(verse.text).toBe('בראשית ברא אלהים את השמים ואת הארץ');
    expect(verse.tokens.map((t) => t.text)).toHaveLength(7);
    expect(verse.kriTokens).toBeNull();
    expect(verse.tokens[verse.tokens.length - 1].strength).toBe(5);
  });

  it('applies the Sefard-Ashkenaz footnote spelling of a word', () => {
    const verse = parseVerse(rawSegment('genesis', 'girsa:genesis/4:13#'), 'genesis 4:13');
    expect(verse.text.endsWith('מנשוא')).toBe(true);
    expect(verse.textMarked).not.toContain('תימן');
  });

  it('indexes a kri as its own reading and keeps ksiv positions', () => {
    const verse = parseVerse(rawSegment('genesis', 'girsa:genesis/8:17#'), 'genesis 8:17');
    expect(verse.kriTokens).not.toBeNull();
    expect(verse.kriPositions).toHaveLength(1);
    const i = verse.kriPositions[0];
    expect(verse.tokens[i].text).toBe('הוצא');
    expect(verse.kriTokens![i].text).toBe('היצא');
    expect(verse.kriTokens!.length).toBe(verse.tokens.length);
  });
});

describe('loadTanach', () => {
  it('meets the Torah letter gate with the footnote corrections', () => {
    const tanach = loadTanach();
    expect(tanach.letterCounts).toEqual(TORAH_LETTER_COUNTS);
    expect(checkTorahGate(tanach.letterCounts)).toBeNull();
    expect(Object.values(tanach.letterCounts).reduce((a, b) => a + b, 0)).toBe(304805);
    expect(tanach.correctionsApplied).toContain('genesis 4:13');
    expect(tanach.verses.length).toBeGreaterThan(20000);
  });
});
