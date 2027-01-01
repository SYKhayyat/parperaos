import { describe, expect, it } from 'vitest';
import { memoryStore } from './testing';
import { simcha } from './simcha';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };

describe('simcha', () => {
  it('sums the names and brings the parsha, the daf and the year', async () => {
    const result = await simcha(store, { names: ['משה', 'תורה'], date: '2026-12-24' }, ctx);
    expect(result.names).toEqual([
      { text: 'משה', value: 345 },
      { text: 'תורה', value: 611 },
    ]);
    expect(result.sum).toBe(956);
    expect(result.date).toBe('2026-12-24');
    expect(result.hebrewDate).toBe('י״ד טבת תשפ״ז');
    expect(result.year).toEqual({ he: 'תשפ״ז', value: 787 });
    expect(result.parsha).toEqual({ en: 'Vayechi', he: 'ויחי' });
    expect(result.daf).toMatchObject({ en: 'Temurah', daf: 4 });
    expect(result.tanachMatches.every((m) => m.value === 956)).toBe(true);
    expect(result.pesukim).toHaveLength(2);
    expect(result.notes.some((n) => n.includes('nightfall'))).toBe(true);
  });

  it('gives the kapitel of Tehillim for a birthday: age N gives N+1', async () => {
    const result = await simcha(store, { names: ['משה'], date: '2026-12-24', occasion: 'birthday', age: 22 }, ctx);
    expect(result.tehillim).not.toBeNull();
    expect(result.tehillim!.kapitel).toBe(23);
    const verse = (await store.chapter('psalms', 23))[0];
    expect(result.tehillim!.firstVerse).toBe(verse.text);
  });

  it('defaults a bar mitzvah to age 13, so kapitel 14', async () => {
    const result = await simcha(store, { names: ['משה'], date: '2026-12-24', occasion: 'bar-mitzvah' }, ctx);
    expect(result.tehillim!.kapitel).toBe(14);
    const verse = (await store.chapter('psalms', 14))[0];
    expect(result.tehillim!.firstVerse).toBe(verse.text);
  });

  it('uses a given parsha instead of the date and matches the name there', async () => {
    const result = await simcha(store, { names: ['את'], parsha: 'bereshit' }, ctx);
    expect(result.parsha).toEqual({ en: 'Bereshit', he: 'בראשית' });
    expect(result.parshaMatches[0].for).toBe('את');
    expect(result.parshaMatches[0].matches.some((m) => m.value === 401)).toBe(true);
    expect(result.date).toBeNull();
  });

  it('never matches a name to itself', async () => {
    const result = await simcha(store, { names: ['בראשית'], parsha: 'bereshit' }, ctx);
    expect(result.parshaMatches[0].matches).toEqual([]);
    expect(result.tanachMatches.some((m) => m.text === 'בראשית')).toBe(false);
    expect(result.vort).not.toBeNull();
    expect(result.vort!.link!.text).not.toBe('בראשית');
    expect(result.vort!.link!.kind).not.toBe('parsha');
  });

  it('builds a ready-to-read vort from the best match, with its pasuk and English', async () => {
    const result = await simcha(store, { names: ['את'], parsha: 'bereshit' }, ctx);
    const vort = result.vort!;
    expect(vort).not.toBeNull();
    expect(vort.link).toMatchObject({
      for: 'את',
      kind: 'parsha',
      text: 'ובין החשך',
      value: 401,
      where: 'Genesis 1:4',
    });
    expect(vort.link!.pasuk).toContain('וירא אלהים את האור');
    expect(vort.idea).toContain('401');
    expect(vort.connection).toContain('ובין החשך');
    expect(vort.connection).toContain('And God saw the light');
    expect(vort.connection).not.toMatch(/suggested reading|not a proof/i);
    expect(vort.takeaway).toContain('401');
    expect(vort.followUps.length).toBeGreaterThan(0);
  });

  it('builds the vort from the Tehillim kapitel for a birthday when there is no match', async () => {
    const result = await simcha(
      store,
      { names: ['אבגדהוז'], parsha: 'bereshit', occasion: 'birthday', age: 22 },
      ctx,
    );
    expect(result.vort).not.toBeNull();
    expect(result.vort!.link).toMatchObject({ kind: 'tehillim', value: 23, where: 'Psalms 23:1' });
    expect(result.vort!.connection).toContain('מזמור לדוד');
    expect(result.vort!.connection).toContain('The LORD is my shepherd');
  });

  it('accepts a parsha by English name, alias or Hebrew name', async () => {
    const byName = await simcha(store, { names: ['בראשית'], parsha: 'Bereishis' }, ctx);
    expect(byName.parsha).toEqual({ en: 'Bereshit', he: 'בראשית' });
    const byHebrew = await simcha(store, { names: ['בראשית'], parsha: 'בראשית' }, ctx);
    expect(byHebrew.parsha).toEqual({ en: 'Bereshit', he: 'בראשית' });
  });

  it('says when it used this week\'s parsha because no date was given', async () => {
    const result = await simcha(store, { names: ['בראשית'] }, ctx);
    expect(result.date).toBeNull();
    expect(result.notes.some((n) => n.includes("this week's parsha"))).toBe(true);
    const given = await simcha(store, { names: ['בראשית'], parsha: 'bereshit' }, ctx);
    expect(given.notes.some((n) => n.includes("this week's parsha"))).toBe(false);
  });

  it('counts a named week from the date of the simcha', async () => {
    const result = await simcha(store, { names: ['בראשית'], date: '2026-09-30', parsha: 'next week' }, ctx);
    expect(result.parsha).toEqual({ en: 'Bereshit', he: 'בראשית' });
    expect(result.notes.some((n) => n.includes('Shabbos 2026-10-10'))).toBe(true);
  });

  it('needs an age for a birthday and rejects bad input', async () => {
    await expect(simcha(store, { names: ['משה'], occasion: 'birthday' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(simcha(store, { names: ['משה'], occasion: 'picnic' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
    await expect(simcha(store, { names: ['345'] }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    await expect(simcha(store, { names: ['משה'], parsha: 'nowhere' }, ctx)).rejects.toMatchObject({ code: 'bad_parameter' });
  });
});
