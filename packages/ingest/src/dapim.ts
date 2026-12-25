import { readFileSync } from 'node:fs';
import { SCHEMAS_ROOT, WORKS_ROOT, hasWork, readSegments } from './corpus';

export interface DafText {
  ref: string;
  tractate: string;
  daf: number;
  amud: 'a' | 'b' | null;
  text: string;
  approximate: boolean;
}

/** Bavli tractate slugs in Shas order, with the last daf the cycle assigns. */
export const BAVLI_TRACTATES = [
  'berakhot', 'shabbat', 'eruvin', 'pesachim', 'yoma', 'sukkah', 'beitzah',
  'rosh-hashanah', 'taanit', 'megillah', 'moed-katan', 'chagigah', 'yevamot',
  'ketubot', 'nedarim', 'nazir', 'sotah', 'gittin', 'kiddushin', 'bava-kamma',
  'bava-metzia', 'bava-batra', 'sanhedrin', 'makkot', 'shevuot', 'avodah-zarah',
  'horayot', 'zevachim', 'menachot', 'chullin', 'bekhorot', 'arakhin', 'temurah',
  'keritot', 'meilah', 'niddah', 'tamid',
] as const;

const REMOVED_MARKS = /[\u0591-\u05AF\u05B0-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g;

/** Tags and nikud gone, punctuation kept. */
export function plainDafText(raw: string): string {
  let s = raw.replace(/<br\s*\/?>/g, ' ');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&nbsp;/g, ' ').replace(/&thinsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  s = s.replace(REMOVED_MARKS, '');
  return s.replace(/\s+/g, ' ').trim();
}

const BAVLI_ID = /^girsa:bavli\/([^/]+)\/(\d+)([ab]):(\d+)#(\d+)$/;

function readBavli(tractate: string): { daf: number; amud: 'a' | 'b'; text: string }[] {
  const segments = readSegments(`${WORKS_ROOT}/bavli/${tractate}/segments.jsonl`);
  const order: string[] = [];
  const grouped = new Map<string, string[]>();
  for (const seg of segments) {
    const m = BAVLI_ID.exec(seg.id);
    if (!m) throw new Error(`Unexpected Bavli segment id: ${seg.id}`);
    const key = `${m[2]}${m[3]}`;
    let parts = grouped.get(key);
    if (!parts) {
      parts = [];
      grouped.set(key, parts);
      order.push(key);
    }
    parts.push(plainDafText(seg.text));
  }
  const out = order.map((key) => {
    const m = /^(\d+)([ab])$/.exec(key)!;
    return { daf: Number(m[1]), amud: m[2] as 'a' | 'b', text: grouped.get(key)!.filter(Boolean).join(' ') };
  });
  return out;
}

function bavliAmudim(tractate: string): { daf: number; amud: 'a' | 'b'; text: string }[] {
  const amudim = readBavli(tractate);
  if (tractate !== 'tamid') return amudim;
  // Tamid starts at 25b in the printed Shas; the cycle starts it at 26a. The
  // first two source amudim are one daf-yomi amud (26a).
  const first = amudim[0];
  if (!first || first.daf !== 25 || first.amud !== 'b') throw new Error('Tamid source does not begin at 25b');
  const merged = `${amudim[0].text} ${amudim[1].text}`.trim();
  const rest = amudim.slice(2);
  return [{ daf: 26, amud: 'a' as const, text: merged }, ...rest];
}

function shekalimDapim(): DafText[] {
  const segments = readSegments(`${WORKS_ROOT}/yerushalmi/jerusalem-talmud-shekalim/segments.jsonl`);
  const schema = JSON.parse(
    readFileSync(`${SCHEMAS_ROOT}/Jerusalem_Talmud_Shekalim.json`, 'utf8'),
  ) as { alts?: { 'Daf Yomi'?: { refs?: string[]; startingAddress?: string } } };
  const node = schema.alts?.['Daf Yomi'];
  if (!node || !node.refs || !node.startingAddress) throw new Error('Shekalim schema has no Daf Yomi table');
  const [startDafText, startAmud] = [node.startingAddress.replace(/[ab]$/, ''), node.startingAddress.slice(-1)];
  let daf = Number(startDafText);
  let amud: 'a' | 'b' = startAmud === 'a' ? 'a' : 'b';

  const addressIndex = new Map<string, number>();
  const ordered = segments.map((seg, i) => {
    const m = /^girsa:yerushalmi\/jerusalem-talmud-shekalim\/(\d+):(\d+):(\d+)#(\d+)$/.exec(seg.id);
    if (!m) throw new Error(`Unexpected Shekalim segment id: ${seg.id}`);
    addressIndex.set(`${m[1]}:${m[2]}:${m[3]}`, i);
    return seg;
  });

  const starts: number[] = [];
  for (const ref of node.refs) {
    const addr = /([\d:]+)(?:-|$)/.exec(ref.replace(/^.*Shekalim\s+/, ''));
    if (!addr) throw new Error(`Cannot read Shekalim ref ${ref}`);
    const start = addr[1];
    const exact = addressIndex.get(start);
    if (exact === undefined) throw new Error(`Shekalim ref start ${start} not in the corpus`);
    starts.push(exact);
  }
  if (starts.length === 0) throw new Error('Shekalim Daf Yomi table is empty');
  for (let i = 1; i < starts.length; i++) {
    if (starts[i] <= starts[i - 1]) throw new Error('Shekalim Daf Yomi refs are not in corpus order');
  }

  const out: DafText[] = [];
  for (let i = 0; i < starts.length; i++) {
    const from = starts[i];
    const to = i + 1 < starts.length ? starts[i + 1] : ordered.length;
    const text = ordered
      .slice(from, to)
      .map((seg) => plainDafText(seg.text))
      .map((s) => s.replace(/^(משנה:|הלכה:)\s*/, ''))
      .filter(Boolean)
      .join(' ');
    out.push({ ref: `shekalim-${daf}${amud}`, tractate: 'shekalim', daf, amud, text, approximate: false });
    if (amud === 'a') amud = 'b';
    else {
      amud = 'a';
      daf++;
    }
  }
  return out;
}

function perakimAsDapim(work: 'mishnah-kinnim' | 'mishnah-middot', perekToDaf: Record<number, number>): DafText[] {
  const segments = readSegments(`${WORKS_ROOT}/${work}/segments.jsonl`);
  const tractate = work === 'mishnah-kinnim' ? 'kinnim' : 'middot';
  const byPerek = new Map<number, string[]>();
  for (const seg of segments) {
    const m = /^girsa:mishnah-(?:kinnim|middot)\/(\d+):(\d+)#(\d+)$/.exec(seg.id);
    if (!m) throw new Error(`Unexpected ${work} segment id: ${seg.id}`);
    const perek = Number(m[1]);
    const text = plainDafText(seg.text);
    const list = byPerek.get(perek);
    if (list) list.push(text);
    else byPerek.set(perek, [text]);
  }
  const byDaf = new Map<number, string[]>();
  for (const [perek, parts] of byPerek) {
    const daf = perekToDaf[perek];
    if (daf === undefined) throw new Error(`${work} perek ${perek} has no daf`);
    const list = byDaf.get(daf);
    if (list) list.push(...parts);
    else byDaf.set(daf, [...parts]);
  }
  return [...byDaf.keys()].sort((a, b) => a - b).map((daf) => ({
    ref: `${tractate}-${daf}`,
    tractate,
    daf,
    amud: null,
    text: byDaf.get(daf)!.filter(Boolean).join(' '),
    approximate: true,
  }));
}

export const KINNIM_PEREK_TO_DAF: Record<number, number> = { 1: 23, 2: 24, 3: 25 };
export const MIDDOT_PEREK_TO_DAF: Record<number, number> = { 1: 34, 2: 35, 3: 36, 4: 36, 5: 37 };

export function loadAllDapim(): DafText[] {
  const out: DafText[] = [];
  for (const tractate of BAVLI_TRACTATES) {
    if (!hasWork(`bavli/${tractate}`)) continue;
    for (const amud of bavliAmudim(tractate)) {
      out.push({
        ref: `${tractate}-${amud.daf}${amud.amud}`,
        tractate,
        daf: amud.daf,
        amud: amud.amud,
        text: amud.text,
        approximate: tractate === 'tamid',
      });
    }
  }
  out.push(...shekalimDapim());
  out.push(...perakimAsDapim('mishnah-kinnim', KINNIM_PEREK_TO_DAF));
  out.push(...perakimAsDapim('mishnah-middot', MIDDOT_PEREK_TO_DAF));
  return out;
}

