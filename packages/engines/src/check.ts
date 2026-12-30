import { InputError, METHODS, type IndexStore, type MethodId } from '@parperaos/core';
import type { Check } from './types';
import { assumedField, englishReader } from './assumed';
import { parseSide, sideLetters, sideWords, splitEquation, termsOf, unitValue, type Term } from './equation';
import { evaluate, type Node } from './expression';
import { rarityOf, type Ctx } from './shared';

export interface CheckInput {
  claim: string;
}

function reportTerms(terms: Term[]): { text: string; value: number; factor: number }[] {
  return terms.map((t) => ({
    text: t.text ?? String(t.number),
    value: unitValue(t, 'standard'),
    factor: t.factor,
  }));
}

/** Null when a division does not come out exactly under this method. */
function valueUnder(side: Node, method: MethodId): number | null {
  try {
    return evaluate(side, method, 'bad_claim');
  } catch (error) {
    if (error instanceof InputError) return null;
    throw error;
  }
}

export async function check(store: IndexStore, input: CheckInput, ctx: Ctx): Promise<Check> {
  void ctx;
  const [leftExpr, rightExpr] = splitEquation(input.claim, 'bad_claim');
  const { english, assumed } = englishReader();
  const left = parseSide(leftExpr, false, 'bad_claim', english);
  const right = parseSide(rightExpr, false, 'bad_claim', english);

  const leftStandard = evaluate(left, 'standard', 'bad_claim');
  const rightStandard = evaluate(right, 'standard', 'bad_claim');
  const leftTerms = termsOf(left);
  const rightTerms = termsOf(right);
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
      const l = valueUnder(left, id);
      if (l !== null && l === valueUnder(right, id)) {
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
      leftStandard + sideLetters(leftTerms) === rightStandard ||
      rightStandard + sideLetters(rightTerms) === leftStandard;
    methodsTried++;
    if (letterGap && !worksWith.some((w) => w.method === 'im_haosiyos')) {
      worksWith.push({
        method: 'im_haosiyos',
        en: 'Im haosiyos (with the letters counted)',
        note: 'The gap equals the number of letters on one side.',
      });
    }
    const wordGap =
      leftStandard + sideWords(leftTerms) === rightStandard ||
      rightStandard + sideWords(rightTerms) === leftStandard;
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
      { expression: leftExpr, value: leftStandard, terms: reportTerms(leftTerms) },
      { expression: rightExpr, value: rightStandard, terms: reportTerms(rightTerms) },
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
