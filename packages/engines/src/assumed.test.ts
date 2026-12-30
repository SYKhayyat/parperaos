import { describe, expect, it } from 'vitest';
import { valueOf } from '@parperaos/core';
import { memoryStore } from './testing';
import { acrostic } from './acrostic';
import { breakdown } from './breakdown';
import { check } from './check';
import { connect } from './connect';
import { daf } from './daf';
import { lookup } from './lookup';
import { namePasuk } from './namePasuk';
import { simcha } from './simcha';
import { solve } from './solve';
import { today } from './today';

const store = memoryStore();
const ctx = { now: new Date('2026-12-24T12:00:00Z') };
const moshe = { typed: 'Moshe', used: 'משה', value: valueOf('משה', 'standard'), from: 'name_list', others: [] };
const note = `Read "Moshe" as משה (${moshe.value}).`;

describe('English spellings', () => {
  it('gives the same answer as the Hebrew, plus what was assumed', async () => {
    const hebrew = await lookup(store, { q: 'משה' }, ctx);
    const english = await lookup(store, { q: 'Moshe' }, ctx);
    expect(english).toEqual({ ...hebrew, query: 'Moshe', notes: [note, ...hebrew.notes], assumed: [moshe] });
    expect('assumed' in hebrew).toBe(false);
  });

  it('is read by every engine that takes a name or word', async () => {
    const results = [
      await breakdown(store, { q: 'Moshe' }, ctx),
      await check(store, { claim: 'Moshe = 345' }, ctx),
      await namePasuk(store, { name: 'Moshe' }, ctx),
      await simcha(store, { names: ['Moshe'], date: '2026-12-24' }, ctx),
      await today(store, { q: 'Moshe', date: '2026-12-24' }, ctx),
      await daf(store, { q: 'Moshe', date: '2026-12-24' }, ctx),
    ];
    for (const result of results) expect(result.assumed).toEqual([moshe]);
    for (const result of results.slice(2)) expect('notes' in result && result.notes).toContain(note);
    const acro = await acrostic(store, { letters: 'Elul' }, ctx);
    expect(acro.letters).toBe('אלול');
    expect(acro.assumed?.[0]).toMatchObject({ typed: 'Elul', used: 'אלול', from: 'transliteration' });
    expect(acro.notes[0]).toContain('guess by transliteration');
  });

  it('reports one item per English input and none for Hebrew', async () => {
    const result = await connect(store, { names: ['Moshe', 'אהרן', 'Aharon'] }, ctx);
    expect(result.names.map((n) => n.text)).toEqual(['משה', 'אהרן', 'אהרן']);
    expect(result.assumed?.map((a) => a.typed)).toEqual(['Moshe', 'Aharon']);
    expect(result.assumed?.[1].others).toEqual([{ hebrew: 'אהרון', value: valueOf('אהרון', 'standard') }]);
  });

  it('keeps a hyphenated name whole in a claim', async () => {
    const result = await check(store, { claim: 'Bat-Sheva = בת שבע' }, ctx);
    expect(result.correct).toBe(true);
    expect(result.assumed?.map((a) => a.typed)).toEqual(['Bat-Sheva']);
  });

  it('reads names inside arithmetic, in a lookup and in a claim', async () => {
    const sarah = valueOf('שרה', 'standard');
    const sum = await lookup(store, { q: 'Moshe + Sarah - Bat-Sheva' }, ctx);
    const want = moshe.value + sarah - valueOf('בת שבע', 'standard');
    expect(sum.value).toBe(want);
    expect(sum.expression?.terms.map((t) => t.text)).toEqual(['משה', 'שרה', 'בת שבע']);
    expect(sum.assumed?.map((a) => a.typed)).toEqual(['Moshe', 'Sarah', 'Bat-Sheva']);
    expect(sum.notes[0]).toBe(note);
    const claim = await check(store, { claim: `2 * (Moshe + Sarah) = ${2 * (moshe.value + sarah)}` }, ctx);
    expect(claim.correct).toBe(true);
    expect(claim.assumed?.map((a) => a.used)).toEqual(['משה', 'שרה']);
    const hebrew = await lookup(store, { q: 'משה + שרה' }, ctx);
    expect('assumed' in hebrew).toBe(false);
    await expect(lookup(store, { q: 'Moshe1 + 2' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
  });

  it('leaves mixed input, digits, empty text and solve as errors', async () => {
    await expect(lookup(store, { q: 'Moshe1' }, ctx)).rejects.toMatchObject({ code: 'mixed_query' });
    await expect(lookup(store, { q: 'משה Moshe' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    await expect(lookup(store, { q: '!!!' }, ctx)).rejects.toMatchObject({ code: 'empty_query' });
    await expect(acrostic(store, { letters: 'אבגa' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    await expect(check(store, { claim: 'Moshe1 = 345' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    await expect(solve(store, { equation: 'Moshe + ? = תורה' }, ctx)).rejects.toMatchObject({ code: 'not_hebrew' });
    await expect(lookup(store, { q: 'ab'.repeat(300) }, ctx)).rejects.toMatchObject({ code: 'too_long' });
  });
});
