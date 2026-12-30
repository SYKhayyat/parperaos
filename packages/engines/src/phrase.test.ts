import { describe, expect, it } from 'vitest';
import { normalize } from '@parperaos/core';
import { phrase } from './phrase';
import { TEST_ENGLISH, TEST_VERSES } from './testdata';
import { memoryStore } from './testing';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

function expected(phraseText: string): { key: string; times: number }[] {
  return TEST_VERSES.map((v) => {
    const words = normalize(v.marked).split(' ');
    const needle = phraseText.split(' ');
    const times = words.filter((_, i) => needle.every((w, j) => words[i + j] === w)).length;
    return { key: `${v.book}:${v.chapter}:${v.verse}`, times };
  }).filter((v) => v.times > 0);
}

const keys = (verses: { source: { book: string; chapter: number; verse: number } }[]) =>
  verses.map((v) => `${v.source.book}:${v.source.chapter}:${v.source.verse}`);

describe('phrase', () => {
  it('lists every pasuk holding a word, with its text and English', async () => {
    const got = await phrase(store, { q: 'אֵת', limit: 100 }, ctx);
    const want = expected('את');
    expect(got.phrase).toBe('את');
    expect(got.total).toBe(want.length);
    expect(got.occurrences).toBe(want.reduce((sum, v) => sum + v.times, 0));
    expect(keys(got.verses).sort()).toEqual(want.map((v) => v.key).sort());
    expect(keys(got.verses)[0]).toBe('genesis:1:1');
    expect(got.verses[0].times).toBe(want.find((v) => v.key === 'genesis:1:1')!.times);
    expect(got.verses[0].text).toBe(normalize(TEST_VERSES[0].marked));
    expect(got.verses[0].english).toBe(TEST_ENGLISH['genesis:1:1']);
  });

  it('reads an English spelling and says which Hebrew it used', async () => {
    const got = await phrase(store, { q: 'Moshe' }, ctx);
    const hebrew = await phrase(store, { q: 'משה' }, ctx);
    expect(got.phrase).toBe('משה');
    expect(got.assumed?.[0]).toMatchObject({ typed: 'Moshe', used: 'משה', value: 345 });
    expect(got.notes[0]).toContain('Read "Moshe" as משה');
    expect(got.verses).toEqual(hebrew.verses);
    expect('assumed' in hebrew).toBe(false);
  });

  it('leaves the English out when asked, without reading the table', async () => {
    const quiet = { ...memoryStore(), english: () => Promise.reject(new Error('english was read')) };
    const got = await phrase(quiet, { q: 'את', english: false }, ctx);
    expect(got.verses.length).toBeGreaterThan(0);
    expect(got.verses.some((v) => 'english' in v)).toBe(false);
  });

  it('pages over pesukim in Tanach order and keeps the totals', async () => {
    const all = await phrase(store, { q: 'את', limit: 100 }, ctx);
    const page = await phrase(store, { q: 'את', limit: 2, offset: 1 }, ctx);
    expect(keys(page.verses)).toEqual(keys(all.verses).slice(1, 3));
    expect(page.total).toBe(all.total);
    expect(page.occurrences).toBe(all.occurrences);
    const past = await phrase(store, { q: 'את', offset: all.total }, ctx);
    expect(past.verses).toEqual([]);
    expect(past.notes[0]).toContain('past the last');
  });

  it('finds a phrase of more than three words, across a maqaf too', async () => {
    const words = normalize(TEST_VERSES.find((v) => v.book === 'isaiah' && v.chapter === 6)!.marked).split(' ');
    for (const length of [4, 7]) {
      const q = words.slice(1, 1 + length).join(' ');
      const got = await phrase(store, { q }, ctx);
      expect(keys(got.verses)).toEqual(expected(q).map((v) => v.key));
      expect(got.words).toBe(length);
      expect(got.notes.join(' ')).toContain('ksiv');
    }
  });

  it('matches whole words only and says clearly when there are none', async () => {
    for (const q of ['ראשית', 'בראשית ברא אלהים אור']) {
      const got = await phrase(store, { q }, ctx);
      expect(got.total).toBe(0);
      expect(got.occurrences).toBe(0);
      expect(got.verses).toEqual([]);
      expect(got.notes[0]).toContain('does not occur in Tanach');
    }
  });

  it('refuses a number and a bad offset or limit', async () => {
    await expect(phrase(store, { q: '345' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(phrase(store, { q: 'את', offset: -1 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(phrase(store, { q: 'את', limit: 101 }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });
});
