import { describe, expect, it } from 'vitest';
import {
  PARSHIYOS, TRACTATES, dafFor, dateOfDaf, fromHebrew, hebrewNumeral,
  isLeapHebrewYear, parshaFor, toHebrew,
} from './calendar';
import { InputError } from './text';

const INTL_MONTHS: Record<string, string> = {
  'ניסן': 'Nisan', 'אייר': 'Iyar', 'סיון': 'Sivan', 'תמוז': 'Tamuz', 'אב': 'Av', 'אלול': 'Elul',
  'תשרי': 'Tishri', 'חשון': 'Heshvan', 'כסלו': 'Kislev', 'טבת': 'Tevet', 'שבט': 'Shevat',
  'אדר': 'Adar', 'אדר א׳': 'Adar I', 'אדר ב׳': 'Adar II',
};

describe('Hebrew calendar', () => {
  it('agrees with Intl year, day and month for 1950-2100', () => {
    let checked = 0;
    const fmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
    for (let d = new Date(Date.UTC(1950, 0, 1)); d <= new Date(Date.UTC(2100, 11, 31)); d.setUTCDate(d.getUTCDate() + 1)) {
      const civil = d.toISOString().slice(0, 10);
      const ours = toHebrew(civil);
      const parts = fmt.formatToParts(d);
      const get = (t: string) => parts.find((p) => p.type === t)?.value;
      expect(ours.year).toBe(Number(get('year')));
      expect(ours.day).toBe(Number(get('day')));
      expect(INTL_MONTHS[ours.monthName]).toBe(get('month'));
      checked++;
    }
    expect(checked).toBe(55152);
  });

  it('round-trips Hebrew dates, including Adar I and Adar II', () => {
    expect(isLeapHebrewYear(5784)).toBe(true);
    expect(isLeapHebrewYear(5785)).toBe(false);
    for (const [y, m, d] of [[5784, 12, 1], [5784, 13, 1], [5785, 12, 1], [5787, 10, 24], [5710, 1, 15]] as const) {
      expect(toHebrew(fromHebrew(y, m, d))).toMatchObject({ year: y, month: m, day: d });
    }
    expect(toHebrew(fromHebrew(5784, 12, 1)).monthName).toBe('אדר א׳');
    expect(toHebrew(fromHebrew(5784, 13, 1)).monthName).toBe('אדר ב׳');
  });

  it('formats Hebrew dates and numerals', () => {
    expect(hebrewNumeral(15)).toBe('ט״ו');
    expect(hebrewNumeral(16)).toBe('ט״ז');
    expect(hebrewNumeral(24)).toBe('כ״ד');
    expect(hebrewNumeral(999)).toBe('תתקצ״ט');
    expect(hebrewNumeral(5787)).toBe('ה׳תשפ״ז');
    expect(hebrewNumeral(45_316)).toBe('מה׳שט״ז');
    expect(hebrewNumeral(1000)).toBe('אלף');
    expect(hebrewNumeral(5000)).toBe('ה׳ אלפים');
    expect(hebrewNumeral(1_000_000)).toBe('אלף אלפים');
    expect(toHebrew(fromHebrew(5787, 10, 24)).he).toBe('כ״ד טבת תשפ״ז');
  });

  it('gives a year that is a round thousand its thousands letter with a geresh', () => {
    expect(toHebrew(fromHebrew(5000, 7, 1))).toMatchObject({ year: 5000, month: 7, day: 1, heYear: 'ה׳', he: 'א׳ תשרי ה׳' });
    expect(toHebrew('1239-09-10')).toMatchObject({ year: 5000, monthName: 'תשרי', heYear: 'ה׳' });
    expect(toHebrew(fromHebrew(6000, 7, 1)).he).toBe('א׳ תשרי ו׳');
  });
});

describe('PARSHIYOS', () => {
  it('has all 54 parshiyos in order', () => {
    expect(PARSHIYOS.length).toBe(54);
    expect(PARSHIYOS[0]).toMatchObject({ slug: 'bereshit', book: 'genesis', from: [1, 1], to: [6, 8] });
    expect(PARSHIYOS[53].slug).toBe('vzot-haberachah');
  });
});

describe('parshaFor', () => {
  it('gives the coming Shabbos parsha', () => {
    const r = parshaFor('2024-05-01');
    expect(r.shabbos).toBe('2024-05-04');
    expect(r.names).toEqual(['achrei-mot']);
    expect(r.en).toBe('Achrei Mot');
  });

  it('names a Yom Tov Shabbos and gives the next ordinary parsha', () => {
    const r = parshaFor('2024-04-27');
    expect(r.names).toEqual([]);
    expect(r.special).toBe('Chol HaMoed Pesach');
    expect(r.next?.names).toEqual(['achrei-mot']);
    expect(r.next?.shabbos).toBe('2024-05-04');
  });

  it('reads double parshiyos that the year requires', () => {
    expect(parshaFor('2024-08-03').names).toEqual(['matot', 'masei']);
    expect(parshaFor('2025-04-12').names).toEqual(['tzav']);
  });

  it('differs in Eretz Yisrael when the second day of Shavuos is Shabbos', () => {
    expect(fromHebrew(5786, 3, 6)).toBe('2026-05-22');
    const di = parshaFor('2026-06-06', { il: false });
    const il = parshaFor('2026-06-06', { il: true });
    expect(di.names).toEqual(['behaalotcha']);
    expect(il.names).toEqual(['shlach']);
  });

  it('assigns a valid parsha or festival every Shabbos of several years', () => {
    const valid = new Set(PARSHIYOS.map((p) => p.slug));
    for (const y of [5780, 5784, 5785, 5786, 5787]) {
      for (const il of [false, true]) {
        let j = fromHebrew(y, 7, 1);
        const end = fromHebrew(y + 1, 7, 1);
        for (const cursor = new Date(j + 'T00:00:00Z'); cursor < new Date(end + 'T00:00:00Z'); cursor.setUTCDate(cursor.getUTCDate() + 1)) {
          if (cursor.getUTCDay() !== 6) continue;
          const r = parshaFor(cursor.toISOString().slice(0, 10), { il });
          if (r.names.length === 0) expect(r.special).toBeTruthy();
          for (const n of r.names) expect(valid.has(n)).toBe(true);
        }
      }
    }
  });
});

describe('daf yomi', () => {
  it('has 2711 dapim in the cycle', () => {
    expect(TRACTATES.reduce((s, t) => s + t.last - 1, 0)).toBe(2711);
  });

  it('knows the dates from the task', () => {
    expect(dafFor('2020-01-05')).toMatchObject({ tractate: 'berakhot', daf: 2 });
    expect(dafFor('2020-01-04')).toMatchObject({ tractate: 'niddah', daf: 73 });
    expect(dafFor('2026-12-24')).toMatchObject({ tractate: 'temurah', daf: 4, ref: 'Temurah 4' });
    expect(dateOfDaf('temurah', 4, '2026-01-01')).toBe('2026-12-24');
  });

  it('names the tractate really learned in the Meilah volume', () => {
    for (const [slug, daf] of [['kinnim', 23], ['tamid', 26], ['middot', 34]] as const) {
      const civil = dateOfDaf(slug, daf, '2020-01-01');
      const info = dafFor(civil);
      expect(info.tractate).toBe(slug);
      expect(info.daf).toBe(daf);
      expect(info.approximate).toBe(slug !== 'tamid');
    }
  });

  it('refuses dates before cycle 8', () => {
    for (const call of [() => dafFor('1975-06-23'), () => dateOfDaf('berakhot', 2, '1975-06-23')]) {
      try {
        call();
        throw new Error('expected error');
      } catch (e) {
        expect(e).toBeInstanceOf(InputError);
        expect((e as InputError).code).toBe('daf_before_cycle_8');
      }
    }
  });
});
