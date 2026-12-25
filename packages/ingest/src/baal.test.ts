import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { plainText } from '@parperaos/core';
import { BAAL_BOOKS, isHeading, loadBaalHaturim, mentionsGematria, stripMarkup } from './baal';
import { WORKS_ROOT, readSegments } from './corpus';

const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe('mentionsGematria', () => {
  it('recognizes every spelling the Kitzur uses', () => {
    for (const text of [
      'בראשית ברא בגימטריא בראש השנה נברא',
      "את האור בגימ' בתורה",
      "מן הדם בגי' דמי מילה",
      "את הגחלים בגימט' ארבעים",
      "גימ' ארבעים",
      "גי' אחד",
      'ג"י בגימטריא',
      "גימטרי' כך",
    ]) {
      expect(mentionsGematria(text), text).toBe(true);
    }
  });

  it('counts עולה and חשבון only when they carry a value', () => {
    expect(mentionsGematria('והיא עולה כ"ד שקשטה בכ"ד קשוטין')).toBe(true);
    expect(mentionsGematria("חסר ועולה למנין כ' לומר שהיה תמים")).toBe(true);
    expect(mentionsGematria("עולה לחשבון ת' לכך נגזר על בניו")).toBe(true);
    expect(mentionsGematria('במה אדע שי"ץ ועולה לחשבון')).toBe(false);
    expect(mentionsGematria('חשבון במה אדע, שנים שהם נ"ב שנים')).toBe(false);
    expect(mentionsGematria('הקרבנות העולה מן לבנון')).toBe(false);
    expect(mentionsGematria("אין ישיבת ח\"ל עולה מן המנין")).toBe(false);
    expect(mentionsGematria('שלום עולה על כל הכתרים')).toBe(false);
    expect(mentionsGematria('דין וחשבון')).toBe(false);
  });

  it('leaves ordinary words that resemble spellings alone', () => {
    expect(mentionsGematria('גיהנם וגיעול ומגילה ותגין')).toBe(false);
    expect(mentionsGematria('בראשית ברא אלהים')).toBe(false);
  });
});

describe('stripMarkup', () => {
  it('removes tags and decodes entities', () => {
    expect(stripMarkup('<b>בראשית ברא</b>&nbsp;אלהים &amp; &quot;שמים&quot;')).toBe('בראשית ברא אלהים & "שמים"');
    expect(stripMarkup('א&#1489; &#x5d2;')).toBe('אב ג');
  });

  it('recognizes a heading and nothing else', () => {
    expect(isHeading('פרק לח, טו')).toBe(true);
    expect(isHeading('פרק לח,טו')).toBe(true);
    expect(isHeading("בראשית ברא בגימטריא כ\"ו")).toBe(false);
  });
});

describe('loadBaalHaturim', () => {
  const { rows } = loadBaalHaturim();

  it('loads the Kitzur for every book, not the 12 short comments', () => {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.book, (counts.get(row.book) ?? 0) + 1);
    for (const book of BAAL_BOOKS) {
      const segments = readSegments(`${WORKS_ROOT}/kitzur-baal-haturim-on-${book}/segments.jsonl`);
      const headings = segments.filter((s) => isHeading(stripMarkup(s.text)));
      expect(headings, `${book} headings`).toEqual([]);
      expect(counts.get(book)).toBe(segments.length - headings.length);
    }
    expect(counts.get('genesis')).toBe(626);
    expect(counts.get('exodus')).toBe(585);
    expect(counts.get('leviticus')).toBe(316);
    expect(counts.get('numbers')).toBe(452);
    expect(counts.get('deuteronomy')).toBe(621);
  });

  it('fills text_plain with core plainText and strips tags', () => {
    const row = rows.find((r) => r.book === 'genesis' && r.chapter === 1 && r.verse === 1);
    expect(row).toBeDefined();
    expect(row!.text.startsWith('<')).toBe(false);
    expect(row!.textPlain).toBe(plainText(row!.text));
    expect(row!.textPlain).toBe(row!.textPlain.replace(/["'׳״]/g, ''));
  });

  it('throws when a book is missing instead of reporting it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'parperaos-baal-'));
    tempDirs.push(dir);
    for (const book of BAAL_BOOKS) {
      if (book === 'leviticus') continue;
      const slug = join(dir, `kitzur-baal-haturim-on-${book}`);
      mkdirSync(slug, { recursive: true });
      writeFileSync(join(slug, 'segments.jsonl'), '');
    }
    expect(() => loadBaalHaturim(undefined, dir)).toThrow(/kitzur-baal-haturim-on-leviticus/);
  });
});
