import { describe, expect, it } from 'vitest';
import { BOOKS, formatRef, parseDaf, parsePassage, parseRef } from './refs';
import { InputError } from './text';

describe('BOOKS', () => {
  it('lists the 39 books in Tanach order', () => {
    expect(BOOKS.length).toBe(39);
    expect(BOOKS[0].slug).toBe('genesis');
    expect(BOOKS[4].slug).toBe('deuteronomy');
    expect(BOOKS[5].section).toBe('neviim');
    expect(BOOKS[38].slug).toBe('ii-chronicles');
    expect(BOOKS[38].section).toBe('ksuvim');
    expect(BOOKS.filter((b) => b.section === 'torah').length).toBe(5);
    expect(BOOKS.filter((b) => b.section === 'neviim').length).toBe(21);
    expect(BOOKS.filter((b) => b.section === 'ksuvim').length).toBe(13);
  });
});

describe('parseRef and formatRef', () => {
  it('reads the reference forms from the task', () => {
    expect(parseRef('Genesis 1:1')).toEqual({ book: 'genesis', chapter: 1, verse: 1 });
    expect(parseRef('Bereishis 1:1')).toEqual({ book: 'genesis', chapter: 1, verse: 1 });
    expect(parseRef('בראשית א:א')).toEqual({ book: 'genesis', chapter: 1, verse: 1 });
    expect(parseRef('בראשית א, א')).toEqual({ book: 'genesis', chapter: 1, verse: 1 });
    expect(parseRef('תהלים קיט:קה')).toEqual({ book: 'psalms', chapter: 119, verse: 105 });
  });

  it('reads numbered books in English and Hebrew', () => {
    expect(parseRef('1 Samuel 3:4')).toEqual({ book: 'i-samuel', chapter: 3, verse: 4 });
    expect(parseRef('Shmuel I 3:4')).toEqual({ book: 'i-samuel', chapter: 3, verse: 4 });
    expect(parseRef('שמואל א ג:ד')).toEqual({ book: 'i-samuel', chapter: 3, verse: 4 });
  });

  it('formats in English and Hebrew', () => {
    expect(formatRef('genesis', 1, 1)).toEqual({ en: 'Genesis 1:1', he: 'בראשית א:א' });
  });

  it('rejects unknown input with a hint', () => {
    try {
      parseRef('Notabook 1:1');
      throw new Error('expected error');
    } catch (e) {
      expect(e).toBeInstanceOf(InputError);
      expect((e as InputError).code).toBe('bad_reference');
      expect((e as InputError).hint.length).toBeGreaterThan(0);
    }
  });
});

describe('parseDaf', () => {
  it('reads the daf forms from the task', () => {
    expect(parseDaf('Temurah 4')).toEqual({ tractate: 'temurah', daf: 4, amud: null });
    expect(parseDaf('Berachos 2a')).toEqual({ tractate: 'berakhot', daf: 2, amud: 'a' });
    expect(parseDaf('תמורה ד')).toEqual({ tractate: 'temurah', daf: 4, amud: null });
    expect(parseDaf('ברכות ב ע"א')).toEqual({ tractate: 'berakhot', daf: 2, amud: 'a' });
    expect(parseDaf('ברכות ב.')).toEqual({ tractate: 'berakhot', daf: 2, amud: null });
    expect(parseDaf('ברכות ב:')).toEqual({ tractate: 'berakhot', daf: 2, amud: null });
  });

  it('rejects unknown tractates', () => {
    expect(() => parseDaf('Nothing 4')).toThrowError(expect.objectContaining({ code: 'bad_reference' }));
  });
});

describe('parsePassage', () => {
  it('reads a range and a whole chapter', () => {
    expect(parsePassage('Genesis 1:1-5')).toEqual({ book: 'genesis', chapter: 1, from: 1, to: 5 });
    expect(parsePassage('Psalms 23')).toEqual({ book: 'psalms', chapter: 23, from: null, to: null });
    expect(parsePassage('תהילים כג')).toEqual({ book: 'psalms', chapter: 23, from: null, to: null });
  });

  it('leaves a single verse to parseRef', () => {
    expect(parsePassage('Genesis 1:1')).toBeNull();
    expect(parsePassage('Genesis 1.1')).toBeNull();
    expect(parsePassage('nonsense')).toBeNull();
  });

  it('refuses a backwards or cross-chapter range', () => {
    expect(() => parsePassage('Genesis 1:5-1')).toThrow(InputError);
    expect(() => parsePassage('Genesis 1:1-2:3')).toThrow(InputError);
  });
});
