import { FINAL_TO_REGULAR, LETTER_VALUES, normalize } from './text';

export type MethodId =
  | 'standard' | 'gadol' | 'katan' | 'siduri' | 'kolel' | 'im_haosiyos'
  | 'milui' | 'atbash' | 'albam' | 'boneh' | 'perati';

export interface Method {
  id: MethodId;
  he: string;
  en: string;
  describe: string;
  value(text: string): number;
  letterValue?(ch: string): number;
}

const ALPHABET = 'אבגדהוזחטיכלמנסעפצקרשת';

function stripSpaces(text: string): string {
  return normalize(text).replace(/ /g, '');
}

function standard(ch: string): number {
  return LETTER_VALUES[ch] ?? 0;
}

const GADOL_FINALS: Record<string, number> = { ך: 500, ם: 600, ן: 700, ף: 800, ץ: 900 };

function katanLetter(ch: string): number {
  const v = standard(ch);
  return Number(String(v).replace(/0+$/, ''));
}

function siduriLetter(ch: string): number {
  const regular = FINAL_TO_REGULAR[ch] ?? ch;
  return ALPHABET.indexOf(regular) + 1;
}

const ATBASH: Record<string, string> = {};
for (let i = 0; i < ALPHABET.length; i++) ATBASH[ALPHABET[i]] = ALPHABET[ALPHABET.length - 1 - i];

const ALBAM: Record<string, string> = {};
for (let i = 0; i < 11; i++) {
  ALBAM[ALPHABET[i]] = ALPHABET[i + 11];
  ALBAM[ALPHABET[i + 11]] = ALPHABET[i];
}

const MILUI_SPELLING: Record<string, string> = {
  א: 'אלף', ב: 'בית', ג: 'גימל', ד: 'דלת', ה: 'הי', ו: 'וו', ז: 'זין',
  ח: 'חית', ט: 'טית', י: 'יוד', כ: 'כף', ל: 'למד', מ: 'מם', נ: 'נון',
  ס: 'סמך', ע: 'עין', פ: 'פא', צ: 'צדי', ק: 'קוף', ר: 'ריש', ש: 'שין', ת: 'תיו',
};

function regular(ch: string): string {
  return FINAL_TO_REGULAR[ch] ?? ch;
}

function miluiLetter(ch: string): number {
  const spelled = MILUI_SPELLING[regular(ch)];
  let sum = 0;
  for (const c of spelled) sum += standard(c);
  return sum;
}

function atbashLetter(ch: string): number {
  return standard(ATBASH[regular(ch)]);
}

function albamLetter(ch: string): number {
  return standard(ALBAM[regular(ch)]);
}

function sumLetters(text: string, fn: (ch: string) => number): number {
  let sum = 0;
  for (const ch of stripSpaces(text)) sum += fn(ch);
  return sum;
}

export const METHODS: Record<MethodId, Method> = {
  standard: {
    id: 'standard', he: 'רגיל', en: 'Standard',
    describe: 'Standard gematria: א=1 through ת=400; final letters count as their regular form.',
    value: (t) => sumLetters(t, standard),
    letterValue: standard,
  },
  gadol: {
    id: 'gadol', he: 'גדול', en: 'Gadol',
    describe: 'Final letters take the extended values ך=500 ם=600 ן=700 ף=800 ץ=900.',
    value: (t) => sumLetters(t, (ch) => GADOL_FINALS[ch] ?? standard(ch)),
    letterValue: (ch) => GADOL_FINALS[ch] ?? standard(ch),
  },
  katan: {
    id: 'katan', he: 'קטן', en: 'Katan',
    describe: 'Standard values with the zeros dropped: י=1, ק=1, ת=4.',
    value: (t) => sumLetters(t, katanLetter),
    letterValue: katanLetter,
  },
  siduri: {
    id: 'siduri', he: 'סידורי', en: 'Siduri',
    describe: 'Ordinal values: the 22 letters numbered 1 through 22 in order.',
    value: (t) => sumLetters(t, siduriLetter),
    letterValue: siduriLetter,
  },
  kolel: {
    id: 'kolel', he: 'כולל', en: 'Kolel',
    describe: 'Standard gematria plus one for the word itself.',
    value: (t) => sumLetters(t, standard) + 1,
  },
  im_haosiyos: {
    id: 'im_haosiyos', he: 'עם האותיות', en: 'Im HaOsiyos',
    describe: 'Standard gematria plus the number of letters.',
    value: (t) => {
      const ls = [...stripSpaces(t)];
      return ls.reduce((s, ch) => s + standard(ch), 0) + ls.length;
    },
  },
  milui: {
    id: 'milui', he: 'מילוי', en: 'Milui',
    describe: 'Each letter is spelled out and the spelling counted: אלף בית גימל דלת הי וו זין חית טית יוד כף למד מם נון סמך עין פא צדי קוף ריש שין תיו. הי and וו have other spellings (הא, ואו) used by some.',
    value: (t) => sumLetters(t, miluiLetter),
    letterValue: miluiLetter,
  },
  atbash: {
    id: 'atbash', he: 'אתבש', en: 'Atbash',
    describe: 'Letters swapped from the two ends of the alphabet (א↔ת, ב↔ש), then counted as standard.',
    value: (t) => sumLetters(t, atbashLetter),
    letterValue: atbashLetter,
  },
  albam: {
    id: 'albam', he: 'אלבם', en: 'Albam',
    describe: 'Letters swapped in halves of the alphabet (א↔ל, ב↔מ), then counted as standard.',
    value: (t) => sumLetters(t, albamLetter),
    letterValue: albamLetter,
  },
  boneh: {
    id: 'boneh', he: 'בונה', en: 'Boneh',
    describe: 'Running totals summed over the letters of the whole phrase: אב = 1 + (1+2) = 4.',
    value: (t) => {
      let running = 0;
      let total = 0;
      for (const ch of stripSpaces(t)) {
        running += standard(ch);
        total += running;
      }
      return total;
    },
  },
  perati: {
    id: 'perati', he: 'פרטי', en: 'Perati',
    describe: 'The standard value of each letter squared, then summed.',
    value: (t) => sumLetters(t, (ch) => standard(ch) ** 2),
    letterValue: (ch) => standard(ch) ** 2,
  },
};

export function valueOf(text: string, method: MethodId = 'standard'): number {
  const m = METHODS[method];
  if (!m) throw new Error(`Unknown method: ${method}`);
  return m.value(text);
}

export function breakdown(text: string, method: MethodId = 'standard'): {
  letters: { letter: string; value: number }[];
  words: { word: string; value: number }[];
  total: number;
} {
  const m = METHODS[method];
  if (!m) throw new Error(`Unknown method: ${method}`);
  const letterFn = m.letterValue ?? standard;
  const normalized = normalize(text);
  const letterRows = [...normalized.replace(/ /g, '')].map((letter) => ({ letter, value: letterFn(letter) }));
  const wordRows = normalized ? normalized.split(' ').map((word) => ({ word, value: m.value(word) })) : [];
  return { letters: letterRows, words: wordRows, total: m.value(text) };
}
