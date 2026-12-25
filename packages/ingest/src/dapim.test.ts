import { describe, expect, it } from 'vitest';
import { loadAllDapim, plainDafText } from './dapim';
import { checkDafCoverage } from './index';

describe('plainDafText', () => {
  it('removes tags and nikud but keeps punctuation', () => {
    expect(plainDafText('<big><strong>שָׁלוֹם</strong></big> עָלֶיךָ:')).toBe('שלום עליך:');
  });
  it('keeps the sof pasuk and the geresh of an abbreviation', () => {
    expect(plainDafText('מַתְנִי׳ <b>הַכֹּל</b>׃')).toBe('מתני׳ הכל׃');
  });
});

describe('loadAllDapim', () => {
  const dapim = loadAllDapim();

  it('covers every daf of the cycle with a non-empty row', () => {
    expect(dapim.length).toBeGreaterThan(2700);
    expect(dapim.every((d) => d.text.trim().length > 0)).toBe(true);
    expect(checkDafCoverage(dapim)).toEqual([]);
  });

  it('starts Tamid at 26a with the 25b text', () => {
    const tamid = dapim.filter((d) => d.tractate === 'tamid');
    expect(tamid.map((d) => `${d.daf}${d.amud}`)).toEqual([
      '26a', '26b', '27a', '27b', '28a', '28b', '29a', '29b',
      '30a', '30b', '31a', '31b', '32a', '32b', '33a', '33b',
    ]);
    expect(tamid[0].text.startsWith('מתני׳ בשלשה מקומות')).toBe(true);
  });

  it('marks only Kinnim and Middot approximate', () => {
    const tamid = dapim.filter((d) => d.tractate === 'tamid');
    expect(tamid.every((d) => d.approximate === false)).toBe(true);
    const approximate = new Set(dapim.filter((d) => d.approximate).map((d) => d.tractate));
    expect([...approximate].sort()).toEqual(['kinnim', 'middot']);
  });

  it('reads Temurah 4 as two amudim', () => {
    const rows = dapim.filter((d) => d.tractate === 'temurah' && d.daf === 4);
    expect(rows.map((d) => d.amud)).toEqual(['a', 'b']);
    expect(rows.every((d) => d.text.length > 100)).toBe(true);
  });

  it('splits Shekalim into amudim from the Daf Yomi table', () => {
    const rows = dapim.filter((d) => d.tractate === 'shekalim');
    expect(rows).toHaveLength(42);
    expect(rows[0].daf).toBe(2);
    expect(rows[0].amud).toBe('a');
    expect(rows[rows.length - 1].daf).toBe(22);
    expect(rows[rows.length - 1].amud).toBe('b');
    expect(rows.some((r) => r.text.startsWith('משנה:'))).toBe(false);
    expect(rows.some((r) => r.text.includes('הלכה:'))).toBe(false);
  });

  it('serves Kinnim and Middot per perek, marked approximate', () => {
    const kinnim = dapim.filter((d) => d.tractate === 'kinnim');
    expect(kinnim.map((d) => d.daf)).toEqual([23, 24, 25]);
    expect(kinnim.every((d) => d.approximate && d.amud === null)).toBe(true);
    const middot = dapim.filter((d) => d.tractate === 'middot');
    expect(middot.map((d) => d.daf)).toEqual([34, 35, 36, 37]);
    expect(middot.every((d) => d.approximate && d.amud === null)).toBe(true);
    expect(middot.every((d) => d.text.length > 0)).toBe(true);
  });
});
