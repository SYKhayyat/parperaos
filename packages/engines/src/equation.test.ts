import { describe, expect, it } from 'vitest';
import { InputError } from '@parperaos/core';
import { parseSide, termsOf } from './equation';
import { evaluate } from './expression';

describe('parseSide', () => {
  it('keeps the spaces inside a phrase as one term', () => {
    const terms = termsOf(parseSide('בראשית ברא + 1', false, 'bad_claim'));
    expect(terms).toHaveLength(2);
    expect(terms[0].text).toBe('בראשית ברא');
    expect(terms[1].number).toBe(1);
  });

  it('still splits on a minus', () => {
    for (const side of ['תורה - משה', 'תורה-משה']) {
      const node = parseSide(side, false, 'bad_claim');
      expect(termsOf(node).map((t) => t.text)).toEqual(['תורה', 'משה']);
      expect(evaluate(node, 'standard', 'bad_claim')).toBe(266);
    }
  });

  it('rejects a numeric term above 1,000,000 with a hint', () => {
    try {
      parseSide('1000001', false, 'bad_claim');
      throw new Error('expected error');
    } catch (error) {
      expect(error).toBeInstanceOf(InputError);
      expect((error as InputError).code).toBe('number_out_of_range');
      expect((error as InputError).hint).toContain('1000000');
    }
    expect(termsOf(parseSide('1000000', false, 'bad_claim'))[0].number).toBe(1000000);
  });
});
