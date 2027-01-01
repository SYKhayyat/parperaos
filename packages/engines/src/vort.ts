import { parseRef, plainText, type IndexStore } from '@parperaos/core';
import type { Match, Simcha, Vort, VortLink } from './types';
import { sameText, sourceOf } from './shared';

export interface VortInput {
  names: Simcha['names'];
  sum: number;
  date: string | null;
  parsha: Simcha['parsha'];
  occasion: string;
  age?: number;
  parshaMatches: Simcha['parshaMatches'];
  tanachMatches: Match[];
  pesukim: Simcha['pesukim'];
  daf: Simcha['daf'];
  dafMatches: Simcha['dafMatches'];
  tehillim: Simcha['tehillim'];
}

interface Branch {
  link: VortLink;
  idea: string;
  connection: string;
  takeaway: string;
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function isMulti(forName: string): boolean {
  return forName.includes(' + ');
}

function namePhrase(forName: string): string {
  return isMulti(forName) ? `the names ${joinNames(forName.split(' + '))}` : `the name ${forName}`;
}

function verb(forName: string, one: string, many: string): string {
  return isMulti(forName) ? many : one;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function quote(s: string): string {
  const trimmed = s.trim();
  return `“${trimmed}”`;
}

function withEnglish(english?: string): string {
  if (!english || english.trim() === '') return '';
  const trimmed = english.trim();
  const end = /[.!?;:'"”’]$/.test(trimmed) ? '' : '.';
  return ` In English: ${quote(trimmed)}${end}`;
}

function isSelf(text: string, names: Simcha['names']): boolean {
  return names.some((n) => sameText(n.text, text));
}

function ownerFor(names: Simcha['names'], value: number): string {
  const hit = names.find((n) => n.value === value);
  if (hit) return hit.text;
  return names.map((n) => n.text).join(' + ');
}

function sourceOfWhere(where: string): Match['source'] | undefined {
  try {
    const ref = parseRef(where);
    return sourceOf(ref.book, ref.chapter, ref.verse);
  } catch {
    return undefined;
  }
}

async function verseText(store: IndexStore, source: Match['source'] | undefined, fallback: string): Promise<string> {
  if (!source) return fallback;
  const row = await store.verse(source.book, source.chapter, source.verse);
  return row?.text ?? fallback;
}

async function fromParsha(store: IndexStore, input: VortInput): Promise<Branch | null> {
  for (const group of input.parshaMatches) {
    const match = group.matches.find((m) => !isSelf(m.text, input.names));
    if (!match) continue;
    const source = sourceOfWhere(match.where);
    const pasuk = await verseText(store, source, match.text);
    const link: VortLink = {
      for: group.for,
      text: match.text,
      value: match.value,
      kind: 'parsha',
      where: match.where,
      ...(source ? { source } : {}),
      pasuk,
      ...(match.english ? { english: match.english } : {}),
    };
    const parsha = input.parsha ? `${input.parsha.en} (${input.parsha.he})` : null;
    const idea = parsha
      ? `The parsha ${parsha} has a phrase worth ${match.value} — the same as ${group.for}.`
      : `There is a phrase worth ${match.value} — the same as ${group.for}.`;
    const place = parsha ? `in the parsha ${parsha}, ${match.where}` : `in ${match.where}`;
    const connection = `${group.for} is worth ${match.value}. The same number is ${match.text} (${match.value}), ${place}: ${quote(pasuk)}.${withEnglish(match.english)} Read the pasuk with the name in mind — that is the vort.`;
    const takeaway = `A thought to carry: ${group.for} and ${match.text} are tied together by ${match.value}.`;
    return { link, idea, connection, takeaway };
  }
  return null;
}

async function fromTanach(store: IndexStore, input: VortInput): Promise<Branch | null> {
  const matches = input.tanachMatches.filter((m) => !isSelf(m.text, input.names));
  if (matches.length === 0) return null;
  const foldedNames = input.names.map((n) => plainText(n.text));
  const pick =
    matches.find((m) => foldedNames.some((name) => plainText(m.text).includes(name))) ??
    matches.find((m) => m.isUnit) ??
    matches[0];
  const forName = ownerFor(input.names, pick.value);
  const pasuk = await verseText(store, pick.source, pick.text);
  const link: VortLink = {
    for: forName,
    text: pick.text,
    value: pick.value,
    kind: 'tanach',
    where: pick.source.en,
    source: pick.source,
    pasuk,
    ...(pick.english ? { english: pick.english } : {}),
  };
  const display = cap(namePhrase(forName));
  const adds = verb(forName, 'adds up', 'add up');
  const idea = `${display} ${adds} to ${pick.value}, and so does a phrase in ${pick.source.en}.`;
  const connection = `${display} ${adds} to ${pick.value}. The same number is ${pick.text} (${pick.value}), in ${pick.source.en}: ${quote(pasuk)}.${withEnglish(pick.english)} Read the pasuk with the name in mind — that is the vort.`;
  const takeaway = `A thought to carry: ${namePhrase(forName)} and ${pick.text} are tied together by ${pick.value}.`;
  return { link, idea, connection, takeaway };
}

function fromNamePasuk(input: VortInput, onlyContainingName: boolean): Branch | null {
  for (const np of input.pesukim) {
    const verse = onlyContainingName ? np.verses.find((v) => v.containsName) : np.verses[0];
    if (!verse) continue;
    const name = np.name;
    const value = input.names.find((n) => sameText(n.text, name))?.value ?? input.names[0]?.value ?? 0;
    const link: VortLink = {
      for: name,
      text: name,
      value,
      kind: 'name-pasuk',
      where: verse.source.en,
      source: verse.source,
      pasuk: verse.text,
      ...(verse.english ? { english: verse.english } : {}),
    };
    const display = cap(namePhrase(name));
    const idea = `${display} starts with ${np.first} and ends with ${np.last} — and so does a pasuk in ${verse.source.en}.`;
    const connection = `${name} starts with ${np.first} and ends with ${np.last}. The pasuk in ${verse.source.en} starts with the same letter and ends with the same letter: ${quote(verse.text)}.${withEnglish(verse.english)} The name is wrapped in the pasuk from its first letter to its last.`;
    const takeaway = `A thought to carry: the name ${name} is held between the first and last letters of a pasuk.`;
    return { link, idea, connection, takeaway };
  }
  return null;
}

function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  const last = n % 10;
  return `${n}${last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th'}`;
}

function occasionLabel(occasion: string, age?: number): string {
  if (occasion === 'birthday') return age !== undefined ? `a ${ordinal(age)} birthday` : 'a birthday';
  if (occasion === 'bar-mitzvah') return 'a bar mitzvah';
  if (occasion === 'bas-mitzvah') return 'a bas mitzvah';
  return 'this occasion';
}

function fromTehillim(input: VortInput): Branch | null {
  const tehillim = input.tehillim;
  if (!tehillim) return null;
  const forName = input.names.length > 1 ? input.names.map((n) => n.text).join(' + ') : input.names[0]?.text ?? '';
  const source = sourceOf('psalms', tehillim.kapitel, 1);
  const link: VortLink = {
    for: forName,
    text: tehillim.firstVerse,
    value: tehillim.kapitel,
    kind: 'tehillim',
    where: source.en,
    source,
    pasuk: tehillim.firstVerse,
    ...(tehillim.firstVerseEnglish ? { english: tehillim.firstVerseEnglish } : {}),
  };
  const occasion = occasionLabel(input.occasion, input.age);
  const idea = `The kapitel of Tehillim for ${occasion} is ${tehillim.kapitel}.`;
  const connection = `The kapitel of Tehillim for ${occasion} is ${tehillim.kapitel}. It opens: ${quote(tehillim.firstVerse)}.${withEnglish(tehillim.firstVerseEnglish)} One chapter for the year ahead, and a verse to carry into it.`;
  const takeaway = `A thought to carry: kapitel ${tehillim.kapitel} of Tehillim goes with this year.`;
  return { link, idea, connection, takeaway };
}

function fromDaf(input: VortInput): Branch | null {
  const match = input.dafMatches.find((m) => !isSelf(m.text, input.names));
  if (!match) return null;
  const forName = ownerFor(input.names, match.value);
  const link: VortLink = {
    for: forName,
    text: match.text,
    value: match.value,
    kind: 'daf',
    where: match.where,
    ...(match.english ? { english: match.english } : {}),
  };
  const display = cap(namePhrase(forName));
  const verbTo = verb(forName, 'is worth', 'are worth');
  const idea = `${display} ${verbTo} ${match.value}, and that number turns up on ${match.where}: ${match.text}.`;
  const connection = `${display} ${verbTo} ${match.value}. The same number appears on ${match.where}, as ${match.text}.${withEnglish(match.english)} Read the daf with the name in mind — that is the vort.`;
  const takeaway = `A thought from ${match.where} to carry along.`;
  return { link, idea, connection, takeaway };
}

function followUpsFor(input: VortInput, kind: VortLink['kind']): string[] {
  const otherMatches =
    input.parshaMatches.reduce((n, g) => n + g.matches.filter((m) => !isSelf(m.text, input.names)).length, 0) +
    input.tanachMatches.filter((m) => !isSelf(m.text, input.names)).length;
  const out: string[] = [];
  if (otherMatches > 1 || (otherMatches > 0 && kind !== 'parsha' && kind !== 'tanach')) {
    out.push('Show the other matches');
  }
  if (kind !== 'name-pasuk' && input.pesukim.some((p) => p.verses.length > 0)) {
    out.push('Show the pasuk for the name');
  }
  if (kind !== 'tehillim' && input.tehillim) {
    out.push('Show the kapitel of Tehillim for the occasion');
  }
  if (kind !== 'daf' && input.dafMatches.some((m) => !isSelf(m.text, input.names))) {
    out.push("See what else is on the daf");
  }
  if (out.length === 0) out.push('Show the full material for the simcha');
  return out.slice(0, 3);
}

export async function buildVort(store: IndexStore, input: VortInput): Promise<Vort | null> {
  const branch =
    (await fromParsha(store, input)) ??
    (await fromTanach(store, input)) ??
    fromNamePasuk(input, true) ??
    ((input.occasion === 'birthday' || input.occasion === 'bar-mitzvah' || input.occasion === 'bas-mitzvah')
      ? fromTehillim(input)
      : null) ??
    fromDaf(input) ??
    fromNamePasuk(input, false) ??
    fromTehillim(input);
  if (!branch) return null;
  return {
    idea: branch.idea,
    link: branch.link,
    connection: branch.connection,
    takeaway: branch.takeaway,
    followUps: followUpsFor(input, branch.link.kind),
  };
}
