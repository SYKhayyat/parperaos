import { METHODS, type IndexStore, type MethodId } from '@parperaos/core';
import type { Assumed, Check } from './types';
import { assumedField, readEnglish } from './assumed';
import { parseSide, sideLetters, sideValue, sideWords, splitEquation, termValue, type Term } from './equation';
import { rarityOf, type Ctx } from './shared';

export interface CheckInput {
  claim: string;
}

function reportTerms(terms: Term[]): { text: string; value: number; factor: number }[] {
  return terms.map((t) => ({
    text: t.text ?? String(t.number),
    value: t.unknown ? 0 : termValue({ ...t, sign: 1, factor: 1 }, 'standard'),
    factor: t.factor,
  }));
}

export async function check(store: IndexStore, input: CheckInput, ctx: Ctx): Promise<Check> {
  void ctx;
  const [leftExpr, rightExpr] = splitEquation(input.claim, 'bad_claim');
  const assumed: Assumed[] = [];
  const english = (raw: string): string | null => {
    const read = readEnglish(raw);
    if (!read) return null;
    assumed.push(read);
    return read.used;
  };
  const left = parseSide(leftExpr, false, 'bad_claim', english);
  const right = parseSide(rightExpr, false, 'bad_claim', english);

  const leftStandard = sideValue(left, 'standard');
  const rightStandard = sideValue(right, 'standard');
  const difference = Math.abs(leftStandard - rightStandard);
  const correct = leftStandard === rightStandard;

  const worksWith: Check['worksWith'] = [];
  let methodsTried = 1;

  if (correct) {
    worksWith.push({
      method: 'standard',
      en: METHODS.standard.en,
      note: 'The two sides are equal in standard gematria.',
    });
  } else {
    const ids = Object.keys(METHODS) as MethodId[];
    for (const id of ids) {
      if (id === 'standard') continue;
      methodsTried++;
      const l = sideValue(left, id);
      const r = sideValue(right, id);
      if (l === r) {
        worksWith.push({
          method: id,
          en: METHODS[id].en,
          note: `Both sides equal ${l} under ${METHODS[id].en}.`,
        });
      }
    }
    if (difference === 1) {
      methodsTried++;
      if (!worksWith.some((w) => w.method === 'kolel')) {
        worksWith.push({
          method: 'im_hakolel',
          en: 'Im hakolel (off by one)',
          note: 'The sides differ by exactly one; im hakolel counts the word itself and adds one.',
        });
      }
    }
    const letterGap =
      leftStandard + sideLetters(left) === rightStandard ||
      rightStandard + sideLetters(right) === leftStandard;
    methodsTried++;
    if (letterGap && !worksWith.some((w) => w.method === 'im_haosiyos')) {
      worksWith.push({
        method: 'im_haosiyos',
        en: 'Im haosiyos (with the letters counted)',
        note: 'The gap equals the number of letters on one side.',
      });
    }
    const wordGap =
      leftStandard + sideWords(left) === rightStandard ||
      rightStandard + sideWords(right) === leftStandard;
    methodsTried++;
    if (wordGap && !worksWith.some((w) => w.method === 'im_hateivos')) {
      worksWith.push({
        method: 'im_hateivos',
        en: 'Im hateivos (with the words counted)',
        note: 'The gap equals the number of words on one side.',
      });
    }
  }

  let verdict: string;
  if (correct) {
    verdict = 'The claim is correct in standard gematria.';
  } else if (worksWith.length > 0) {
    const names = worksWith.map((w) => w.en).join(', ');
    verdict = `The claim is not correct in standard gematria. It works only with ${names}, among ${methodsTried} methods tried: the more methods one tries, the less a match means.`;
  } else {
    verdict = `The claim is not correct under any of the ${methodsTried} methods tried; the sides differ by ${difference} in standard gematria. The more methods one tries, the less a match means.`;
  }

  return {
    claim: input.claim,
    sides: [
      { expression: leftExpr, value: leftStandard, terms: reportTerms(left) },
      { expression: rightExpr, value: rightStandard, terms: reportTerms(right) },
    ],
    correct,
    difference,
    worksWith,
    methodsTried,
    rarity: await rarityOf(store, leftStandard),
    verdict,
    ...assumedField(assumed),
  };
}
