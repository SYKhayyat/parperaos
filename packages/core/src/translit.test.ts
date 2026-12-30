import { describe, expect, it } from 'vitest';
import { spell } from './translit';

const HEBREW_ONLY = /^[\u05D0-\u05EA ]+$/;

describe('spell', () => {
  it('reads common English spellings from the name list', () => {
    expect(spell('Moshe')).toEqual({ from: 'name_list', options: ['משה'] });
    expect(spell('Moses')).toEqual({ from: 'name_list', options: ['משה'] });
    expect(spell('Sarah')).toEqual({ from: 'name_list', options: ['שרה'] });
    expect(spell('Sara')).toEqual({ from: 'name_list', options: ['שרה'] });
    expect(spell('Rivka')).toEqual({ from: 'name_list', options: ['רבקה'] });
    expect(spell('Rebecca')).toEqual({ from: 'name_list', options: ['רבקה'] });
    expect(spell('Yitzchak')).toEqual({ from: 'name_list', options: ['יצחק'] });
    expect(spell('Isaac')).toEqual({ from: 'name_list', options: ['יצחק'] });
  });

  it('ignores case, apostrophes, hyphens and surrounding spaces', () => {
    expect(spell('  yaakov ').options).toEqual(['יעקב']);
    expect(spell("Ya'akov").options).toEqual(['יעקב']);
    expect(spell('Yitz-chak').options).toEqual(['יצחק']);
    expect(spell('bat-sheva')).toEqual({ from: 'name_list', options: ['בת שבע'] });
    expect(spell('Bathsheba')).toEqual({ from: 'name_list', options: ['בת שבע'] });
  });

  it('lists the accepted Hebrew spellings, best first', () => {
    expect(spell('Aharon')).toEqual({ from: 'name_list', options: ['אהרן', 'אהרון'] });
    expect(spell('Isaiah')).toEqual({ from: 'name_list', options: ['ישעיהו', 'ישעיה'] });
  });

  it('resolves each word of a multi-word name and turns ben and bat into בן and בת', () => {
    expect(spell('Moshe ben Amram')).toEqual({ from: 'name_list', options: ['משה בן עמרם'] });
    expect(spell('Sarah bat Moshe')).toEqual({ from: 'name_list', options: ['שרה בת משה'] });
    expect(spell('Bat Sheva')).toEqual({ from: 'name_list', options: ['בת שבע'] });
  });

  it('varies one word at a time, never the whole cross product', () => {
    const result = spell('Jonathan Aharon');
    expect(result.from).toBe('name_list');
    expect(result.options).toEqual(['יהונתן אהרן', 'יונתן אהרן', 'יהונתן אהרון']);
    expect(result.options).not.toContain('יונתן אהרון');
    for (const option of result.options.slice(1)) {
      const changed = option.split(' ').filter((word, i) => word !== result.options[0].split(' ')[i]);
      expect(changed).toHaveLength(1);
    }
  });

  it('transliterates an unknown name by rule, best first, at most four options', () => {
    const result = spell('Shmendrick');
    expect(result.from).toBe('transliteration');
    expect(result.options[0]).toBe('שמנדריק');
    expect(result.options.length).toBeGreaterThan(1);
    expect(result.options.length).toBeLessThanOrEqual(4);
    expect(new Set(result.options).size).toBe(result.options.length);
    for (const option of result.options) expect(option).toMatch(HEBREW_ONLY);
  });

  it('uses final letters at the end of a transliterated word', () => {
    expect(spell('Kasif').options[0]).toBe('קסיף');
    expect(spell('Zelda').options[0]).toBe('זלדה');
    expect(spell('Baron').options[0]).toBe('ברון');
  });

  it('marks a mixed input as transliteration when any word is a guess, and keeps the list word', () => {
    const result = spell('Moshe Zorban');
    expect(result.from).toBe('transliteration');
    expect(result.options[0].startsWith('משה ')).toBe(true);
  });

  it('returns no options when there are no English letters', () => {
    expect(spell('').options).toEqual([]);
    expect(spell('   ').options).toEqual([]);
    expect(spell('...').options).toEqual([]);
  });

  it('never returns more than four Hebrew options, and never an empty one', () => {
    for (const typed of ['Tobias', 'Ariella', 'Zelda', 'Kasif', 'Shmendrick', 'Moshe ben Amram']) {
      const result = spell(typed);
      expect(result.options.length).toBeGreaterThan(0);
      expect(result.options.length).toBeLessThanOrEqual(4);
      for (const option of result.options) {
        expect(option.length).toBeGreaterThan(0);
        expect(option).toMatch(HEBREW_ONLY);
      }
    }
  });
});
