import { describe, expect, it } from 'vitest';
import { loadEnglish, plainEnglish } from './english';

describe('plainEnglish', () => {
  it('drops a <small> footnote and its <br> without touching the verse text', () => {
    const raw =
      'For God shall bring every work into the judgment concerning every hidden thing, whether it be good or whether it be evil.<br><small>[The end of the matter, all having been heard: fear God, and keep His Commandments; for this is the whole man.]</small>';
    expect(plainEnglish(raw)).toBe(
      'For God shall bring every work into the judgment concerning every hidden thing, whether it be good or whether it be evil.',
    );
  });

  it('trims, collapses spaces and keeps brackets and curly quotes', () => {
    expect(plainEnglish('  For the Leader. A Psalm of David. ')).toBe('For the Leader. A Psalm of David.');
    expect(plainEnglish('Mine ear hath heard and  understood it.\n')).toBe('Mine ear hath heard and understood it.');
    expect(plainEnglish('a <b>bold</b> [word] ‘quote’')).toBe('a bold [word] ‘quote’');
  });

  it('leaves plain text alone', () => {
    expect(plainEnglish('In the beginning God created the heaven and the earth.')).toBe(
      'In the beginning God created the heaven and the earth.',
    );
  });
});

describe('loadEnglish', () => {
  it('returns rows in the order asked with JPS 1917 plain text', () => {
    const rows = loadEnglish([
      { book: 'genesis', chapter: 1, verse: 1 },
      { book: 'exodus', chapter: 1, verse: 1 },
      { book: 'psalms', chapter: 41, verse: 1 },
    ]);
    expect(rows).toEqual([
      { book: 'genesis', chapter: 1, verse: 1, text: 'In the beginning God created the heaven and the earth.' },
      {
        book: 'exodus',
        chapter: 1,
        verse: 1,
        text: 'NOW THESE are the names of the sons of Israel, who came into Egypt with Jacob; every man came with his household:',
      },
      { book: 'psalms', chapter: 41, verse: 1, text: 'For the Leader. A Psalm of David.' },
    ]);
    expect(loadEnglish([])).toEqual([]);
  });

  it('cleans the stored markup of the real verses that have it', () => {
    const [ecclesiastes] = loadEnglish([{ book: 'ecclesiastes', chapter: 12, verse: 14 }]);
    expect(ecclesiastes.text).toBe(
      'For God shall bring every work into the judgment concerning every hidden thing, whether it be good or whether it be evil.',
    );
    const [lamentations] = loadEnglish([{ book: 'lamentations', chapter: 1, verse: 22 }]);
    expect(lamentations.text.endsWith('And my heart is faint.’')).toBe(true);
    expect(lamentations.text).not.toMatch(/\n/);
    const [bracket] = loadEnglish([{ book: 'genesis', chapter: 1, verse: 30 }]);
    expect(bracket.text).toContain('[I have given]');
    expect(bracket.text).not.toMatch(/<[^>]+>/);
  });

  it('returns only the refs asked, so the extra Joshua verses never appear', () => {
    const rows = loadEnglish([
      { book: 'joshua', chapter: 21, verse: 35 },
      { book: 'joshua', chapter: 21, verse: 38 },
    ]);
    expect(rows.map((r) => [r.chapter, r.verse])).toEqual([
      [21, 35],
      [21, 38],
    ]);
  });

  it('throws loudly when a verse or a book has no English', () => {
    expect(() => loadEnglish([{ book: 'genesis', chapter: 1, verse: 32 }])).toThrow(/genesis 1:32/);
    expect(() => loadEnglish([{ book: 'nowhere', chapter: 1, verse: 1 }])).toThrow(/No JPS 1917 file for book nowhere/);
    expect(() =>
      loadEnglish([
        { book: 'genesis', chapter: 1, verse: 1 },
        { book: 'genesis', chapter: 2, verse: 26 },
      ]),
    ).toThrow(/genesis 2:26/);
  });
});
