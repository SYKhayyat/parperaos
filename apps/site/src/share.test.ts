import { readFileSync } from 'node:fs';
import type { Combine, CombineResult, Match } from '@parperaos/engines';
import { describe, expect, it } from 'vitest';
import { combineToShare, numberLine, shownLine, vortFromCombine, vortFromMatch, vortFromPage } from './app';
import { readShared, shareUrl, type SearchKind } from './share';

const PAGE = 'https://gematria.siachshai.online/';
const reopen = (url: string) => readShared(new URL(url).search);

describe('share links', () => {
  it('reopens each kind of search with what was typed', () => {
    const searches: [SearchKind, Record<string, string>][] = [
      ['lookup', { q: 'ראובן + שמעון - חנה', within: '3' }],
      ['lookup', { q: 'משה', parsha: 'shemot' }],
      ['simcha', { names: 'משה, Sarah', date: '2027-01-14', occasion: 'birthday', age: '13' }],
      ['verse', { ref: 'תהילים כג' }],
      ['phrase', { q: 'לך לך', offset: '20' }],
      ['combine', { names: 'משה, אהרן', parsha: 'Beshalach' }],
      ['combine', { names: 'Moshe, Aharon', book: 'תהלים', chapter: '23' }],
    ];
    for (const [kind, params] of searches) expect(reopen(shareUrl(PAGE, kind, params))).toEqual({ kind, params });
  });

  it('leaves out what is empty, zero or not part of the search, the API key above all', () => {
    const url = shareUrl(`${PAGE}?search=verse&ref=old&key=SECRET#card`, 'lookup', { q: '345', within: undefined, offset: 0, key: 'SECRET' });
    expect(url).toBe(`${PAGE}?search=lookup&q=345`);
    expect(shareUrl(PAGE, 'phrase', { q: 'a', offset: 0 })).toBe(`${PAGE}?search=phrase&q=a`);
  });

  it('opens nothing for a page without a search, an unknown kind or an empty one', () => {
    for (const query of ['', '?q=345', '?search=other&q=345', '?search=toString&q=1', '?search=lookup', '?search=lookup&q=+', '?search=combine&parsha=Noach']) {
      expect(readShared(query), query).toBeNull();
    }
  });

  it('names the parsha that was found, so "this week" does not move', () => {
    const typed = { names: 'משה, אהרן', parsha: 'this week', book: '', chapter: '' };
    const place = (kind: Combine['place']['kind'], en: string) => ({ kind, en });
    expect(combineToShare(typed, place('parsha', 'Shemot')).parsha).toBe('Shemot');
    const book = { names: 'משה, אהרן', parsha: '', book: 'תהלים', chapter: '' };
    expect(combineToShare(book, place('book', 'Psalms'))).toEqual(book);
  });
});

describe('copy as a vort', () => {
  const match: Match = {
    text: 'אל שדי',
    value: 345,
    kind: 'sequence',
    words: 2,
    occurrences: 3,
    source: { book: 'genesis', chapter: 17, verse: 1, en: 'Genesis 17:1', he: 'בראשית יז:א' },
    isUnit: true,
    english: 'And when Abram was ninety years old and nine',
  };

  it('gives the name, the phrase, the value, the source and the English', () => {
    expect(vortFromMatch({ text: 'משה', value: 345 }, match)).toBe(
      'משה = 345\nאל שדי = 345\nבראשית יז:א · Genesis 17:1\nAnd when Abram was ninety years old and nine (JPS 1917)',
    );
  });

  it('starts at the phrase for a bare number, and leaves out English that was not asked for', () => {
    expect(vortFromMatch({ text: null, value: 345 }, { ...match, english: undefined })).toBe('אל שדי = 345\nבראשית יז:א · Genesis 17:1');
  });

  it('says when the value is only near, and when the reading is the kri', () => {
    const near = vortFromMatch({ text: 'משה', value: 345 }, { ...match, value: 346, difference: 1, reading: 'kri' });
    expect(near).toContain('משה = 345\nאל שדי = 346 (הפרש \u200e+1, קרי)\n');
    expect(vortFromMatch({ text: 'משה', value: 345 }, { ...match, difference: 0 })).toContain('אל שדי = 345\n');
  });

  it('gives the sum of names for a combine result', () => {
    const found: CombineResult = { ...match, expression: 'משה + אהרן', arithmetic: '345 + 256', value: 601, text: 'אם', pasuk: '' };
    expect(vortFromCombine(found)).toBe(
      'משה + אהרן = 601\nאם = 601\nבראשית יז:א · Genesis 17:1\nAnd when Abram was ninety years old and nine (JPS 1917)',
    );
  });
});

describe('a simcha match, the number line and the count', () => {
  it('copies a match from the parsha with the one place it has', () => {
    const m = { text: 'וכל פטר', value: 345, words: 2, isUnit: true, where: 'Exodus 13:12' };
    expect(vortFromPage('משה', m)).toBe('משה = 345\nוכל פטר = 345\nExodus 13:12');
  });

  it('gives the letters, the year and the factors, or says the number is prime', () => {
    const plain = (s: string) => s.replace(/[\u2066\u2069]/g, '');
    expect(plain(numberLine(345, { hebrew: 'שמ״ה', year: { hebrew: 5345, civil: '1584-1585' }, factors: [[3, 115], [5, 69]] }))).toBe(
      'באותיות: שמ״ה · כשנה: 5345 (1584-1585) · כפולות: 3 × 115, 5 × 69',
    );
    expect(numberLine(13, { hebrew: 'י״ג', factors: [] })).toBe('באותיות: י״ג · מספר ראשוני');
    expect(numberLine(1, { hebrew: 'א׳', factors: [] })).toBe('באותיות: א׳');
  });

  it('says how many of the matches are shown', () => {
    expect(shownLine(20, 1392)).toBe('מוצגות 20 מתוך 1,392 תוצאות.');
    expect(shownLine(2, 2)).toBe('נמצאו 2 תוצאות.');
    expect(shownLine(0, 0)).toBe('אין תוצאות להצגה.');
  });
});

describe('built page', () => {
  it('ships the share module that the page module loads', () => {
    const built = (file: string) => readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8');
    expect(built('app.js')).toContain("from './share.js'");
    expect(built('share.js')).toContain('export function shareUrl');
  });
});
