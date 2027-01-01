import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { daf } from './daf';

const store = memoryStore();

describe('daf', () => {
  it('answers a daf ref and bridges it to the parsha of today', async () => {
    const ctx = { now: new Date('2026-10-10T12:00:00Z') };
    const result = await daf(store, { ref: 'Berakhot 2a' }, ctx);
    expect(result.daf).toMatchObject({
      tractate: 'berakhot',
      en: 'Berachos',
      he: 'ברכות',
      daf: 2,
      approximate: false,
      textSource: 'Girsa Bavli (William Davidson)',
    });
    expect(result.date).toBeNull();
    expect(result.parsha).toBe('Bereshit');
    expect(result.bridges.length).toBeGreaterThan(0);
    for (const bridge of result.bridges) {
      expect(bridge.onDaf.value).toBe(bridge.value);
      expect(bridge.inParsha.value).toBe(bridge.value);
      expect(bridge.onDaf.where).toBe('Berachos 2a');
      expect(bridge.inParsha.where.startsWith('Genesis ')).toBe(true);
    }
  });

  it('finds the phrases on the daf with a value, for a word or a number', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    const byWord = await daf(store, { ref: 'Berakhot 2a', q: 'קורין' }, ctx);
    expect(byWord.query).toEqual({ text: 'קורין', value: 366 });
    expect(byWord.matches.length).toBeGreaterThan(0);
    expect(byWord.matches.every((m) => m.value === 366 && m.where === 'Berachos 2a')).toBe(true);
    expect(byWord.matches.some((m) => m.text === 'קורין')).toBe(false);
    const byNumber = await daf(store, { ref: 'Berakhot 2a', q: '345' }, ctx);
    expect(byNumber.query).toEqual({ text: null, value: 345 });
  });

  it('never returns the word asked about as its own match', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    const result = await daf(store, { ref: 'Berakhot 2a', q: 'שמע' }, ctx);
    expect(result.query).toEqual({ text: 'שמע', value: 410 });
    expect(result.matches).toEqual([]);
    expect(result.notes.some((n) => n.includes('410'))).toBe(true);
  });

  it('uses the date for the daf and says so, and says nothing matches when there is no text', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    const result = await daf(store, { date: '2026-12-24' }, ctx);
    expect(result.daf.en).toBe('Temurah');
    expect(result.daf.daf).toBe(4);
    expect(result.date).toBe('2026-12-24');
    expect(result.query).toBeNull();
    expect(result.bridges).toEqual([]);
    expect(result.notes.some((n) => n.includes('nightfall'))).toBe(true);
  });

  it('says when a value has no phrase on the daf', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    const result = await daf(store, { ref: 'Berakhot 2a', q: '999999' }, ctx);
    expect(result.matches).toEqual([]);
    expect(result.notes.some((n) => n.includes('999999'))).toBe(true);
  });

  it('says a bridge is shared by value, not that the phrase itself is in the parsha', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    const result = await daf(store, { ref: 'Berakhot 2a', q: '999999' }, ctx);
    expect(result.notes.some((n) => n.includes('999999'))).toBe(true);
    const noTextToday = await daf(store, { ref: 'Temurah 4' }, ctx);
    expect(noTextToday.bridges).toEqual([]);
    expect(noTextToday.notes.some((n) => n.includes('shares a value with a phrase in the week'))).toBe(true);
  });

  it('treats Tamid as a real daf and names only Kinnim and Midos as approximate', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    const tamid = await daf(store, { ref: 'Tamid 26a' }, ctx);
    expect(tamid.daf.approximate).toBe(false);
    expect(tamid.notes.some((n) => n.includes('has no daf marks'))).toBe(false);
    const kinnim = await daf(store, { ref: 'Kinnim 23a' }, ctx);
    expect(kinnim.daf.approximate).toBe(true);
    const note = kinnim.notes.find((n) => n.includes('daf marks'));
    expect(note).toContain('Kinnim and Midos');
    expect(note).not.toContain('Tamid');
  });

  it('rejects ref and date together and a bad date', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    await expect(daf(store, { ref: 'Berakhot 2a', date: '2026-12-24' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(daf(store, { date: '2026-13-40' }, ctx)).rejects.toMatchObject({ code: 'bad_date' });
  });
});
