import { describe, expect, it } from 'vitest';
import { InputError, PARSHIYOS } from '@parperaos/core';
import { readPlace } from './place';

const at = (date: string) => ({ now: new Date(`${date}T15:00:00Z`) });
const parsha = (typed: string, date = '2026-12-29', il?: boolean) => readPlace({ parsha: typed, il }, at(date)).parsha!;

describe('the parsha of a week', () => {
  it('reads this, next and last week', () => {
    expect(parsha('this week').slugs).toEqual(['shemot']);
    expect(parsha('next week').slugs).toEqual(['vaera']);
    expect(parsha('last week').slugs).toEqual(['vayechi']);
  });

  it('takes other ways of saying it', () => {
    for (const typed of ['This Week', 'this-week', "this week's parsha", 'השבוע', 'פרשת השבוע']) {
      expect(parsha(typed).slugs, typed).toEqual(['shemot']);
    }
  });

  it('says which parsha it was and when it is read', () => {
    expect(parsha('this week').note).toBe("This week's parsha is Shemot, read on Shabbos 2027-01-02.");
    expect(parsha('shemot').note).toBeUndefined();
  });

  it('counts Shabbos itself in its own week and Sunday in the next', () => {
    expect(parsha('this week', '2027-01-02').slugs).toEqual(['shemot']);
    expect(parsha('this week', '2027-01-03').slugs).toEqual(['vaera']);
  });

  it('uses the day in New York, where it can still be Shabbos when it is Sunday in UTC', () => {
    expect(readPlace({ parsha: 'this week' }, { now: new Date('2027-01-03T03:00:00Z') }).parsha!.slugs).toEqual(['shemot']);
  });

  it('counts from the date it is given', () => {
    expect(readPlace({ parsha: 'next week' }, at('2020-01-01'), '2026-12-29').parsha!.slugs).toEqual(['vaera']);
  });

  it('uses the next parsha read when Shabbos is Yom Tov, and says so', () => {
    const found = parsha('this week', '2026-09-24');
    expect(found.note).toMatch(/^This week, Shabbos 2026-09-26, is Succos, so the next parsha read was used: Bereshit, Shabbos 2026-10-10\.$/);
  });

  it('follows Eretz Yisrael when asked', () => {
    // Shavuos 5786 falls on Friday, so its second day, outside Eretz Yisrael only, is Shabbos.
    expect(parsha('this week', '2026-05-20', true).note).toBe("This week's parsha in Eretz Yisrael is Nasso, read on Shabbos 2026-05-23.");
    expect(parsha('this week', '2026-05-20').note).toContain('is Shavuos, so the next parsha read was used: Nasso');
  });
});

describe('a parsha by name', () => {
  it('reads both halves of a double parsha', () => {
    for (const typed of ['Matot-Masei', 'matos masei', 'מטות-מסעי']) expect(parsha(typed).slugs, typed).toEqual(['matot', 'masei']);
    expect(parsha('Vayakhel-Pekudei')).toMatchObject({ slugs: ['vayakhel', 'pekudei'], en: 'Vayakhel-Pekudei' });
  });

  it('reads back every name it gives, since a share link carries that name', () => {
    for (const { slug, en } of PARSHIYOS) expect(parsha(en), en).toMatchObject({ slugs: [slug], en });
  });

  it('refuses two parshiyos that are never read together, and unknown names', () => {
    for (const typed of ['Noach-Vayera', 'sometime', 'constructor', '']) {
      expect(() => parsha(typed), typed).toThrow(InputError);
    }
  });
});
