import type {
  Acrostic,
  BaalHaturim,
  Breakdown,
  Check,
  Combine,
  Connect,
  Daf,
  ExplorePassage,
  ExploreVerse,
  Lookup,
  Match,
  NamePasuk,
  NumberProfile,
  PageMatch,
  Phrase,
  Rarity,
  Simcha,
  Skips,
  Solve,
  Today,
} from '@parperaos/engines';

export interface AssumedItem {
  typed: string;
  used: string;
  value: number;
  from: 'name_list' | 'transliteration';
  others: { hebrew: string; value: number }[];
}

// The assumed spelling and the other spellings go first, before the answer they shape.
export function assumedLines(assumed?: readonly AssumedItem[]): string[] {
  if (!assumed || assumed.length === 0) return [];
  const lines: string[] = [];
  for (const item of assumed) {
    const guess = item.from === 'transliteration' ? ' — guessed by transliteration, check it' : '';
    lines.push(`Read "${item.typed}" as ${item.used} (${item.value})${guess}.`);
    if (item.others.length > 0) {
      lines.push(`Other spellings of "${item.typed}": ${item.others.map((o) => `${o.hebrew} (${o.value})`).join(', ')}.`);
    }
  }
  return lines;
}

function source(source: { en: string; he: string }): string {
  return `${source.en} (${source.he})`;
}

function count(n: number, singular: string, plural = `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

function englishLine(english?: string): string[] {
  return english ? [`  ${english}`] : [];
}

export function matchLine(m: Match): string {
  const notes: string[] = [];
  if (m.difference !== undefined) notes.push(m.difference === 0 ? 'exact' : `${m.difference > 0 ? '+' : ''}${m.difference} from the value asked`);
  if (m.kind === 'sequence') notes.push(count(m.words, 'word'));
  if (!m.isUnit) notes.push('cut mid-thought');
  if (m.occurrences > 1) notes.push(`${m.occurrences} times`);
  if (m.reading === 'kri') notes.push('kri');
  const line = `• ${m.text} = ${m.value} — ${source(m.source)}${notes.length ? ` [${notes.join('; ')}]` : ''}`;
  return [line, ...englishLine(m.english)].join('\n');
}

function rarityLine(r: Rarity, subject = ''): string {
  return `Rarity${subject ? ` of ${subject}` : ''}: ${r.label} — ${r.note}`;
}

function pageMatchLine(p: PageMatch): string {
  const notes: string[] = [];
  if (p.words > 1) notes.push(count(p.words, 'word'));
  if (!p.isUnit) notes.push('cut mid-thought');
  const line = `• ${p.text} = ${p.value} — ${p.where}${notes.length ? ` [${notes.join('; ')}]` : ''}`;
  return [line, ...englishLine(p.english)].join('\n');
}

function noteLines(notes: string[]): string[] {
  return notes.map((note) => `Note: ${note}`);
}

function matchesBlock(matches: Match[], empty = 'No matches.'): string[] {
  return matches.length ? matches.map(matchLine) : [empty];
}

function nearestBlock(nearest: Match[] | undefined): string[] {
  return nearest ? ['Nearest values with matches:', ...nearest.map(matchLine)] : [];
}

function pageMatchesBlock(matches: PageMatch[], empty = 'No matches.'): string[] {
  return matches.length ? matches.map(pageMatchLine) : [empty];
}

function pesukimBlock(pesukim: NamePasuk[]): string[] {
  return pesukim.map((p) => {
    const verb = p.count === 1 ? 'begins' : 'begin';
    const head = `${p.name}: ${count(p.count, 'pasuk', 'pesukim')} ${verb} with ${p.first} and ${p.count === 1 ? 'ends' : 'end'} with ${p.last}`;
    const lines = p.verses.map((v) =>
      [
        `• ${v.text} — ${source(v.source)}${v.containsName ? ' [contains the name]' : ''}`,
        ...englishLine(v.english),
      ].join('\n'),
    );
    const shown = lines.length ? lines : ['No pesukim.'];
    const cut = p.verses.length < p.count ? [`Showing ${p.verses.length} of ${p.count}.`] : [];
    return [head, ...shown, ...cut, ...noteLines(p.notes)].join('\n');
  });
}

function lookupFilters(filters: Record<string, string | number>): string | null {
  const parts = Object.entries(filters)
    .filter(([name]) => name !== 'method' && name !== 'limit' && name !== 'within')
    .map(([name, value]) => `${name} ${value}`);
  return parts.length ? `Filters: ${parts.join(', ')}` : null;
}

/** Says which part of a longer list this is; nothing when the whole list is shown. */
function pageLine(page: { total: number; offset: number }, shown: number): string[] {
  if (shown === 0 || shown >= page.total) return [];
  const last = page.offset + shown;
  return [`Showing ${page.offset + 1}-${last} of ${page.total}${last < page.total ? '; raise offset for more' : ''}.`];
}

function numberLine({ hebrew, year, factors }: NumberProfile, value: number): string {
  const parts = [hebrew];
  if (year) parts.push(`as a year ${year.hebrew} (${year.civil})`);
  if (factors.length > 0) parts.push(factors.map(([a, b]) => `${a} × ${b}`).join(', '));
  else if (value > 1) parts.push('prime');
  return `Number: ${parts.join(' · ')}`;
}

export function renderLookup(l: Lookup): string {
  const lines: string[] = [];
  lines.push(...assumedLines(l.assumed));
  lines.push(`${l.query} → ${l.value}${l.text ? ` (${l.text})` : ''} · method ${l.method} · ${count(l.total, 'match', 'matches')}`);
  if (l.expression) {
    const terms = l.expression.terms.map((t) => `${t.text} = ${t.value}`).join(', ');
    lines.push(`Arithmetic: ${l.expression.text} = ${l.expression.result} (terms: ${terms})`);
  }
  lines.push(numberLine(l.number, l.value));
  const filters = lookupFilters(l.filters);
  if (filters) lines.push(filters);
  if (l.rarity) lines.push(rarityLine(l.rarity));
  if (l.appearsInTanach) {
    const note = l.method === 'standard' ? '' : ` (standard gematria, not ${l.method})`;
    lines.push(`Appears in Tanach${note}: ${matchLine(l.appearsInTanach)}`);
  }
  lines.push(...matchesBlock(l.matches));
  lines.push(...pageLine(l, l.matches.length));
  lines.push(...nearestBlock(l.nearest));
  lines.push(...noteLines(l.notes));
  return lines.join('\n');
}

export function renderBreakdown(b: Breakdown): string {
  const lines: string[] = [];
  lines.push(...assumedLines(b.assumed));
  lines.push(`${b.text} — ${count(b.letterCount, 'letter')}, ${count(b.wordCount, 'word')}`);
  lines.push(`Standard total: ${b.standard.total}`);
  lines.push(`Letters: ${b.standard.letters.map((l) => `${l.letter}(${l.value})`).join(' ')}`);
  lines.push(`Words: ${b.standard.words.map((w) => `${w.word}(${w.value})`).join(' ')}`);
  lines.push('Methods:');
  for (const m of b.methods) {
    lines.push(`• ${m.en} (${m.he}, ${m.id}) = ${m.value} — ${m.describe}`);
  }
  return lines.join('\n');
}

export function renderCheck(c: Check): string {
  const lines: string[] = [];
  lines.push(...assumedLines(c.assumed));
  lines.push(`Claim: ${c.claim}`);
  for (const side of c.sides) {
    const terms = side.terms
      .map((t) => `${t.factor === 1 ? '' : `${t.factor} * `}${t.text} = ${t.value}`)
      .join(', ');
    lines.push(`• ${side.expression} = ${side.value}${terms ? ` (${terms})` : ''}`);
  }
  lines.push(c.correct ? 'Correct.' : `Not correct — off by ${c.difference}.`);
  lines.push(`Verdict: ${c.verdict}`);
  if (c.worksWith.length) {
    lines.push(`Works with: ${c.worksWith.map((w) => `${w.en} (${w.method}) — ${w.note}`).join('; ')}`);
  } else {
    lines.push('Works with no method tried.');
  }
  lines.push(`Methods tried: ${c.methodsTried}`);
  lines.push(rarityLine(c.rarity, `the left side (${c.sides[0].value})`));
  return lines.join('\n');
}

export function renderSolve(s: Solve): string {
  const lines: string[] = [];
  lines.push(`${s.equation} → the gap is worth ${s.unknownValue}`);
  lines.push(...matchesBlock(s.matches));
  lines.push(...pageLine(s, s.matches.length));
  lines.push(...nearestBlock(s.nearest));
  lines.push(...noteLines(s.notes));
  return lines.join('\n');
}

export function renderConnect(c: Connect): string {
  const lines: string[] = [];
  lines.push(...assumedLines(c.assumed));
  lines.push(`Names: ${c.names.map((n) => `${n.text} = ${n.value}`).join(', ')}`);
  lines.push(`Sum: ${c.sum}${c.difference !== null ? ` · difference between the first two: ${c.difference}` : ''} · same value: ${c.sameValue ? 'yes' : 'no'}`);
  if (c.sharedByMethod.length) {
    lines.push(`Meet in: ${c.sharedByMethod.map((m) => `${m.method} (${m.value})`).join(', ')}`);
  }
  lines.push('Matches for the sum:');
  lines.push(...matchesBlock(c.sumMatches));
  for (const bridge of c.bridges) {
    lines.push(`Gap between ${bridge.from} and ${bridge.to}: ${bridge.gap}`);
    lines.push(...matchesBlock(bridge.matches));
  }
  lines.push(...noteLines(c.notes));
  return lines.join('\n');
}

export function renderCombine(c: Combine): string {
  const lines: string[] = [...assumedLines(c.assumed)];
  lines.push(`Names: ${c.names.map((n) => `${n.text} = ${n.value}`).join(', ')} · in ${c.place.en}`);
  for (const r of c.results) {
    lines.push(`• ${r.expression} = ${r.arithmetic} = ${r.value}`);
    lines.push(`  ${r.kind === 'verse' ? 'the whole pasuk' : r.text} — ${source(r.source)}${r.isUnit ? '' : ' [cut mid-thought]'}`);
    lines.push(`  ${r.pasuk}`);
    lines.push(...englishLine(r.english));
  }
  if (c.totalFound > c.results.length) lines.push(`Showing ${c.results.length} of ${c.totalFound} values that match.`);
  lines.push(...noteLines(c.notes));
  return lines.join('\n');
}

export function renderNamePasuk(n: NamePasuk): string {
  return [...assumedLines(n.assumed), ...pesukimBlock([n])].join('\n');
}

export function renderAcrostic(a: Acrostic): string {
  const lines: string[] = [];
  lines.push(...assumedLines(a.assumed));
  lines.push(`${a.letters} — ${a.end === 'first' ? 'first' : 'last'} letters of each word`);
  if (a.verses.length === 0) {
    lines.push('No pesukim.');
  } else {
    for (const v of a.verses) {
      lines.push(`• ${v.text} — ${v.phrase} — ${source(v.source)}`);
      lines.push(...englishLine(v.english));
    }
  }
  lines.push(...noteLines(a.notes));
  return lines.join('\n');
}

export function renderPhrase(p: Phrase): string {
  const lines = [...assumedLines(p.assumed), `${p.phrase}: ${count(p.occurrences, 'time')} in ${count(p.total, 'pasuk', 'pesukim')}`];
  for (const v of p.verses) {
    const notes = [v.times > 1 ? `${v.times} times` : '', v.reading ?? ''].filter(Boolean);
    lines.push(`• ${v.text} — ${source(v.source)}${notes.length ? ` [${notes.join('; ')}]` : ''}`);
    lines.push(...englishLine(v.english));
  }
  lines.push(...pageLine(p, p.verses.length));
  lines.push(...noteLines(p.notes));
  return lines.join('\n');
}

export function renderSkips(s: Skips): string {
  const lines: string[] = [];
  lines.push(`${s.word} in ${s.book}: ${s.totalFound} found, ${s.expectedByChance} expected by chance`);
  lines.push(s.note);
  for (const f of s.found) {
    lines.push(`• skip ${f.skip}: ${source(f.start)} → ${source(f.end)}`);
  }
  if (s.found.length < s.totalFound) lines.push(`Showing ${s.found.length} of ${s.totalFound}.`);
  return lines.join('\n');
}

function renderPassage(p: ExplorePassage): string {
  const lines: string[] = [source(p.source)];
  for (const v of p.verses) {
    lines.push(`• ${v.source.verse}. ${v.text} = ${v.value}`);
    lines.push(...englishLine(v.english));
  }
  lines.push(
    `Total ${p.value} · ${count(p.verseCount, 'pasuk', 'pesukim')} · ${count(p.letterCount, 'letter')} · ${count(p.wordCount, 'word')}`,
  );
  return lines.join('\n');
}

export function renderExploreVerse(e: ExploreVerse | ExplorePassage): string {
  if ('verses' in e) return renderPassage(e);
  const lines: string[] = [];
  lines.push(`${source(e.source)}${e.parsha ? ` · parsha ${e.parsha}` : ''}`);
  lines.push(e.text);
  lines.push(...englishLine(e.english));
  lines.push(`Value ${e.value} · ${count(e.letterCount, 'letter')} · ${count(e.wordCount, 'word')}`);
  lines.push(`Words: ${e.words.map((w) => `${w.word}(${w.value})`).join(' ')}`);
  lines.push(rarityLine(e.rarity));
  lines.push('Same value:');
  lines.push(...matchesBlock(e.sameValue));
  if (e.baalHaturim.length) {
    lines.push('Kitzur Baal HaTurim:');
    for (const comment of e.baalHaturim) lines.push(`• ${comment}`);
  }
  return lines.join('\n');
}

export function renderBaalHaturim(b: BaalHaturim): string {
  const lines: string[] = [];
  if (b.items.length === 0) {
    lines.push('No Kitzur Baal HaTurim comments found.');
  } else {
    for (const item of b.items) {
      lines.push(`• ${source(item.source)} — ${item.text}${item.mentionsGematria ? ' [mentions gematria]' : ''}`);
      lines.push(...englishLine(item.english));
    }
  }
  lines.push(...noteLines(b.notes));
  return lines.join('\n');
}

export function renderDaf(d: Daf): string {
  const lines: string[] = [];
  lines.push(...assumedLines(d.assumed));
  const approx = d.daf.approximate ? ' (approximate)' : '';
  lines.push(`${d.daf.en} ${d.daf.daf}${approx} — ${d.daf.he}${d.date ? ` · ${d.date}` : ''}`);
  if (d.parsha) lines.push(`Parsha: ${d.parsha}`);
  if (d.query) {
    lines.push(`Looking for: ${d.query.text ?? ''}${d.query.text ? ' = ' : ''}${d.query.value}`);
    lines.push(...pageMatchesBlock(d.matches));
  } else if (d.matches.length) {
    lines.push(...d.matches.map(pageMatchLine));
  }
  if (d.bridges.length) {
    lines.push('Bridges with the parsha:');
    for (const b of d.bridges) {
      lines.push(`• ${b.value}: ${b.onDaf.text} (${b.onDaf.where}) ↔ ${b.inParsha.text} (${b.inParsha.where})`);
      lines.push(...englishLine(b.inParsha.english));
    }
  } else if (!d.query && !d.matches.length) {
    lines.push('No bridges with the parsha today.');
  }
  lines.push(...noteLines(d.notes));
  return lines.join('\n');
}

export function renderToday(t: Today): string {
  const lines: string[] = [];
  lines.push(...assumedLines(t.assumed));
  lines.push(`${t.date} (${t.timezone}) — ${t.hebrew.he}`);
  lines.push(`Year ${t.hebrew.year} = ${t.hebrew.yearValue}`);
  lines.push('Year matches:');
  lines.push(...matchesBlock(t.hebrew.yearMatches));
  lines.push(`Parsha: ${t.parsha.en} (${t.parsha.he}) for ${t.parsha.shabbos}${t.parsha.special ? ` — ${t.parsha.special}` : ''}`);
  const approx = t.daf.approximate ? ' (approximate)' : '';
  lines.push(`Daf: ${t.daf.en} ${t.daf.daf}${approx}`);
  if (t.find) {
    lines.push(`Find of the day: ${t.find.value} — ${t.find.onDaf.text} on the daf, ${t.find.inParsha.text} in the parsha`);
    lines.push(...englishLine(t.find.inParsha.english));
  } else {
    lines.push('Find of the day: none shared by the daf and the parsha today.');
  }
  if (t.personal) {
    lines.push(`${t.personal.text} = ${t.personal.value}`);
    lines.push('In the parsha:');
    lines.push(...pageMatchesBlock(t.personal.inParsha));
    lines.push('On the daf:');
    lines.push(...pageMatchesBlock(t.personal.onDaf));
    lines.push('In Tanach:');
    lines.push(...matchesBlock(t.personal.inTanach));
  }
  lines.push(...noteLines(t.notes));
  return lines.join('\n');
}

export function renderSimcha(s: Simcha): string {
  const lines: string[] = [];
  lines.push(...assumedLines(s.assumed));
  if (s.vort) {
    lines.push(s.vort.idea);
    lines.push(s.vort.connection);
    lines.push(s.vort.takeaway);
    if (s.vort.followUps.length > 0) lines.push(`Want more? ${s.vort.followUps.join(' · ')}.`);
    lines.push('');
    lines.push('More material — only if asked:');
  }
  lines.push(`Names: ${s.names.map((n) => `${n.text} = ${n.value}`).join(', ')} · sum ${s.sum}`);
  if (s.date) lines.push(`Date: ${s.date}${s.hebrewDate ? ` — ${s.hebrewDate}` : ''}`);
  if (s.parsha) lines.push(`Parsha: ${s.parsha.en} (${s.parsha.he})`);
  if (s.year) lines.push(`Year: ${s.year.he} = ${s.year.value}`);
  if (s.tehillim) {
    lines.push(`Tehillim kapitel ${s.tehillim.kapitel}: ${s.tehillim.firstVerse}`);
    lines.push(...englishLine(s.tehillim.firstVerseEnglish));
  }
  if (s.daf) lines.push(`Daf: ${s.daf.en} ${s.daf.daf}${s.daf.approximate ? ' (approximate)' : ''}`);
  for (const group of s.parshaMatches) {
    lines.push(`In the parsha for ${group.for}:`);
    lines.push(...pageMatchesBlock(group.matches));
  }
  if (s.dafMatches.length) {
    lines.push('On the daf:');
    lines.push(...pageMatchesBlock(s.dafMatches));
  }
  lines.push('In Tanach:');
  lines.push(...matchesBlock(s.tanachMatches));
  lines.push(...pesukimBlock(s.pesukim));
  lines.push(...noteLines(s.notes));
  return lines.join('\n');
}
