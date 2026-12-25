import { describe, expect, it } from 'vitest';
import { METHODS, breakdown, valueOf, type MethodId } from './methods';

describe('gematria methods', () => {
  it('hand-checked standard values', () => {
    expect(valueOf('בראשית')).toBe(913);
    expect(valueOf('תורה')).toBe(611);
    expect(valueOf('משה')).toBe(345);
    expect(valueOf('משיח')).toBe(358);
    expect(valueOf('נחש')).toBe(358);
    expect(valueOf('ישראל')).toBe(541);
    expect(valueOf('אחד')).toBe(13);
    expect(valueOf('אהבה')).toBe(13);
    expect(valueOf('אבג')).toBe(6);
  });

  it('finals equal regulars in standard and are extended in gadol', () => {
    expect(valueOf('ךםןףץ')).toBe(20 + 40 + 50 + 80 + 90);
    expect(valueOf('ךםןףץ', 'gadol')).toBe(500 + 600 + 700 + 800 + 900);
    expect(valueOf('אך', 'gadol')).toBe(1 + 500);
  });

  it('katan drops zeros', () => {
    expect(valueOf('יכ', 'katan')).toBe(1 + 2);
    expect(valueOf('קת', 'katan')).toBe(1 + 4);
  });

  it('siduri numbers the letters 1..22', () => {
    expect(valueOf('אב', 'siduri')).toBe(3);
    expect(valueOf('ת', 'siduri')).toBe(22);
    expect(valueOf('ך', 'siduri')).toBe(11);
  });

  it('kolel and im haosiyos add one and the letter count', () => {
    expect(valueOf('אב', 'kolel')).toBe(4);
    expect(valueOf('אב', 'im_haosiyos')).toBe(5);
  });

  it('milui spells each letter out', () => {
    expect(valueOf('א', 'milui')).toBe(1 + 30 + 80);
    expect(valueOf('ה', 'milui')).toBe(5 + 10);
    expect(valueOf('ו', 'milui')).toBe(6 + 6);
    expect(METHODS.milui.describe).toContain('הי');
    expect(METHODS.milui.describe).toContain('וו');
  });

  it('atbash and albam swap letters first', () => {
    expect(valueOf('ששך', 'atbash')).toBe(34);
    expect(valueOf('אב', 'albam')).toBe(30 + 40);
  });

  it('boneh sums running totals and perati sums squares', () => {
    expect(valueOf('אב', 'boneh')).toBe(4);
    expect(valueOf('אבג', 'boneh')).toBe(1 + 3 + 6);
    expect(valueOf('אב', 'perati')).toBe(1 + 4);
  });

  it('every method has a registry entry', () => {
    const ids: MethodId[] = ['standard', 'gadol', 'katan', 'siduri', 'kolel', 'im_haosiyos', 'milui', 'atbash', 'albam', 'boneh', 'perati'];
    for (const id of ids) {
      expect(METHODS[id].id).toBe(id);
      expect(METHODS[id].he.length).toBeGreaterThan(0);
      expect(METHODS[id].en.length).toBeGreaterThan(0);
      expect(METHODS[id].describe.length).toBeGreaterThan(0);
    }
  });
});

describe('breakdown', () => {
  it('lists letters, words and the total', () => {
    expect(breakdown('אב')).toEqual({
      letters: [{ letter: 'א', value: 1 }, { letter: 'ב', value: 2 }],
      words: [{ word: 'אב', value: 3 }],
      total: 3,
    });
  });

  it('uses the method for the total', () => {
    expect(breakdown('אב', 'kolel').total).toBe(4);
    expect(breakdown('אב', 'perati').letters).toEqual([{ letter: 'א', value: 1 }, { letter: 'ב', value: 4 }]);
  });
});
