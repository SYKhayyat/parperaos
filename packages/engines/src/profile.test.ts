import { describe, expect, it } from 'vitest';
import { numberProfile } from './profile';

describe('numberProfile', () => {
  it('gives the letters, the year and the factors', () => {
    expect(numberProfile(338)).toEqual({
      hebrew: 'של״ח',
      year: { hebrew: 5338, civil: '1577-1578' },
      factors: [[2, 169], [13, 26]],
    });
  });

  it('reads a year with and without its thousands the same way', () => {
    const year = { hebrew: 5787, civil: '2026-2027' };
    expect(numberProfile(787)).toMatchObject({ hebrew: 'תשפ״ז', year });
    expect(numberProfile(5787)).toMatchObject({ hebrew: 'ה׳תשפ״ז', year });
  });

  it.each([26, 99, 1000, 4999, 6001])('does not read %s as a year', (value) => {
    expect(numberProfile(value)).not.toHaveProperty('year');
  });

  it.each([[100, 5100], [999, 5999], [5000, 5000], [6000, 6000]])('reads %s as the year %s', (value, hebrew) => {
    expect(numberProfile(value).year?.hebrew).toBe(hebrew);
  });

  it('has no factors for 1 or a prime, and lists a square once', () => {
    expect(numberProfile(1).factors).toEqual([]);
    expect(numberProfile(13).factors).toEqual([]);
    expect(numberProfile(49).factors).toEqual([[7, 7]]);
  });

  it('covers the largest value a lookup accepts', () => {
    const { hebrew, factors } = numberProfile(1_000_000);
    expect(hebrew).toBe('אלף אלפים');
    expect(factors.every(([a, b]) => a * b === 1_000_000 && a <= b)).toBe(true);
    expect(factors).toHaveLength(24);
  });
});
