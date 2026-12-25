import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { today } from './today';

const store = memoryStore();

describe('today', () => {
  it('gives the Hebrew date, the year value, the parsha and the daf', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    const result = await today(store, {}, ctx);
    expect(result.date).toBe('2026-12-24');
    expect(result.timezone).toBe('America/New_York');
    expect(result.hebrew.he).toBe('י״ד טבת תשפ״ז');
    expect(result.hebrew.year).toBe(5787);
    expect(result.hebrew.yearValue).toBe(787);
    expect(result.hebrew.yearMatches.every((m) => m.value === 787)).toBe(true);
    expect(result.parsha).toMatchObject({ en: 'Vayechi', he: 'ויחי', shabbos: '2026-12-26' });
    expect(result.daf).toMatchObject({ tractate: 'temurah', en: 'Temurah', daf: 4 });
    expect(result.notes.some((n) => n.includes('nightfall'))).toBe(true);
  });

  it('gives the same find for the same date, and it is a real bridge', async () => {
    const ctx = { now: new Date('2020-01-05T12:00:00Z') };
    const first = await today(store, { date: '2020-01-05' }, ctx);
    const second = await today(store, { date: '2020-01-05' }, ctx);
    expect(first.find).not.toBeNull();
    expect(second.find).toEqual(first.find);
    expect(first.find!.onDaf.value).toBe(first.find!.value);
    expect(first.find!.inParsha.value).toBe(first.find!.value);
    expect(first.parsha.en).toBe('Vayechi');
  });

  it('makes the day personal with a name', async () => {
    const ctx = { now: new Date('2020-01-05T12:00:00Z') };
    const result = await today(store, { q: 'משה' }, ctx);
    expect(result.personal).not.toBeNull();
    expect(result.personal!.text).toBe('משה');
    expect(result.personal!.value).toBe(345);
    expect(result.personal!.inTanach.every((m) => m.value === 345)).toBe(true);
  });

  it('uses the timezone to decide the civil date', async () => {
    const ctx = { now: new Date('2026-12-24T23:30:00Z') };
    const ny = await today(store, {}, ctx);
    const il = await today(store, { tz: 'Asia/Jerusalem' }, ctx);
    expect(ny.date).toBe('2026-12-24');
    expect(il.date).toBe('2026-12-25');
    expect(il.timezone).toBe('Asia/Jerusalem');
  });

  it('rejects a bad date and a bad timezone', async () => {
    const ctx = { now: new Date('2026-12-24T12:00:00Z') };
    await expect(today(store, { date: '24-12-2026' }, ctx)).rejects.toMatchObject({ code: 'bad_date' });
    await expect(today(store, { tz: 'Mars/Olympus' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });
});
