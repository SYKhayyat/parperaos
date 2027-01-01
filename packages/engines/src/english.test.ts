import { describe, expect, it } from 'vitest';
import type { IndexStore } from '@parperaos/core';
import { memoryStore } from './testing';
import { TEST_ENGLISH } from './testdata';
import { lookup } from './lookup';
import { solve } from './solve';
import { combine } from './combine';
import { connect } from './connect';
import { namePasuk } from './namePasuk';
import { acrostic } from './acrostic';
import { exploreVerse } from './exploreVerse';
import { baalHaturim } from './baalHaturim';
import { daf } from './daf';
import { today } from './today';
import { simcha } from './simcha';
import { readPlace } from './place';

const ctx = { now: new Date('2026-12-24T12:00:00Z') };
const octCtx = { now: new Date('2026-10-10T12:00:00Z') };
const janCtx = { now: new Date('2020-01-05T12:00:00Z') };

interface Ref {
  book: string;
  chapter: number;
  verse: number;
}

function keyOf(ref: Ref): string {
  return `${ref.book}:${ref.chapter}:${ref.verse}`;
}

function expected(ref: Ref): string {
  const text = TEST_ENGLISH[keyOf(ref)];
  expect(text).toBeDefined();
  return text;
}

function spyStore(english?: (refs: Ref[]) => Promise<(string | null)[]>): { store: IndexStore; calls: Ref[][] } {
  const base = memoryStore();
  const calls: Ref[][] = [];
  const store: IndexStore = {
    ...base,
    async english(refs: Ref[]): Promise<(string | null)[]> {
      calls.push(refs.map((ref) => ({ ...ref })));
      return english ? english(refs) : base.english(refs);
    },
  };
  return { store, calls };
}

function expectOneBatch(calls: Ref[][]): Ref[][] {
  expect(calls).toHaveLength(1);
  expect(calls[0].length).toBeGreaterThan(0);
  expect(new Set(calls[0].map(keyOf)).size).toBe(calls[0].length);
  return calls;
}

function expectMatchesHaveEnglish(matches: { source: Ref; english?: string }[]): void {
  for (const match of matches) expect(match.english).toBe(expected(match.source));
}

function refFromWhere(where: string): Ref {
  const m = /^(.+) (\d+):(\d+)$/.exec(where);
  expect(m).not.toBeNull();
  return { book: readPlace({ book: m![1] }, { now: new Date(0) }).book!.slug, chapter: Number(m![2]), verse: Number(m![3]) };
}

function expectPageMatchEnglish(match: { where: string; english?: string }): void {
  expect(match.english).toBe(expected(refFromWhere(match.where)));
}

describe('English with every pasuk', () => {
  it('lookup fills matches and appearsInTanach from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await lookup(store, { q: 'אלהים' }, ctx);
    expectOneBatch(calls);
    expectMatchesHaveEnglish(result.matches);
    expect(result.matches.some((m) => m.text === 'אלהים')).toBe(false);
    const psalms = result.matches.find((m) => m.source.en === 'Psalms 1:1')!;
    expect(psalms.english).toBe(expected(psalms.source));
    expect(result.appearsInTanach!.source.en).toBe('Genesis 1:1');
    expect(result.appearsInTanach!.english).toBe('In the beginning God created the heaven and the earth.');
  });

  it('lookup puts every match and appearsInTanach in the one call', async () => {
    const { store, calls } = spyStore();
    const result = await lookup(store, { q: 'בראשית ברא אלהים' }, ctx);
    expectOneBatch(calls);
    const keys = new Set(calls[0].map(keyOf));
    for (const match of result.matches) expect(keys.has(keyOf(match.source))).toBe(true);
    expect(keys.has(keyOf(result.appearsInTanach!.source))).toBe(true);
    expectMatchesHaveEnglish(result.matches);
    expect(result.appearsInTanach!.english).toBe('In the beginning God created the heaven and the earth.');
  });

  it('lookup with another method fills English too', async () => {
    const { store, calls } = spyStore();
    const result = await lookup(store, { q: 'שרה', method: 'atbash' }, ctx);
    expect(result.matches.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    expectMatchesHaveEnglish(result.matches);
  });

  it('lookup makes no English call when there is nothing to show', async () => {
    const { store, calls } = spyStore();
    const result = await lookup(store, { q: '999999', book: 'genesis', parsha: 'beshalach' }, ctx);
    expect(result.matches).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('solve fills its matches from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await solve(store, { equation: '? = 345' }, ctx);
    expect(result.matches.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    expectMatchesHaveEnglish(result.matches);
  });

  it('connect fills the sum matches and every bridge from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await connect(store, { names: ['משה', 'תורה'] }, ctx);
    expect(result.sumMatches.length).toBeGreaterThan(0);
    expect(result.bridges[0].matches.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    expectMatchesHaveEnglish(result.sumMatches);
    for (const bridge of result.bridges) expectMatchesHaveEnglish(bridge.matches);
    const keys = new Set(calls[0].map(keyOf));
    for (const match of result.sumMatches) expect(keys.has(keyOf(match.source))).toBe(true);
    for (const bridge of result.bridges) for (const match of bridge.matches) expect(keys.has(keyOf(match.source))).toBe(true);
  });

  it('namePasuk fills every verse from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await namePasuk(store, { name: 'משה' }, ctx);
    expect(result.verses.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    for (const verse of result.verses) expect(verse.english).toBe(expected(verse.source));
    const exodus = result.verses.find((v) => v.source.en === 'Exodus 22:17')!;
    expect(exodus.english).toBe('Thou shalt not suffer a sorceress to live.');
  });

  it('acrostic fills every verse from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await acrostic(store, { letters: 'אלול' }, ctx);
    expect(result.verses.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    for (const verse of result.verses) expect(verse.english).toBe(expected(verse.source));
    const shir = result.verses.find((v) => v.source.en === 'Song of Songs 6:3')!;
    expect(shir.english).toBe('I am my beloved’s, and my beloved is mine, That feedeth among the lilies.’');
  });

  it('exploreVerse fills the verse and its sameValue matches from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await exploreVerse(store, { ref: 'Deuteronomy 6:4' }, ctx);
    expect(result.english).toBe('HEAR, O ISRAEL: THE LORD OUR GOD, THE LORD IS ONE.');
    expect(result.sameValue.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    expectMatchesHaveEnglish(result.sameValue);
    const keys = new Set(calls[0].map(keyOf));
    expect(keys.has(keyOf(result.source))).toBe(true);
    for (const match of result.sameValue) expect(keys.has(keyOf(match.source))).toBe(true);
  });

  it('exploreVerse on a verse with no English still answers and keeps the others', async () => {
    const base = memoryStore();
    const partial: IndexStore = {
      ...base,
      async english(refs: Ref[]): Promise<(string | null)[]> {
        const texts = await base.english(refs);
        return texts.map((text, i) => (keyOf(refs[i]) === 'genesis:1:1' ? null : text));
      },
    };
    const without = await exploreVerse(partial, { ref: 'Genesis 1:1' }, ctx);
    expect('english' in without).toBe(false);
    const withOthers = await exploreVerse(partial, { ref: 'Deuteronomy 6:4' }, ctx);
    expect(withOthers.english).toBe('HEAR, O ISRAEL: THE LORD OUR GOD, THE LORD IS ONE.');
    expectMatchesHaveEnglish(withOthers.sameValue);
  });

  it('baalHaturim fills each item from one batched call, once per verse', async () => {
    const { store, calls } = spyStore();
    const result = await baalHaturim(store, { ref: 'Genesis 1:1' }, ctx);
    expect(result.items).toHaveLength(2);
    expectOneBatch(calls);
    expect(calls[0]).toEqual([{ book: 'genesis', chapter: 1, verse: 1 }]);
    for (const item of result.items) {
      expect(item.english).toBe('In the beginning God created the heaven and the earth.');
    }
    const byWord = await baalHaturim(store, { q: 'שמות' }, ctx);
    expect(byWord.items[0].source.en).toBe('Genesis 1:4');
    expect(byWord.items[0].english).toBe('And God saw the light, that it was good; and God divided the light from the darkness.');
  });

  it('daf gives English to the parsha side of every bridge and none to the daf side', async () => {
    const { store, calls } = spyStore();
    const result = await daf(store, { ref: 'Berakhot 2a' }, octCtx);
    expect(result.bridges.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    for (const bridge of result.bridges) {
      expectPageMatchEnglish(bridge.inParsha);
      expect('english' in bridge.onDaf).toBe(false);
    }
  });

  it('daf with a query has only daf phrases, so no English and no English call', async () => {
    const { store, calls } = spyStore();
    const result = await daf(store, { ref: 'Berakhot 2a', q: 'קורין' }, ctx);
    expect(result.matches.length).toBeGreaterThan(0);
    expect(calls).toEqual([]);
    for (const match of result.matches) expect('english' in match).toBe(false);
  });

  it('today fills yearMatches and the find from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await today(store, { date: '2026-12-24' }, ctx);
    expect(result.hebrew.yearMatches.length).toBeGreaterThan(0);
    expectOneBatch(calls);
    expectMatchesHaveEnglish(result.hebrew.yearMatches);
  });

  it('today fills the find, the personal inTanach and inParsha from one batched call', async () => {
    const { store, calls } = spyStore();
    const result = await today(store, { q: 'משה' }, janCtx);
    expect(result.find).not.toBeNull();
    expect(result.personal).not.toBeNull();
    expectOneBatch(calls);
    expectPageMatchEnglish(result.find!.inParsha);
    expect('english' in result.find!.onDaf).toBe(false);
    expect(result.personal!.inTanach.length).toBeGreaterThan(0);
    expectMatchesHaveEnglish(result.personal!.inTanach);
    for (const match of result.personal!.onDaf) expect('english' in match).toBe(false);

    const withParsha = spyStore();
    const named = await today(withParsha.store, { q: '271' }, janCtx);
    expect(named.personal!.inParsha.length).toBeGreaterThan(0);
    expectOneBatch(withParsha.calls);
    for (const match of named.personal!.inParsha) expectPageMatchEnglish(match);
    expectMatchesHaveEnglish(named.personal!.inTanach);
  });

  it('simcha fills pesukim, parsha matches, tanach matches and the first verse of Tehillim from one call', async () => {
    const { store, calls } = spyStore();
    const result = await simcha(
      store,
      { names: ['את', 'אב'], parsha: 'bereshit', occasion: 'birthday', age: 22 },
      ctx,
    );
    expect(result.pesukim).toHaveLength(2);
    expect(result.pesukim.some((p) => p.verses.length > 0)).toBe(true);
    expect(result.tanachMatches.length).toBeGreaterThan(0);
    expect(result.tehillim).not.toBeNull();
    const parshaMatchCount = result.parshaMatches.reduce((n, pm) => n + pm.matches.length, 0);
    expect(parshaMatchCount).toBeGreaterThan(0);
    expectOneBatch(calls);
    expectMatchesHaveEnglish(result.tanachMatches);
    for (const pasuk of result.pesukim) {
      for (const verse of pasuk.verses) expect(verse.english).toBe(expected(verse.source));
    }
    for (const pm of result.parshaMatches) {
      for (const match of pm.matches) expectPageMatchEnglish(match);
    }
    expect(result.tehillim!.firstVerseEnglish).toBe('A Psalm of David. The LORD is my shepherd; I shall not want.');
    const keys = new Set(calls[0].map(keyOf));
    for (const pasuk of result.pesukim) for (const verse of pasuk.verses) expect(keys.has(keyOf(verse.source))).toBe(true);
    expect(keys.has('psalms:23:1')).toBe(true);
  });

  it('leaves the field off when English is missing and still answers', async () => {
    const base = memoryStore();
    const none: IndexStore = {
      ...base,
      async english(refs: Ref[]): Promise<(string | null)[]> {
        return refs.map(() => null);
      },
    };
    const result = await lookup(none, { q: 'בראשית' }, ctx);
    expect(result.matches.length).toBeGreaterThan(0);
    for (const match of result.matches) expect('english' in match).toBe(false);
    expect(result.appearsInTanach).not.toBeNull();
    expect('english' in result.appearsInTanach!).toBe(false);
    const verse = await exploreVerse(none, { ref: 'Deuteronomy 6:4' }, ctx);
    expect('english' in verse).toBe(false);
    for (const match of verse.sameValue) expect('english' in match).toBe(false);
  });

  it('a failing English lookup never fails the request', async () => {
    const base = memoryStore();
    const broken: IndexStore = {
      ...base,
      async english(): Promise<(string | null)[]> {
        throw new Error('no such table: english');
      },
    };
    const result = await lookup(broken, { q: 'בראשית' }, ctx);
    expect(result.matches.length).toBeGreaterThan(0);
    for (const match of result.matches) expect('english' in match).toBe(false);
    const verse = await exploreVerse(broken, { ref: 'Deuteronomy 6:4' }, ctx);
    expect('english' in verse).toBe(false);
  });
});

describe('English turned off', () => {
  const off = { english: false };
  const runs: [string, (store: IndexStore) => Promise<unknown>][] = [
    ['lookup', (s) => lookup(s, { q: 'בראשית', ...off }, ctx)],
    ['solve', (s) => solve(s, { equation: '? = 345', ...off }, ctx)],
    ['connect', (s) => connect(s, { names: ['משה', 'תורה'], ...off }, ctx)],
    ['combine', (s) => combine(s, { names: ['חיים', 'שרה'], parsha: 'bereshit', ...off }, ctx)],
    ['namePasuk', (s) => namePasuk(s, { name: 'משה', ...off }, ctx)],
    ['acrostic', (s) => acrostic(s, { letters: 'אלול', ...off }, ctx)],
    ['exploreVerse', (s) => exploreVerse(s, { ref: 'Deuteronomy 6:4', ...off }, ctx)],
    ['baalHaturim', (s) => baalHaturim(s, { ref: 'Genesis 1:1', ...off }, ctx)],
    ['daf', (s) => daf(s, { ref: 'Berakhot 2a', ...off }, octCtx)],
    ['today', (s) => today(s, { q: 'משה', ...off }, janCtx)],
    ['simcha', (s) => simcha(s, { names: ['בראשית', 'אב'], parsha: 'bereshit', occasion: 'birthday', age: 22, ...off }, ctx)],
  ];

  it.each(runs)('%s neither reads nor returns English', async (_name, run) => {
    const { store, calls } = spyStore();
    const result = await run(store);
    expect(calls).toEqual([]);
    expect(JSON.stringify(result)).not.toMatch(/"(english|firstVerseEnglish)"/);
  });
});
