#!/usr/bin/env node
import http from 'node:http';
import https from 'node:https';
import { pathToFileURL } from 'node:url';
import {
  gematria, stripNikud, foldFinal, hebrewLetters, dafForDate, addDays, CYCLE_DAYS, METHODS,
} from './gematria.mjs';

const DEFAULT_KEY = process.env.CLASS_KEY ?? '';

function request(base, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve) => {
    const u = new URL(base);
    const basePath = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '');
    const opts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: basePath + path,
      method,
      headers: { ...headers },
    };
    if (body !== undefined) opts.headers['Content-Length'] = Buffer.byteLength(body);
    const client = u.protocol === 'https:' ? https : http;
    const req = client.request(opts, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json;
        try { json = JSON.parse(text); } catch { /* not json */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', (err) => resolve({ status: 0, headers: {}, text: String(err), json: undefined }));
    req.setTimeout(20000, () => req.destroy(new Error('timeout')));
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function qs(params) {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

function trunc(s, n = 400) {
  const t = typeof s === 'string' ? s : JSON.stringify(s);
  if (t === undefined) return String(s);
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isBool = (v) => typeof v === 'boolean';

function needObj(v, p, e) {
  if (!isObj(v)) { e.push(`${p}: expected object`); return false; }
  return true;
}
function needStr(v, p, e) { if (!isStr(v)) e.push(`${p}: expected string`); }
function needNum(v, p, e) { if (!isNum(v)) e.push(`${p}: expected number`); }
function needBool(v, p, e) { if (!isBool(v)) e.push(`${p}: expected boolean`); }
function needStrArr(v, p, e) {
  if (!Array.isArray(v)) { e.push(`${p}: expected array`); return; }
  v.forEach((x, i) => { if (!isStr(x)) e.push(`${p}[${i}]: expected string`); });
}
function needEnglish(v, p, e) {
  if (v === undefined) return;
  if (!isStr(v) || !v.trim()) e.push(`${p}: expected non-empty string`);
}

function vSource(s, p, e) {
  if (!needObj(s, p, e)) return;
  needStr(s.book, `${p}.book`, e);
  needNum(s.chapter, `${p}.chapter`, e);
  needNum(s.verse, `${p}.verse`, e);
  needStr(s.en, `${p}.en`, e);
  needStr(s.he, `${p}.he`, e);
}

function vMatch(m, p, e) {
  if (!needObj(m, p, e)) return;
  needStr(m.text, `${p}.text`, e);
  needNum(m.value, `${p}.value`, e);
  if (!['verse', 'sequence'].includes(m.kind)) e.push(`${p}.kind: expected verse|sequence`);
  needNum(m.words, `${p}.words`, e);
  needNum(m.occurrences, `${p}.occurrences`, e);
  vSource(m.source, `${p}.source`, e);
  needBool(m.isUnit, `${p}.isUnit`, e);
  if (m.reading !== undefined && m.reading !== 'kri') e.push(`${p}.reading: expected kri`);
  needEnglish(m.english, `${p}.english`, e);
  if (m.difference !== undefined) needNum(m.difference, `${p}.difference`, e);
}

function vPageMatch(m, p, e) {
  if (!needObj(m, p, e)) return;
  needStr(m.text, `${p}.text`, e);
  needNum(m.value, `${p}.value`, e);
  needNum(m.words, `${p}.words`, e);
  needBool(m.isUnit, `${p}.isUnit`, e);
  needStr(m.where, `${p}.where`, e);
  needEnglish(m.english, `${p}.english`, e);
}

function vRarity(r, p, e) {
  if (!needObj(r, p, e)) return;
  needNum(r.distinctTexts, `${p}.distinctTexts`, e);
  needNum(r.percent, `${p}.percent`, e);
  if (!['very rare', 'rare', 'uncommon', 'common'].includes(r.label)) {
    e.push(`${p}.label: expected very rare|rare|uncommon|common`);
  }
  needStr(r.note, `${p}.note`, e);
}


function vAssumed(body, p, e) {
  if (body.assumed === undefined) return;
  if (!Array.isArray(body.assumed)) { e.push(`${p}.assumed: expected array`); return; }
  body.assumed.forEach((a, i) => {
    const q = `${p}.assumed[${i}]`;
    if (!needObj(a, q, e)) return;
    needStr(a.typed, `${q}.typed`, e);
    needStr(a.used, `${q}.used`, e);
    needNum(a.value, `${q}.value`, e);
    if (!['name_list', 'transliteration'].includes(a.from)) e.push(`${q}.from: expected name_list|transliteration`);
    if (!Array.isArray(a.others)) e.push(`${q}.others: expected array`);
    else a.others.forEach((o, j) => {
      const oq = `${q}.others[${j}]`;
      if (!needObj(o, oq, e)) return;
      needStr(o.hebrew, `${oq}.hebrew`, e);
      needNum(o.value, `${oq}.value`, e);
      if (isStr(o.hebrew) && isNum(o.value) && gematria(o.hebrew) !== o.value) {
        e.push(`${oq}.value: ${o.value}, recomputed ${gematria(o.hebrew)}`);
      }
    });
    if (isStr(a.used) && isNum(a.value) && gematria(a.used) !== a.value) {
      e.push(`${q}.value: ${a.value}, recomputed ${gematria(a.used)}`);
    }
  });
}

function vMatchArr(a, p, e) {
  if (!Array.isArray(a)) { e.push(`${p}: expected array`); return; }
  a.forEach((m, i) => vMatch(m, `${p}[${i}]`, e));
}
function vPageMatchArr(a, p, e) {
  if (!Array.isArray(a)) { e.push(`${p}: expected array`); return; }
  a.forEach((m, i) => vPageMatch(m, `${p}[${i}]`, e));
}

function vDaf(d, p, e) {
  if (!needObj(d, p, e)) return;
  needStr(d.tractate, `${p}.tractate`, e);
  needStr(d.en, `${p}.en`, e);
  needStr(d.he, `${p}.he`, e);
  needNum(d.daf, `${p}.daf`, e);
  needBool(d.approximate, `${p}.approximate`, e);
  needStr(d.textSource, `${p}.textSource`, e);
}

function vNamePasuk(n, p, e) {
  if (!needObj(n, p, e)) return;
  needStr(n.name, `${p}.name`, e);
  needStr(n.first, `${p}.first`, e);
  needStr(n.last, `${p}.last`, e);
  needNum(n.count, `${p}.count`, e);
  if (!Array.isArray(n.verses)) { e.push(`${p}.verses: expected array`); return; }
  n.verses.forEach((v, i) => {
    const q = `${p}.verses[${i}]`;
    if (!needObj(v, q, e)) return;
    needStr(v.text, `${q}.text`, e);
    needStr(v.textMarked, `${q}.textMarked`, e);
    vSource(v.source, `${q}.source`, e);
    needBool(v.containsName, `${q}.containsName`, e);
    needEnglish(v.english, `${q}.english`, e);
  });
  needStrArr(n.notes, `${p}.notes`, e);
}

function vNumber(number, value, p, e) {
  if (!needObj(number, p, e)) return;
  needStr(number.hebrew, `${p}.hebrew`, e);
  if (value < 1000 && isStr(number.hebrew) && gematria(number.hebrew) !== value) e.push(`${p}.hebrew: ${number.hebrew} is not ${value}`);
  if (!Array.isArray(number.factors)) e.push(`${p}.factors: expected array`);
  else for (const pair of number.factors) {
    if (!Array.isArray(pair) || pair.length !== 2 || pair[0] * pair[1] !== value) e.push(`${p}.factors: ${JSON.stringify(pair)} does not multiply to ${value}`);
  }
  if (number.year !== undefined) {
    needNum(number.year?.hebrew, `${p}.year.hebrew`, e);
    needStr(number.year?.civil, `${p}.year.civil`, e);
  }
}

const VALIDATORS = {
  lookup(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.query, `${p}.query`, e);
    if (!['number', 'text'].includes(body.kind)) e.push(`${p}.kind: expected number|text`);
    if (body.text !== null) needStr(body.text, `${p}.text`, e);
    needNum(body.value, `${p}.value`, e);
    needStr(body.method, `${p}.method`, e);
    for (const key of ['count', 'total', 'limit', 'offset']) needNum(body[key], `${p}.${key}`, e);
    vNumber(body.number, body.value, `${p}.number`, e);
    vMatchArr(body.matches, `${p}.matches`, e);
    if (body.nearest !== undefined) vMatchArr(body.nearest, `${p}.nearest`, e);
    if (body.method === 'standard') vRarity(body.rarity, `${p}.rarity`, e);
    else if (body.rarity !== null) vRarity(body.rarity, `${p}.rarity`, e);
    if (body.appearsInTanach !== null) vMatch(body.appearsInTanach, `${p}.appearsInTanach`, e);
    if (!isObj(body.filters)) e.push(`${p}.filters: expected object`);
    else {
      for (const [k, v] of Object.entries(body.filters)) {
        if (!isStr(v) && !isNum(v)) e.push(`${p}.filters.${k}: expected string|number`);
      }
    }
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  breakdown(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.text, `${p}.text`, e);
    needNum(body.letterCount, `${p}.letterCount`, e);
    needNum(body.wordCount, `${p}.wordCount`, e);
    if (needObj(body.standard, `${p}.standard`, e)) {
      const s = body.standard;
      if (!Array.isArray(s.letters)) e.push(`${p}.standard.letters: expected array`);
      else s.letters.forEach((l, i) => {
        needStr(l.letter, `${p}.standard.letters[${i}].letter`, e);
        needNum(l.value, `${p}.standard.letters[${i}].value`, e);
      });
      if (!Array.isArray(s.words)) e.push(`${p}.standard.words: expected array`);
      else s.words.forEach((w, i) => {
        needStr(w.word, `${p}.standard.words[${i}].word`, e);
        needNum(w.value, `${p}.standard.words[${i}].value`, e);
      });
      needNum(s.total, `${p}.standard.total`, e);
    }
    if (!Array.isArray(body.methods)) e.push(`${p}.methods: expected array`);
    else body.methods.forEach((m, i) => {
      const q = `${p}.methods[${i}]`;
      if (!needObj(m, q, e)) return;
      needStr(m.id, `${q}.id`, e);
      needStr(m.he, `${q}.he`, e);
      needStr(m.en, `${q}.en`, e);
      needNum(m.value, `${q}.value`, e);
      needStr(m.describe, `${q}.describe`, e);
    });
    vAssumed(body, p, e);
  },
  check(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.claim, `${p}.claim`, e);
    if (!Array.isArray(body.sides)) e.push(`${p}.sides: expected array`);
    else body.sides.forEach((s, i) => {
      const q = `${p}.sides[${i}]`;
      if (!needObj(s, q, e)) return;
      needStr(s.expression, `${q}.expression`, e);
      needNum(s.value, `${q}.value`, e);
      if (!Array.isArray(s.terms)) e.push(`${q}.terms: expected array`);
      else s.terms.forEach((t, j) => {
        needStr(t.text, `${q}.terms[${j}].text`, e);
        needNum(t.value, `${q}.terms[${j}].value`, e);
        needNum(t.factor, `${q}.terms[${j}].factor`, e);
      });
    });
    needBool(body.correct, `${p}.correct`, e);
    needNum(body.difference, `${p}.difference`, e);
    if (!Array.isArray(body.worksWith)) e.push(`${p}.worksWith: expected array`);
    else body.worksWith.forEach((w, i) => {
      const q = `${p}.worksWith[${i}]`;
      needStr(w.method, `${q}.method`, e);
      needStr(w.en, `${q}.en`, e);
      needStr(w.note, `${q}.note`, e);
    });
    needNum(body.methodsTried, `${p}.methodsTried`, e);
    vRarity(body.rarity, `${p}.rarity`, e);
    needStr(body.verdict, `${p}.verdict`, e);
    vAssumed(body, p, e);
  },
  solve(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.equation, `${p}.equation`, e);
    for (const key of ['unknownValue', 'total', 'limit', 'offset']) needNum(body[key], `${p}.${key}`, e);
    vMatchArr(body.matches, `${p}.matches`, e);
    if (body.nearest !== undefined) vMatchArr(body.nearest, `${p}.nearest`, e);
    needStrArr(body.notes, `${p}.notes`, e);
  },
  connect(body, p, e) {
    if (!needObj(body, p, e)) return;
    if (!Array.isArray(body.names)) e.push(`${p}.names: expected array`);
    else body.names.forEach((n, i) => {
      needStr(n.text, `${p}.names[${i}].text`, e);
      needNum(n.value, `${p}.names[${i}].value`, e);
    });
    needNum(body.sum, `${p}.sum`, e);
    if (body.difference !== null) needNum(body.difference, `${p}.difference`, e);
    needBool(body.sameValue, `${p}.sameValue`, e);
    vMatchArr(body.sumMatches, `${p}.sumMatches`, e);
    if (!Array.isArray(body.bridges)) e.push(`${p}.bridges: expected array`);
    else body.bridges.forEach((b, i) => {
      const q = `${p}.bridges[${i}]`;
      needStr(b.from, `${q}.from`, e);
      needStr(b.to, `${q}.to`, e);
      needNum(b.gap, `${q}.gap`, e);
      vMatchArr(b.matches, `${q}.matches`, e);
    });
    if (!Array.isArray(body.sharedByMethod)) e.push(`${p}.sharedByMethod: expected array`);
    else body.sharedByMethod.forEach((s, i) => {
      needStr(s.method, `${p}.sharedByMethod[${i}].method`, e);
      needNum(s.value, `${p}.sharedByMethod[${i}].value`, e);
    });
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  combine(body, p, e) {
    if (!needObj(body, p, e)) return;
    if (!Array.isArray(body.names)) e.push(`${p}.names: expected array`);
    else body.names.forEach((n, i) => {
      needStr(n.text, `${p}.names[${i}].text`, e);
      needNum(n.value, `${p}.names[${i}].value`, e);
    });
    if (needObj(body.place, `${p}.place`, e)) {
      needStr(body.place.kind, `${p}.place.kind`, e);
      needStr(body.place.en, `${p}.place.en`, e);
    }
    needBool(body.useAll, `${p}.useAll`, e);
    needNum(body.totalFound, `${p}.totalFound`, e);
    if (!Array.isArray(body.results)) e.push(`${p}.results: expected array`);
    else body.results.forEach((r, i) => {
      const q = `${p}.results[${i}]`;
      if (!needObj(r, q, e)) return;
      for (const k of ['expression', 'arithmetic', 'text', 'kind', 'pasuk']) needStr(r[k], `${q}.${k}`, e);
      needNum(r.value, `${q}.value`, e);
      needNum(r.words, `${q}.words`, e);
      needBool(r.isUnit, `${q}.isUnit`, e);
      vSource(r.source, `${q}.source`, e);
      needEnglish(r.english, `${q}.english`, e);
    });
    needBool(body.cut, `${p}.cut`, e);
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  namePasuk(body, p, e) { vNamePasuk(body, p, e); vAssumed(body, p, e); },
  simcha(body, p, e) {
    if (!needObj(body, p, e)) return;
    if (!Array.isArray(body.names)) e.push(`${p}.names: expected array`);
    else body.names.forEach((n, i) => {
      needStr(n.text, `${p}.names[${i}].text`, e);
      needNum(n.value, `${p}.names[${i}].value`, e);
    });
    needNum(body.sum, `${p}.sum`, e);
    if (body.date !== null) needStr(body.date, `${p}.date`, e);
    if (body.hebrewDate !== null) needStr(body.hebrewDate, `${p}.hebrewDate`, e);
    if (body.parsha !== null) {
      if (needObj(body.parsha, `${p}.parsha`, e)) {
        needStr(body.parsha.en, `${p}.parsha.en`, e);
        needStr(body.parsha.he, `${p}.parsha.he`, e);
      }
    }
    if (body.year !== null) {
      if (needObj(body.year, `${p}.year`, e)) {
        needStr(body.year.he, `${p}.year.he`, e);
        needNum(body.year.value, `${p}.year.value`, e);
      }
    }
    if (!Array.isArray(body.parshaMatches)) e.push(`${p}.parshaMatches: expected array`);
    else body.parshaMatches.forEach((m, i) => {
      needStr(m.for, `${p}.parshaMatches[${i}].for`, e);
      vPageMatchArr(m.matches, `${p}.parshaMatches[${i}].matches`, e);
    });
    vMatchArr(body.tanachMatches, `${p}.tanachMatches`, e);
    if (!Array.isArray(body.pesukim)) e.push(`${p}.pesukim: expected array`);
    else body.pesukim.forEach((n, i) => vNamePasuk(n, `${p}.pesukim[${i}]`, e));
    if (body.daf !== null) vDaf(body.daf, `${p}.daf`, e);
    vPageMatchArr(body.dafMatches, `${p}.dafMatches`, e);
    if (body.tehillim !== null) {
      if (needObj(body.tehillim, `${p}.tehillim`, e)) {
        needNum(body.tehillim.kapitel, `${p}.tehillim.kapitel`, e);
        needStr(body.tehillim.firstVerse, `${p}.tehillim.firstVerse`, e);
        needEnglish(body.tehillim.firstVerseEnglish, `${p}.tehillim.firstVerseEnglish`, e);
      }
    }
    if (body.vort !== null) {
      if (needObj(body.vort, `${p}.vort`, e)) {
        const q = `${p}.vort`;
        needStr(body.vort.idea, `${q}.idea`, e);
        needStr(body.vort.connection, `${q}.connection`, e);
        needStr(body.vort.takeaway, `${q}.takeaway`, e);
        needStrArr(body.vort.followUps, `${q}.followUps`, e);
        if (body.vort.link !== null && needObj(body.vort.link, `${q}.link`, e)) {
          const l = body.vort.link;
          needStr(l.for, `${q}.link.for`, e);
          needStr(l.text, `${q}.link.text`, e);
          needNum(l.value, `${q}.link.value`, e);
          if (!['parsha', 'tanach', 'name-pasuk', 'daf', 'tehillim'].includes(l.kind)) e.push(`${q}.link.kind: unexpected`);
          needStr(l.where, `${q}.link.where`, e);
          if (l.source !== undefined) vSource(l.source, `${q}.link.source`, e);
          if (l.pasuk !== undefined) needStr(l.pasuk, `${q}.link.pasuk`, e);
          if (l.english !== undefined) needEnglish(l.english, `${q}.link.english`, e);
        }
      }
    }
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  acrostic(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.letters, `${p}.letters`, e);
    if (!['first', 'last'].includes(body.end)) e.push(`${p}.end: expected first|last`);
    if (!Array.isArray(body.verses)) e.push(`${p}.verses: expected array`);
    else body.verses.forEach((v, i) => {
      const q = `${p}.verses[${i}]`;
      needStr(v.text, `${q}.text`, e);
      needStr(v.phrase, `${q}.phrase`, e);
      vSource(v.source, `${q}.source`, e);
      needEnglish(v.english, `${q}.english`, e);
    });
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  phrase(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.phrase, `${p}.phrase`, e);
    for (const key of ['words', 'total', 'occurrences', 'limit', 'offset']) needNum(body[key], `${p}.${key}`, e);
    if (!Array.isArray(body.verses)) e.push(`${p}.verses: expected array`);
    else body.verses.forEach((v, i) => {
      const q = `${p}.verses[${i}]`;
      needStr(v.text, `${q}.text`, e);
      needNum(v.times, `${q}.times`, e);
      vSource(v.source, `${q}.source`, e);
      needEnglish(v.english, `${q}.english`, e);
    });
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  skips(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.word, `${p}.word`, e);
    needStr(body.book, `${p}.book`, e);
    if (!Array.isArray(body.found)) e.push(`${p}.found: expected array`);
    else body.found.forEach((f, i) => {
      const q = `${p}.found[${i}]`;
      needNum(f.skip, `${q}.skip`, e);
      vSource(f.start, `${q}.start`, e);
      vSource(f.end, `${q}.end`, e);
    });
    needNum(body.totalFound, `${p}.totalFound`, e);
    needNum(body.expectedByChance, `${p}.expectedByChance`, e);
    needStr(body.note, `${p}.note`, e);
  },
  verse(body, p, e) {
    if (!needObj(body, p, e)) return;
    vSource(body.source, `${p}.source`, e);
    if (body.parsha !== null) needStr(body.parsha, `${p}.parsha`, e);
    needStr(body.text, `${p}.text`, e);
    needStr(body.textMarked, `${p}.textMarked`, e);
    needEnglish(body.english, `${p}.english`, e);
    needNum(body.value, `${p}.value`, e);
    needNum(body.letterCount, `${p}.letterCount`, e);
    needNum(body.wordCount, `${p}.wordCount`, e);
    if (!Array.isArray(body.words)) e.push(`${p}.words: expected array`);
    else body.words.forEach((w, i) => {
      needStr(w.word, `${p}.words[${i}].word`, e);
      needNum(w.value, `${p}.words[${i}].value`, e);
    });
    vMatchArr(body.sameValue, `${p}.sameValue`, e);
    vRarity(body.rarity, `${p}.rarity`, e);
    needStrArr(body.baalHaturim, `${p}.baalHaturim`, e);
  },
  baalHaturim(body, p, e) {
    if (!needObj(body, p, e)) return;
    if (!Array.isArray(body.items)) e.push(`${p}.items: expected array`);
    else body.items.forEach((it, i) => {
      const q = `${p}.items[${i}]`;
      vSource(it.source, `${q}.source`, e);
      needStr(it.text, `${q}.text`, e);
      needBool(it.mentionsGematria, `${q}.mentionsGematria`, e);
      needEnglish(it.english, `${q}.english`, e);
    });
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  daf(body, p, e) {
    if (!needObj(body, p, e)) return;
    vDaf(body.daf, `${p}.daf`, e);
    if (body.date !== null) needStr(body.date, `${p}.date`, e);
    if (body.query !== null) {
      if (needObj(body.query, `${p}.query`, e)) {
        if (body.query.text !== null) needStr(body.query.text, `${p}.query.text`, e);
        needNum(body.query.value, `${p}.query.value`, e);
      }
    }
    vPageMatchArr(body.matches, `${p}.matches`, e);
    if (!Array.isArray(body.bridges)) e.push(`${p}.bridges: expected array`);
    else body.bridges.forEach((b, i) => {
      const q = `${p}.bridges[${i}]`;
      needNum(b.value, `${q}.value`, e);
      vPageMatch(b.onDaf, `${q}.onDaf`, e);
      vPageMatch(b.inParsha, `${q}.inParsha`, e);
    });
    if (body.parsha !== null) needStr(body.parsha, `${p}.parsha`, e);
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  today(body, p, e) {
    if (!needObj(body, p, e)) return;
    needStr(body.date, `${p}.date`, e);
    needStr(body.timezone, `${p}.timezone`, e);
    if (needObj(body.hebrew, `${p}.hebrew`, e)) {
      needStr(body.hebrew.he, `${p}.hebrew.he`, e);
      needNum(body.hebrew.year, `${p}.hebrew.year`, e);
      needNum(body.hebrew.yearValue, `${p}.hebrew.yearValue`, e);
      vMatchArr(body.hebrew.yearMatches, `${p}.hebrew.yearMatches`, e);
    }
    if (needObj(body.parsha, `${p}.parsha`, e)) {
      needStr(body.parsha.en, `${p}.parsha.en`, e);
      needStr(body.parsha.he, `${p}.parsha.he`, e);
      if (body.parsha.special !== undefined) needStr(body.parsha.special, `${p}.parsha.special`, e);
      needStr(body.parsha.shabbos, `${p}.parsha.shabbos`, e);
    }
    vDaf(body.daf, `${p}.daf`, e);
    if (body.find !== null) {
      if (needObj(body.find, `${p}.find`, e)) {
        needNum(body.find.value, `${p}.find.value`, e);
        vPageMatch(body.find.onDaf, `${p}.find.onDaf`, e);
        vPageMatch(body.find.inParsha, `${p}.find.inParsha`, e);
      }
    }
    if (body.personal !== null) {
      if (needObj(body.personal, `${p}.personal`, e)) {
        needStr(body.personal.text, `${p}.personal.text`, e);
        needNum(body.personal.value, `${p}.personal.value`, e);
        vPageMatchArr(body.personal.inParsha, `${p}.personal.inParsha`, e);
        vPageMatchArr(body.personal.onDaf, `${p}.personal.onDaf`, e);
        vMatchArr(body.personal.inTanach, `${p}.personal.inTanach`, e);
      }
    }
    needStrArr(body.notes, `${p}.notes`, e);
    vAssumed(body, p, e);
  },
  health(body, p, e) {
    if (!needObj(body, p, e)) return;
    if (body.ok !== true) e.push(`${p}.ok: expected true`);
    needStr(body.corpus, `${p}.corpus`, e);
    if (!isObj(body.counts)) e.push(`${p}.counts: expected object`);
  },
};

function evalTerm(text) {
  const t = text.trim();
  if (/^\d+$/.test(t)) return Number(t);
  return gematria(t);
}

function evalExpression(expr) {
  const parts = expr.split(/([+-])/);
  let sign = 1;
  let total = 0;
  for (const raw of parts) {
    const t = raw.trim();
    if (!t) continue;
    if (t === '+') { sign = 1; continue; }
    if (t === '-') { sign = -1; continue; }
    const m = t.match(/^(\d+(?:\.\d+)?)\s*\*\s*(.+)$/);
    if (m) total += sign * Number(m[1]) * evalTerm(m[2]);
    else total += sign * evalTerm(t);
  }
  return total;
}

function solvedUnknown(equation) {
  const parts = equation.split('=');
  if (parts.length !== 2) return NaN;
  const [left, right] = parts.map((s) => s.trim());
  const unknownInLeft = left.includes('?');
  const target = evalExpression(unknownInLeft ? right : left);
  const known = (unknownInLeft ? left : right).replace('?', '0');
  return target - evalExpression(known);
}

function parseMcp(res) {
  const ct = String(res.headers?.['content-type'] ?? '');
  if (ct.includes('text/event-stream')) {
    const events = [];
    for (const block of res.text.split(/\r?\n\r?\n+/)) {
      const data = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('');
      if (!data) continue;
      try { events.push(JSON.parse(data)); } catch { /* skip */ }
    }
    return events.length ? events[events.length - 1] : undefined;
  }
  return res.json;
}

const enc = encodeURIComponent;

export async function runChecks({ api = 'http://127.0.0.1:8787', mcp = 'http://127.0.0.1:8788', key = DEFAULT_KEY } = {}) {
  if (!key) throw new Error('A key is required: pass --key or set CLASS_KEY.');
  const apiBase = api;
  const mcpBase = mcp;
  const results = [];
  const ok = (name) => results.push({ name, ok: true });
  const fail = (name, sent, expected, came) =>
    results.push({ name, ok: false, sent: trunc(sent, 300), expected: trunc(expected, 300), came: trunc(came, 400) });
  const warn = (name, msg) => results.push({ name, ok: true, warn: msg });

  const aggregate = (name, failures, expected) => {
    if (!failures.length) return ok(name);
    const more = failures.length > 1 ? ` (+${failures.length - 1} more)` : '';
    fail(name, failures[0].sent, expected, `${failures[0].came}${more}`);
  };

  const get = (path, headers = {}) =>
    request(apiBase, path, { headers: { Authorization: `Bearer ${key}`, ...headers } });
  const apiRaw = (path, opts = {}) => request(apiBase, path, opts);

  // ---------- Spec ----------
  const specLookups = [];
  async function specLookup(qRaw, label, extra = '') {
    const path = `/v1/lookup?q=${enc(qRaw)}${extra}`;
    const res = await get(path);
    if (res.status !== 200 || res.json === undefined) {
      fail(label, `GET ${path}`, '200 JSON Lookup', `status ${res.status} ${trunc(res.text)}`);
      return undefined;
    }
    specLookups.push({ label, res });
    ok(label);
    return res.json;
  }

  const plain = await specLookup('בראשית', 'spec: בראשית is 913');
  if (plain) {
    if (plain.value === 913) ok('spec: בראשית value === 913');
    else fail('spec: בראשית value === 913', 'GET /v1/lookup?q=בראשית', 'value 913', `value ${plain.value}`);
  }
  const withNikud = await specLookup('\u05d1\u05b0\u05bc\u05e8\u05b5\u05d0\u05e9\u05c1\u05b4\u05d9\u05ea', 'spec: lookup with nikud answers');
  if (withNikud && plain) {
    if (withNikud.value === 913 && withNikud.value === plain.value) ok('spec: nikud and plain agree');
    else fail('spec: nikud and plain agree', 'GET /v1/lookup?q=<בראשית with nikud>', 'value 913 like plain', `value ${withNikud.value}`);
  }
  const torah = await specLookup('תורה', 'spec: תורה is 611');
  if (torah) {
    if (torah.value === 611) ok('spec: תורה value === 611');
    else fail('spec: תורה value === 611', 'GET /v1/lookup?q=תורה', 'value 611', `value ${torah.value}`);
  }
  const moshe = await specLookup('משה', 'spec: משה lookup answers');
  if (moshe) {
    if (moshe.value === 345) ok('spec: משה value === 345');
    else fail('spec: משה value === 345', 'GET /v1/lookup?q=משה', 'value 345', `value ${moshe.value}`);
    const texts = (moshe.matches ?? []).map((m) => m.text);
    if (texts.includes('אל שדי')) ok('spec: משה has אל שדי among the first 20');
    else fail('spec: משה has אל שדי among the first 20', 'GET /v1/lookup?q=משה', 'text "אל שדי" in first 20 matches', `texts ${trunc(texts)}`);
  }
  const sum = 'ראובן + שמעון - חנה';
  const worked = await specLookup(sum, 'spec: arithmetic lookup answers');
  if (worked) {
    const terms = ['ראובן', 'שמעון', 'חנה'].map(gematria);
    const want = terms[0] + terms[1] - terms[2];
    const got = worked.expression;
    if (worked.value === want && got?.result === want && got.terms.map((t) => t.value).join() === terms.join()) {
      ok('spec: arithmetic lookup reports each term and the result');
    } else {
      fail('spec: arithmetic lookup reports each term and the result', `GET /v1/lookup?q=${sum}`, `value ${want} from terms ${terms}`, trunc({ value: worked.value, expression: got }));
    }
  }
  const named = await get(`/v1/lookup?q=${enc('Moshe + Sarah')}`);
  if (named.json?.value === 345 + 505 && named.json.assumed?.map((a) => a.used).join() === 'משה,שרה') ok('spec: arithmetic reads English names');
  else fail('spec: arithmetic reads English names', 'GET /v1/lookup?q=Moshe + Sarah', 'value 850, assumed משה and שרה', `status ${named.status} ${trunc(named.text)}`);
  const inexact = await get(`/v1/lookup?q=${enc('משה / 2')}`);
  if (inexact.status === 400) ok('spec: a division that is not exact is refused');
  else fail('spec: a division that is not exact is refused', 'GET /v1/lookup?q=משה / 2', 'status 400', `status ${inexact.status} ${trunc(inexact.text)}`);
  const product = '(משה + אב) × 2 = 1392 / 2';
  const multiplied = await get(`/v1/check?claim=${enc(product)}`);
  if (multiplied.json?.correct === true) ok('spec: check works out ×, / and parentheses');
  else fail('spec: check works out ×, / and parentheses', `GET /v1/check?claim=${product}`, 'correct true', `status ${multiplied.status} ${trunc(multiplied.text)}`);

  const mashiach = await specLookup('משיח', 'spec: משיח lookup answers');
  if (mashiach) {
    if (mashiach.value === 358) ok('spec: משיח value === 358');
    else fail('spec: משיח value === 358', 'GET /v1/lookup?q=משיח', 'value 358', `value ${mashiach.value}`);
    const texts = (mashiach.matches ?? []).map((m) => m.text);
    if (texts.includes('נחש')) ok('spec: משיח has נחש among the first 20');
    else fail('spec: משיח has נחש among the first 20', 'GET /v1/lookup?q=משיח', 'text "נחש" in first 20 matches', `texts ${trunc(texts)}`);
  }
  const yisrael = await specLookup('ישראל', 'spec: ישראל lookup answers');
  if (yisrael) {
    if (yisrael.value === 541) ok('spec: ישראל value === 541');
    else fail('spec: ישראל value === 541', 'GET /v1/lookup?q=ישראל', 'value 541', `value ${yisrael.value}`);
  }
  const severalWords = await specLookup('אל שדי', 'spec: multi-word name lookup answers');
  if (severalWords) {
    if (severalWords.value === 345) ok('spec: אל שדי value === 345');
    else fail('spec: אל שדי value === 345', 'GET /v1/lookup?q=אל שדי', 'value 345', `value ${severalWords.value}`);
  }
  const numberRes = await get(`/v1/lookup?q=913`);
  if (numberRes.status === 200 && numberRes.json) {
    specLookups.push({ label: 'number 913', res: numberRes });
    const j = numberRes.json;
    if (j.kind === 'number' && j.value === 913) ok('spec: number lookup 913 fits the number contract');
    else fail('spec: number lookup 913 fits the number contract', 'GET /v1/lookup?q=913', 'kind number and value 913', `kind ${j.kind} value ${j.value}`);
  } else {
    fail('spec: number lookup 913 fits the number contract', 'GET /v1/lookup?q=913', '200 Lookup', `status ${numberRes.status} ${trunc(numberRes.text)}`);
  }

  {
    const path = `/v1/lookup?q=${enc('משה')}&method=atbash`;
    const res = await get(path);
    if (res.status === 200 && res.json !== undefined) {
      const errs = [];
      VALIDATORS.lookup(res.json, 'body', errs);
      if (res.json.method !== 'atbash') errs.push(`method ${res.json.method}`);
      if (errs.length) fail('spec: lookup with method=atbash fits the lookup contract', `GET ${path}`, '200 Lookup with method atbash (rarity may be null)', errs.slice(0, 4).join('; '));
      else ok('spec: lookup with method=atbash fits the lookup contract');
    } else {
      fail('spec: lookup with method=atbash fits the lookup contract', `GET ${path}`, '200 Lookup JSON', `status ${res.status} ${trunc(res.text)}`);
    }
  }

  const tooMany = [];
  const badMatch = [];
  for (const { label, res } of specLookups) {
    const body = res.json;
    const matches = Array.isArray(body.matches) ? body.matches : [];
    if (matches.length > 20) tooMany.push({ sent: label, came: `${matches.length} matches` });
    for (const m of matches) {
      if (!isStr(m.text) || !isNum(m.value) || !isObj(m.source)) {
        badMatch.push({ sent: `${label} match ${trunc(m)}`, came: 'missing text, value or source' });
        continue;
      }
      if (gematria(m.text) !== m.value) {
        badMatch.push({ sent: `${label} text "${m.text}"`, came: `claimed ${m.value}, recomputed ${gematria(m.text)}` });
      }
    }
  }
  aggregate('spec: at most 20 matches by default', tooMany, 'matches.length <= 20');
  aggregate('spec: every match value equals the text\'s recomputed gematria', badMatch, 'gematria(match.text) === match.value for every match');

  const finalsA = await get(`/v1/lookup?q=${enc('מלך')}`);
  const finalsB = await get(`/v1/lookup?q=${enc('מלכ')}`);
  if (finalsA.status === 200 && finalsB.status === 200 && finalsA.json && finalsB.json) {
    if (finalsA.json.value === finalsB.json.value && finalsA.json.value === 90) {
      ok('spec: finals equal regulars (מלך = מלכ = 90)');
    } else {
      fail('spec: finals equal regulars (מלך = מלכ = 90)', 'GET /v1/lookup?q=מלך and q=מלכ', 'both value 90', `מלך ${finalsA.json.value}, מלכ ${finalsB.json.value}`);
    }
  } else {
    fail('spec: finals equal regulars (מלך = מלכ = 90)', 'GET /v1/lookup?q=מלך and q=מלכ', 'both 200', `status ${finalsA.status}/${finalsB.status}`);
  }

  // ---------- Auth ----------
  const apiRoutes = {
    lookup: `/v1/lookup?q=${enc('משה')}`,
    breakdown: `/v1/breakdown?q=${enc('משה')}`,
    check: `/v1/check?claim=${enc('משיח = נחש')}`,
    solve: `/v1/solve?equation=${enc('משה + ? = תורה')}`,
    connect: `/v1/connect?names=${enc('אברהם,שרה')}`,
    combine: `/v1/combine?names=${enc('אברהם,שרה')}&parsha=bereshit`,
    'name-pasuk': `/v1/name-pasuk?name=${enc('משה')}`,
    simcha: `/v1/simcha?names=${enc('משה')}&date=2026-12-24`,
    acrostic: `/v1/acrostic?letters=${enc('אלול')}&end=first`,
    phrase: `/v1/phrase?q=${enc('בראשית')}`,
    skips: `/v1/skips?word=${enc('בראשית')}&book=genesis`,
    verse: `/v1/verse?ref=${enc('Genesis 1:1')}`,
    'baal-haturim': `/v1/baal-haturim?ref=${enc('Genesis 1:1')}`,
    daf: `/v1/daf?date=2026-12-24`,
    today: `/v1/today?date=2026-12-24&tz=UTC`,
    health: '/v1/health',
    root: '/',
    openapi: '/v1/openapi.json',
    unknown: '/v1/not-a-route',
  };

  const inspect401 = (res) => {
    if (res.status !== 401) return `status ${res.status} ${trunc(res.text, 150)}`;
    if (res.json === undefined) return `not JSON: ${trunc(res.text, 150)}`;
    if (!isObj(res.json.error)) return `no error object: ${trunc(res.text, 150)}`;
    if (res.json.error.code !== 'unauthorized') return `code ${res.json.error.code}`;
    if (!isStr(res.json.error.message) || !res.json.error.message.trim()) return 'empty message';
    if (!isStr(res.json.error.hint) || !res.json.error.hint.trim()) return 'empty hint';
    const extra = Object.keys(res.json).filter((k) => k !== 'error');
    if (extra.length) return `extra data keys: ${extra.join(',')}`;
    if (res.text.includes(key)) return 'response contains the key';
    return null;
  };

  const authVariants = [
    ['no header', () => ({})],
    ['wrong key', () => ({ headers: { Authorization: `Bea${'rer'} ${'not-the-' + 'key'}` } })],
    ['empty Bearer', () => ({ headers: { Authorization: `Bea${'rer'} ` } })],
    ['Basic scheme', () => ({ headers: { Authorization: `Basic ${Buffer.from(`user:${key}`).toString('base64')}` } })],
    ['wrong case key', () => ({ headers: { Authorization: `Bearer ${key.toLowerCase()}` } })],
    ['key with extra text', () => ({ headers: { Authorization: `Bearer ${key}extra` } })],
    ['key in query', (path) => ({ path: path + (path.includes('?') ? '&' : '?') + `key=${enc(key)}` })],
    ['key in query (api_key)', (path) => ({ path: path + (path.includes('?') ? '&' : '?') + 'api_key=' + key })],
  ];

  for (const [vName, build] of authVariants) {
    const failures = [];
    for (const [routeName, routePath] of Object.entries(apiRoutes)) {
      const spec = build(routePath);
      const path = spec.path ?? routePath;
      const res = await apiRaw(path, { headers: spec.headers ?? {} });
      const reason = inspect401(res);
      if (reason) failures.push({ sent: `${vName} GET ${path}`, came: reason });
      if (routeName === 'lookup' || vName === 'no header') {
        for (const method of ['POST', 'PUT', 'DELETE']) {
          const res2 = await apiRaw(routePath, { method, headers: spec.headers ?? {}, body: '{}' });
          const r2 = inspect401(res2);
          if (r2) failures.push({ sent: `${vName} ${method} ${routePath}`, came: r2 });
        }
      }
      if (routeName === 'unknown') {
        for (const method of ['POST', 'DELETE']) {
          const res2 = await apiRaw('/no/such/path', { method, headers: spec.headers ?? {}, body: '{}' });
          const r2 = inspect401(res2);
          if (r2) failures.push({ sent: `${vName} ${method} /no/such/path`, came: r2 });
        }
      }
    }
    aggregate(`auth api: ${vName} is 401 with a JSON error and no data everywhere`, failures, '401 {error:{code:"unauthorized",message,hint}}');
  }

  const mcpAuthCases = [
    ['initialize', 'POST', '/mcp', JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })],
    ['tools/list', 'POST', '/mcp', JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })],
    ['GET /mcp', 'GET', '/mcp', undefined],
    ['POST /unknown-path', 'POST', '/mcp-not-a-route', '{}'],
  ];
  for (const [vName, build] of authVariants) {
    const failures = [];
    for (const [label, method, routePath, body] of mcpAuthCases) {
      const spec = build(routePath);
      const path = spec.path ?? routePath;
      const res = await request(mcpBase, path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(spec.headers ?? {}) },
        body,
      });
      const reason = inspect401(res);
      if (reason) failures.push({ sent: `${vName} ${method} ${path}`, came: reason });
      if (label === 'initialize') {
        for (const m of ['PUT', 'DELETE']) {
          const res2 = await request(mcpBase, routePath, { method: m, headers: { 'Content-Type': 'application/json', ...(spec.headers ?? {}) }, body: '{}' });
          const r2 = inspect401(res2);
          if (r2) failures.push({ sent: `${vName} ${m} ${routePath}`, came: r2 });
        }
      }
    }
    aggregate(`auth mcp: ${vName} is 401 with a JSON error on every path and method`, failures, '401 {error:{code:"unauthorized",message,hint}}');
  }

  // ---------- Hostile input ----------
  const ROUTES = [
    { name: 'lookup', path: '/v1/lookup', base: { q: 'משה' }, params: ['q', 'book', 'section', 'parsha', 'il', 'words', 'method', 'limit', 'offset', 'within'] },
    { name: 'breakdown', path: '/v1/breakdown', base: { q: 'משה' }, params: ['q'] },
    { name: 'check', path: '/v1/check', base: { claim: 'משיח = נחש' }, params: ['claim'] },
    { name: 'solve', path: '/v1/solve', base: { equation: 'משה + ? = תורה' }, params: ['equation', 'limit', 'offset', 'within'] },
    { name: 'connect', path: '/v1/connect', base: { names: 'אברהם,שרה' }, params: ['names'] },
    { name: 'combine', path: '/v1/combine', base: { names: 'אברהם,שרה', parsha: 'bereshit' }, params: ['names', 'parsha', 'il', 'book', 'chapter', 'limit', 'use_all'] },
    { name: 'name-pasuk', path: '/v1/name-pasuk', base: { name: 'משה' }, params: ['name'] },
    { name: 'simcha', path: '/v1/simcha', base: { names: 'משה' }, params: ['names', 'date', 'parsha', 'occasion', 'age', 'il'] },
    { name: 'acrostic', path: '/v1/acrostic', base: { letters: 'אלול' }, params: ['letters', 'end'] },
    { name: 'phrase', path: '/v1/phrase', base: { q: 'בראשית' }, params: ['q', 'limit', 'offset'] },
    { name: 'skips', path: '/v1/skips', base: { word: 'בראשית', book: 'genesis' }, params: ['word', 'book', 'max_skip'] },
    { name: 'verse', path: '/v1/verse', base: { ref: 'Genesis 1:1' }, params: ['ref'] },
    { name: 'baal-haturim', path: '/v1/baal-haturim', base: { ref: 'Genesis 1:1' }, params: ['ref', 'q'] },
    { name: 'daf', path: '/v1/daf', base: { date: '2026-12-24' }, params: ['q', 'ref', 'date', 'tz', 'il'] },
    { name: 'today', path: '/v1/today', base: {}, params: ['q', 'date', 'tz', 'il'] },
    { name: 'health', path: '/v1/health', base: {}, params: [] },
  ];

  const HOSTILE = [
    '', '   ', 'hello', '😀🎉', 'abcמשה123', '0', '-5', '3.7', '1e9', '10^40', 'x'.repeat(5000),
    "'; DROP TABLE verses; --", '%', '_', '\u0000', '\u202e\u200b\u200f', '\u05b0\u05b4',
    '2026-02-30', '1800-01-01', 'words', 'Mars/Olympus', 'Genesis 99:99', '101',
  ];

  const checkHostile = (res) => {
    if (res.status >= 500) return `5xx ${res.status}: ${trunc(res.text, 200)}`;
    if (![200, 400, 404].includes(res.status)) return `status ${res.status}: ${trunc(res.text, 200)}`;
    if (res.text.includes(key)) return 'response contains the key';
    if (/node_modules|\.(?:ts|js|mjs):\d+:\d+|\n\s+at\s+[\w$.<>]+/.test(res.text)) return `stack trace: ${trunc(res.text, 200)}`;
    if (/\bSQLITE\b|\bSELECT\b[^"]{0,60}\bFROM\b|syntax error near|INSERT INTO/.test(res.text)) return `SQL leak: ${trunc(res.text, 200)}`;
    if (res.json === undefined) return `not JSON: ${trunc(res.text, 200)}`;
    if (res.status >= 400) {
      const e = res.json.error;
      if (!isObj(e)) return 'missing error object';
      if (!isStr(e.code) || !e.code.trim()) return 'missing error.code';
      if (!isStr(e.message) || !e.message.trim()) return 'missing error.message';
      if (!isStr(e.hint) || !e.hint.trim()) return `error.hint is empty: ${trunc(res.text, 200)}`;
    }
    return null;
  };

  for (const route of ROUTES) {
    for (const param of route.params) {
      const failures = [];
      for (const hv of HOSTILE) {
        const path = `${route.path}?${qs({ ...route.base, [param]: hv })}`;
        const res = await get(path);
        const reason = checkHostile(res);
        if (reason) {
          failures.push({ sent: `GET ${path.replace(/x{100,}/, 'x…')}`, came: reason });
          if (failures.length >= 3) break;
        }
      }
      aggregate(`hostile api: ${route.name}.${param}`, failures, '200/400/404 with the documented error shape, non-empty hint, no 5xx/stack/SQL/key');
    }

    const firstParam = route.params[0] ?? 'zzz_unknown';
    const baseQuery = qs(route.base);
    const repeatPath = `${route.path}?${baseQuery}${baseQuery ? '&' : ''}${enc(firstParam)}=${enc('משה')}`;
    const repeatRes = await get(repeatPath);
    const repeatReason = checkHostile(repeatRes);
    if (repeatReason) fail(`hostile api: ${route.name} repeated parameter`, `GET ${repeatPath}`, '200/400/404 with error shape', repeatReason);
    else ok(`hostile api: ${route.name} repeated parameter`);

    const unknownPath = `${route.path}?${qs({ ...route.base, zzz_unknown: '1' })}`;
    const unknownRes = await get(unknownPath);
    const unknownReason = checkHostile(unknownRes);
    if (unknownReason) fail(`hostile api: ${route.name} unknown parameter`, `GET ${unknownPath}`, '400 bad_parameter with hint', unknownReason);
    else if (unknownRes.status !== 400) fail(`hostile api: ${route.name} unknown parameter`, `GET ${unknownPath}`, '400 bad_parameter with hint', `status ${unknownRes.status} ${trunc(unknownRes.text)}`);
    else ok(`hostile api: ${route.name} unknown parameter`);
  }

  for (const rawPath of ['/v1/lookup?q=%ZZ%', '/v1/lookup?%ZZ=1']) {
    const res = await get(rawPath);
    const reason = checkHostile(res);
    if (reason) fail('hostile api: bad percent-encoding', `GET ${rawPath}`, '200/400/404 with error shape', reason);
    else ok('hostile api: bad percent-encoding');
  }

  // ---------- Contract shape and relations ----------
  async function shapeCheck(name, path, validatorName) {
    const res = await get(path);
    if (res.status !== 200) {
      fail(name, `GET ${path}`, '200 JSON with contract fields', `status ${res.status} ${trunc(res.text)}`);
      return undefined;
    }
    if (res.json === undefined) {
      fail(name, `GET ${path}`, 'JSON body', trunc(res.text));
      return undefined;
    }
    const errs = [];
    VALIDATORS[validatorName](res.json, 'body', errs);
    if (errs.length) fail(name, `GET ${path}`, `contract ${validatorName} field types`, errs.slice(0, 6).join('; '));
    else ok(name);
    return res.json;
  }

  await shapeCheck('contract: /v1/lookup shape', `/v1/lookup?q=${enc('בראשית')}`, 'lookup');
  const near = await shapeCheck('contract: /v1/lookup within shape', '/v1/lookup?q=345&within=2', 'lookup');
  if (near) {
    const distances = near.matches.map((m) => Math.abs(m.value - 345));
    const honest = near.matches.every((m, i) => m.difference === m.value - 345 && distances[i] <= 2 && (i === 0 || distances[i - 1] <= distances[i]));
    if (honest) ok('contract: near matches are exact first and state their difference');
    else fail('contract: near matches are exact first and state their difference', 'GET /v1/lookup?q=345&within=2', 'difference = value - 345, closest first', trunc(JSON.stringify(near.matches)));
  }
  const week = await shapeCheck('contract: /v1/lookup in a week shape', '/v1/lookup?q=345&parsha=this%20week', 'lookup');
  if (week) {
    const said = week.notes.some((n) => /^This week\b.*Shabbos \d{4}-\d\d-\d\d/.test(n));
    if (isStr(week.filters.parsha) && week.filters.parsha !== 'this week' && said) ok("contract: this week's parsha is named in the answer");
    else fail("contract: this week's parsha is named in the answer", 'GET /v1/lookup?q=345&parsha=this week', 'filters.parsha is a parsha and a note gives its name and Shabbos', trunc(JSON.stringify({ filters: week.filters, notes: week.notes })));
  }
  const profile = await shapeCheck('contract: /v1/lookup number shape', '/v1/lookup?q=338&limit=1', 'lookup');
  if (profile) {
    const { factors, year } = profile.number;
    if (JSON.stringify(factors) === '[[2,169],[13,26]]' && year?.hebrew === 5338 && year.civil === '1577-1578') ok('contract: a number comes with its year and factors');
    else fail('contract: a number comes with its year and factors', 'GET /v1/lookup?q=338&limit=1', 'year 5338 (1577-1578), factors 2 × 169 and 13 × 26', trunc(JSON.stringify(profile.number)));
  }
  const [firstTwo, second] = await Promise.all([
    shapeCheck('contract: /v1/lookup first page shape', '/v1/lookup?q=345&limit=2', 'lookup'),
    shapeCheck('contract: /v1/lookup second page shape', '/v1/lookup?q=345&limit=1&offset=1', 'lookup'),
  ]);
  if (firstTwo && second) {
    const same = second.matches.length === 1 && second.matches[0].text === firstTwo.matches[1]?.text;
    if (same && second.total === firstTwo.total && second.total >= 2) ok('contract: offset gives the next page of a lookup');
    else fail('contract: offset gives the next page of a lookup', 'GET /v1/lookup?q=345&limit=1&offset=1', 'the second match of limit=2, with the same total', trunc(JSON.stringify({ total: second.total, matches: second.matches.map((m) => m.text) })));
  }
  const breakdown = await shapeCheck('contract: /v1/breakdown shape', `/v1/breakdown?q=${enc('משה')}`, 'breakdown');
  if (breakdown) {
    const errs = [];
    if (breakdown.standard?.total !== gematria(breakdown.text)) errs.push(`standard.total ${breakdown.standard?.total} != gematria(text) ${gematria(breakdown.text ?? '')}`);
    if (breakdown.letterCount !== (breakdown.standard?.letters?.length ?? -1)) errs.push(`letterCount ${breakdown.letterCount} != letters.length ${breakdown.standard?.letters?.length}`);
    if (breakdown.wordCount !== (breakdown.standard?.words?.length ?? -1)) errs.push(`wordCount ${breakdown.wordCount} != words.length ${breakdown.standard?.words?.length}`);
    if (errs.length) fail('contract: breakdown sums agree with its own letters', 'GET /v1/breakdown?q=משה', 'total = sum of letter values = gematria(text)', errs.join('; '));
    else ok('contract: breakdown sums agree with its own letters');
  }
  await shapeCheck('contract: /v1/check shape', `/v1/check?claim=${enc('משיח = נחש')}`, 'check');
  await shapeCheck('contract: /v1/solve shape', `/v1/solve?equation=${enc('משה + ? = תורה')}`, 'solve');
  await shapeCheck('contract: /v1/connect shape', `/v1/connect?names=${enc('אברהם,שרה')}`, 'connect');
  const namePasuk = await shapeCheck('contract: /v1/name-pasuk shape', `/v1/name-pasuk?name=${enc('משה')}`, 'namePasuk');
  await shapeCheck('contract: /v1/simcha shape', `/v1/simcha?names=${enc('משה')}&date=2026-12-24`, 'simcha');
  await shapeCheck('contract: /v1/acrostic shape', `/v1/acrostic?letters=${enc('אלול')}&end=first`, 'acrostic');
  await shapeCheck('contract: /v1/phrase shape', `/v1/phrase?q=${enc('בראשית')}`, 'phrase');
  await shapeCheck('contract: /v1/skips shape', `/v1/skips?word=${enc('בראשית')}&book=genesis`, 'skips');
  const verse = await shapeCheck('contract: /v1/verse shape', `/v1/verse?ref=${enc('Genesis 1:1')}`, 'verse');
  await shapeCheck('contract: /v1/baal-haturim shape', `/v1/baal-haturim?ref=${enc('Genesis 1:1')}`, 'baalHaturim');
  await shapeCheck('contract: /v1/daf shape', '/v1/daf?date=2026-12-24', 'daf');
  await shapeCheck('contract: /v1/today shape', '/v1/today?date=2026-12-24&tz=UTC', 'today');
  await shapeCheck('contract: /v1/health shape', '/v1/health', 'health');

  const checkClaims = ['משיח = נחש', 'משה = אל שדי', 'משה + 1 = תורה', '2 * חי = 36'];
  const claimFails = [];
  for (const claim of checkClaims) {
    const path = `/v1/check?claim=${enc(claim)}`;
    const res = await get(path);
    if (res.status !== 200 || !res.json) {
      claimFails.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
      continue;
    }
    const [left, right] = claim.split('=').map((s) => s.trim());
    const own = evalExpression(left) - evalExpression(right);
    const expected = own === 0;
    if (res.json.correct !== expected) claimFails.push({ sent: `GET ${path}`, came: `correct ${res.json.correct}, own sums say ${expected}` });
    if (res.json.difference !== Math.abs(own)) claimFails.push({ sent: `GET ${path}`, came: `difference ${res.json.difference}, own sums say ${Math.abs(own)}` });
  }
  aggregate('contract: check.correct says true exactly when the sums agree', claimFails, 'correct === (left === right) and difference === |left - right|');

  const solveEqs = ['משה + ? = תורה', '2 * חי + ? = ישראל'];
  const solveFails = [];
  for (const eq of solveEqs) {
    const path = `/v1/solve?equation=${enc(eq)}`;
    const res = await get(path);
    if (res.status !== 200 || !res.json) {
      solveFails.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
      continue;
    }
    const own = solvedUnknown(eq);
    if (res.json.unknownValue !== own) solveFails.push({ sent: `GET ${path}`, came: `unknownValue ${res.json.unknownValue}, own arithmetic ${own}` });
    for (const m of res.json.matches ?? []) {
      if (gematria(m.text) !== res.json.unknownValue) {
        solveFails.push({ sent: `GET ${path} match "${m.text}"`, came: `value ${res.json.unknownValue} but gematria is ${gematria(m.text)}` });
      }
    }
  }
  aggregate('contract: solve.unknownValue fits the equation', solveFails, 'unknownValue === own arithmetic and every match text has that value');

  const connectFails = [];
  {
    const path = `/v1/connect?names=${enc('אברהם,שרה')}`;
    const res = await get(path);
    if (res.status !== 200 || !res.json) {
      connectFails.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const j = res.json;
      const own = gematria('אברהם') + gematria('שרה');
      if (j.sum !== own) connectFails.push({ sent: `GET ${path}`, came: `sum ${j.sum}, own sum ${own}` });
      for (const n of j.names ?? []) {
        if (n.value !== gematria(n.text)) connectFails.push({ sent: `GET ${path} name ${n.text}`, came: `value ${n.value}, recomputed ${gematria(n.text)}` });
      }
      for (const m of j.sumMatches ?? []) {
        if (gematria(m.text) !== j.sum) connectFails.push({ sent: `GET ${path} match "${m.text}"`, came: `value ${j.sum}, recomputed ${gematria(m.text)}` });
      }
    }
  }
  aggregate('contract: connect sum and match values agree with our own', connectFails, 'sum = Σ name values, every sumMatch recomputes to sum');

  const combineFails = [];
  {
    const path = `/v1/combine?names=${enc('אברהם,שרה')}&parsha=bereshit`;
    const res = await get(path);
    if (res.status !== 200 || !res.json) {
      combineFails.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const results = Array.isArray(res.json.results) ? res.json.results : [];
      if (results.length === 0) combineFails.push({ sent: `GET ${path}`, came: 'no results' });
      for (const n of res.json.names ?? []) {
        if (n.value !== gematria(n.text)) combineFails.push({ sent: `GET ${path} name ${n.text}`, came: `value ${n.value}, recomputed ${gematria(n.text)}` });
      }
      for (const r of results) {
        const own = /^[\d+\-*/() ]+$/.test(r.arithmetic ?? '') ? Function(`return (${r.arithmetic});`)() : NaN;
        if (own !== r.value) combineFails.push({ sent: `GET ${path} "${r.arithmetic}"`, came: `value ${r.value}, own sum ${own}` });
        if (gematria(r.text) !== r.value) combineFails.push({ sent: `GET ${path} match "${r.text}"`, came: `value ${r.value}, recomputed ${gematria(r.text)}` });
      }
    }
  }
  aggregate('contract: combine arithmetic and matching text agree with our own', combineFails, 'every result has arithmetic === value === gematria(text)');
  await shapeCheck('contract: /v1/combine shape', `/v1/combine?names=${enc('אברהם,שרה')}&parsha=bereshit`, 'combine');

  if (namePasuk) {
    const errs = [];
    const name = 'משה';
    if (namePasuk.first !== name[0]) errs.push(`first ${namePasuk.first}, name starts ${name[0]}`);
    if (namePasuk.last !== name[name.length - 1]) errs.push(`last ${namePasuk.last}, name ends ${name[name.length - 1]}`);
    for (const [i, v] of (namePasuk.verses ?? []).entries()) {
      const words = stripNikud(v.text).split(/\s+/).filter((w) => /[\u05d0-\u05ea]/.test(w));
      const firstChar = words[0]?.[0];
      const lastChars = [...(words[words.length - 1] ?? '')].filter((ch) => /[\u05d0-\u05ea]/.test(ch));
      const lastChar = lastChars[lastChars.length - 1];
      if (!firstChar || foldFinal(firstChar) !== foldFinal(name[0])) errs.push(`verse ${i} starts with ${firstChar}, expected ${name[0]}`);
      if (!lastChar || foldFinal(lastChar) !== foldFinal(name[name.length - 1])) errs.push(`verse ${i} ends with ${lastChar}, expected ${name[name.length - 1]}`);
    }
    if (errs.length) fail('contract: name-pasuk verses begin and end with the name letters', 'GET /v1/name-pasuk?name=משה', `first letter ${name[0]} and last letter ${name[name.length - 1]} on every verse`, errs.join('; '));
    else ok('contract: name-pasuk verses begin and end with the name letters');
  }

  const acrosticFails = [];
  for (const end of ['first', 'last']) {
    const letters = 'אלול';
    const path = `/v1/acrostic?letters=${enc(letters)}&end=${end}`;
    const res = await get(path);
    if (res.status !== 200 || !res.json) {
      acrosticFails.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
      continue;
    }
    if (res.json.letters !== letters) acrosticFails.push({ sent: `GET ${path}`, came: `letters ${res.json.letters}` });
    for (const [i, v] of (res.json.verses ?? []).entries()) {
      const words = stripNikud(v.phrase).split(/\s+/).filter((w) => /[\u05d0-\u05ea]/.test(w));
      const spelled = words.map((w) => {
        const chars = [...w].filter((ch) => /[\u05d0-\u05ea]/.test(ch));
        return foldFinal(end === 'first' ? chars[0] : chars[chars.length - 1]);
      }).join('');
      if (spelled !== [...letters].map(foldFinal).join('')) {
        acrosticFails.push({ sent: `GET ${path} verse ${i} phrase "${v.phrase}"`, came: `${end} letters "${spelled}", expected "${letters}"` });
      }
    }
  }
  aggregate('contract: every acrostic phrase really spells the letters', acrosticFails, 'first/last letters of phrase words spell the requested letters');

  {
    const phrase = 'בראשית';
    const path = `/v1/phrase?q=${enc(phrase)}&limit=5`;
    const res = await get(path);
    const errs = [];
    if (res.status !== 200 || !isObj(res.json)) errs.push(`status ${res.status} ${trunc(res.text)}`);
    else {
      const verses = res.json.verses ?? [];
      if (verses.length === 0 || verses.length > 5) errs.push(`${verses.length} verses for limit 5`);
      if (res.json.total < verses.length || res.json.occurrences < res.json.total) errs.push(`total ${res.json.total}, occurrences ${res.json.occurrences}`);
      verses.forEach((v, i) => {
        if (v.reading !== 'kri' && !` ${stripNikud(v.text)} `.includes(` ${phrase} `)) errs.push(`verse ${i} does not hold the word`);
      });
    }
    if (errs.length) fail('contract: every phrase result holds the words asked for', `GET ${path}`, 'whole-word matches within the limit', errs.join('; '));
    else ok('contract: every phrase result holds the words asked for');
  }

  if (verse) {
    const errs = [];
    if (verse.value !== gematria(verse.text)) errs.push(`value ${verse.value}, recomputed ${gematria(verse.text)}`);
    if (verse.letterCount !== hebrewLetters(verse.text).length) errs.push(`letterCount ${verse.letterCount}, recomputed ${hebrewLetters(verse.text).length}`);
    if (verse.wordCount !== (verse.words?.length ?? -1)) errs.push(`wordCount ${verse.wordCount}, words.length ${verse.words?.length}`);
    for (const w of verse.words ?? []) {
      if (w.value !== gematria(w.word)) errs.push(`word "${w.word}" value ${w.value}, recomputed ${gematria(w.word)}`);
    }
    if (errs.length) fail('contract: verse value, letterCount and word values recompute', 'GET /v1/verse?ref=Genesis 1:1', 'value/letterCount/word values match our own gematria', errs.slice(0, 4).join('; '));
    else ok('contract: verse value, letterCount and word values recompute');
  }

  const dafCheck = async (name, path, expected) => {
    const res = await get(path);
    if (res.status !== 200 || !res.json) return fail(name, `GET ${path}`, `daf ${expected.en} ${expected.daf}`, `status ${res.status} ${trunc(res.text)}`);
    const d = res.json.daf;
    const en = String(d?.en ?? '').toLowerCase();
    const slug = String(d?.tractate ?? '').toLowerCase();
    const wanted = expected.en.toLowerCase();
    if (d?.daf === expected.daf && (en === wanted || slug === wanted)) ok(name);
    else fail(name, `GET ${path}`, `daf ${expected.en} ${expected.daf}`, `daf ${d?.en} ${d?.daf}`);
  };
  await dafCheck('contract: daf for 2026-12-24 is Temurah 4', '/v1/daf?date=2026-12-24', { en: 'Temurah', daf: 4 });
  await dafCheck('contract: daf for 2020-01-05 is Berachos 2', '/v1/daf?date=2020-01-05', { en: 'Berachos', daf: 2 });
  await dafCheck('contract: daf for 2020-01-04 is Niddah 73', '/v1/daf?date=2020-01-04', { en: 'Niddah', daf: 73 });

  const todayIso = new Date().toISOString().slice(0, 10);
  const expectedToday = dafForDate(todayIso);
  await dafCheck(`contract: today (${todayIso}) matches the contract cycle arithmetic`, `/v1/daf?date=${todayIso}&tz=UTC`, expectedToday);
  {
    const wrapped = addDays(todayIso, CYCLE_DAYS);
    const a = await get(`/v1/daf?date=${todayIso}&tz=UTC`);
    const b = await get(`/v1/daf?date=${wrapped}&tz=UTC`);
    if (a.status === 200 && b.status === 200 && a.json?.daf && b.json?.daf && a.json.daf.daf === b.json.daf.daf && a.json.daf.en === b.json.daf.en) {
      ok(`contract: daf wraps every ${CYCLE_DAYS} days`);
    } else {
      fail(`contract: daf wraps every ${CYCLE_DAYS} days`, `GET /v1/daf?date=${todayIso} and date=${wrapped}`, 'the same daf for both dates', `a ${trunc(a.json?.daf)} came, b ${trunc(b.json?.daf)}`);
    }
  }
  {
    const res = await get(`/v1/today?date=${todayIso}&tz=UTC`);
    const d = res.json?.daf;
    if (res.status === 200 && d && d.daf === expectedToday.daf && String(d.en).toLowerCase() === expectedToday.en.toLowerCase()) {
      ok('contract: today\'s daf equals the contract cycle arithmetic');
    } else {
      fail('contract: today\'s daf equals the contract cycle arithmetic', `GET /v1/today?date=${todayIso}&tz=UTC`, `${expectedToday.en} ${expectedToday.daf}`, `status ${res.status} ${trunc(d ?? res.text)}`);
    }
  }

  // ---------- English ----------
  const ENGLISH_BY_REF = {
    'Genesis 1:1': 'In the beginning God created the heaven and the earth.',
    'Genesis 1:2': 'Now the earth was unformed and void, and darkness was upon the face of the deep; and the spirit of God hovered over the face of the waters.',
    'Psalms 23:1': 'A Psalm of David. The LORD is my shepherd; I shall not want.',
  };

  const englishProblem = (ref, english) => {
    if (!isStr(english) || !english.trim()) return `missing English${ref ? ` for ${ref}` : ''}`;
    const want = ref ? ENGLISH_BY_REF[ref] : undefined;
    if (want !== undefined && english !== want) return `English for ${ref} is ${trunc(english, 180)}, expected ${trunc(want, 180)}`;
    return null;
  };

  const checkMatchEnglish = (m, where, sent, failures) => {
    const ref = isObj(m?.source) && isStr(m.source.en) ? m.source.en : null;
    const why = englishProblem(ref, m?.english);
    if (why) failures.push({ sent: `${sent} (${where})`, came: why });
  };

  const checkPageMatchEnglish = (m, where, sent, failures) => {
    if (!isObj(m)) return;
    const fromPasuk = isStr(m.where) && m.where.includes(':');
    if (fromPasuk) {
      const why = englishProblem(m.where, m.english);
      if (why) failures.push({ sent: `${sent} (${where})`, came: why });
    } else if (m.english !== undefined) {
      failures.push({ sent: `${sent} (${where})`, came: `a match from the daf has English: ${trunc(m.english, 120)}` });
    }
  };

  const findByRef = (list, ref) =>
    (Array.isArray(list) ? list : []).find((m) => isObj(m?.source) && m.source.en === ref);

  {
    const failures = [];
    for (const [ref, want] of Object.entries(ENGLISH_BY_REF)) {
      const path = `/v1/verse?ref=${enc(ref)}`;
      const res = await get(path);
      if (res.status !== 200 || !isObj(res.json)) {
        failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
        continue;
      }
      if (res.json.english !== want) {
        failures.push({ sent: `GET ${path}`, came: `english ${trunc(res.json.english)}, expected ${trunc(want)}` });
      }
    }
    aggregate('english: /v1/verse gives the JPS 1917 text for Genesis 1:1, Genesis 1:2 and Psalms 23:1', failures, 'english equals the JPS 1917 text of the verse');
  }

  {
    const failures = [];
    for (const [ref, count] of [['Genesis 1:1-3', 3], ['Psalms 23', 6]]) {
      const path = `/v1/verse?ref=${enc(ref)}`;
      const res = await get(path);
      const sent = `GET ${path}`;
      const body = res.json;
      if (res.status !== 200 || !isObj(body) || !Array.isArray(body.verses)) {
        failures.push({ sent, came: `status ${res.status} ${trunc(res.text)}` });
        continue;
      }
      if (body.verses.length !== count || body.verseCount !== count) failures.push({ sent, came: `verseCount ${body.verseCount}, ${body.verses.length} verses, expected ${count}` });
      const total = body.verses.reduce((sum, v) => sum + gematria(v.text ?? ''), 0);
      if (body.value !== total) failures.push({ sent, came: `value ${body.value}, the verses add up to ${total}` });
      body.verses.forEach((v, i) => {
        if (v.value !== gematria(v.text ?? '')) failures.push({ sent, came: `verses[${i}] value ${v.value}` });
        if (!isStr(v.english) || !v.english.trim()) failures.push({ sent, came: `verses[${i}] has no English` });
      });
    }
    aggregate('passage: a range and a whole chapter give every pasuk, its value and the right total', failures, 'each pasuk with value and English, and value equal to their sum');
  }

  {
    const failures = [];
    for (const [ref, status] of [['Psalms 119', 400], ['Genesis 1:30-40', 400]]) {
      const path = `/v1/verse?ref=${enc(ref)}`;
      const res = await get(path);
      if (res.status !== status || !isStr(res.json?.error?.message) || !isStr(res.json?.error?.hint)) {
        failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
      }
    }
    aggregate('passage: too long or past the chapter end is refused with a hint', failures, 'an error with a message and a hint');
  }

  {
    const failures = [];
    const path = '/v1/lookup?q=2701';
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const matches = Array.isArray(res.json.matches) ? res.json.matches : [];
      matches.forEach((m, i) => checkMatchEnglish(m, `matches[${i}]`, `GET ${path}`, failures));
      const g11 = findByRef(matches, 'Genesis 1:1');
      if (!g11) failures.push({ sent: `GET ${path}`, came: 'Genesis 1:1 is not among the matches for 2701' });
      else if (g11.english !== ENGLISH_BY_REF['Genesis 1:1']) failures.push({ sent: `GET ${path}`, came: `Genesis 1:1 English is ${trunc(g11.english)}` });
    }
    aggregate('english: lookup of 2701 shows Genesis 1:1 with its JPS 1917 English', failures, 'every match carries English and Genesis 1:1 has the exact text');
  }

  {
    const failures = [];
    const path = `/v1/solve?equation=${enc('? = 2701')}`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const matches = Array.isArray(res.json.matches) ? res.json.matches : [];
      matches.forEach((m, i) => checkMatchEnglish(m, `matches[${i}]`, `GET ${path}`, failures));
      const g11 = findByRef(matches, 'Genesis 1:1');
      if (!g11) failures.push({ sent: `GET ${path}`, came: 'Genesis 1:1 is not among the matches' });
      else if (g11.english !== ENGLISH_BY_REF['Genesis 1:1']) failures.push({ sent: `GET ${path}`, came: `Genesis 1:1 English is ${trunc(g11.english)}` });
    }
    aggregate('english: solve matches carry English and Genesis 1:1 is right', failures, 'every match carries English and Genesis 1:1 has the exact text');
  }

  {
    const failures = [];
    const path = `/v1/baal-haturim?ref=${enc('Genesis 1:1')}`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const items = Array.isArray(res.json.items) ? res.json.items : [];
      if (items.length === 0) failures.push({ sent: `GET ${path}`, came: 'no comment on Genesis 1:1' });
      items.forEach((it, i) => {
        const ref = isObj(it?.source) && isStr(it.source.en) ? it.source.en : null;
        const why = englishProblem(ref, it?.english);
        if (why) failures.push({ sent: `GET ${path} (items[${i}])`, came: why });
      });
    }
    aggregate('english: Baal HaTurim comments carry the English of their own pasuk', failures, 'every item has English and Genesis 1:1 has the exact text');
  }

  {
    const failures = [];
    const path = `/v1/connect?names=${enc('אברהם,שרה')}`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      (res.json.sumMatches ?? []).forEach((m, i) => checkMatchEnglish(m, `sumMatches[${i}]`, `GET ${path}`, failures));
      (res.json.bridges ?? []).forEach((b, bi) =>
        (b.matches ?? []).forEach((m, i) => checkMatchEnglish(m, `bridges[${bi}].matches[${i}]`, `GET ${path}`, failures)),
      );
    }
    aggregate('english: connect matches carry the English of the pasuk they stand in', failures, 'every match carries its pasuk English');
  }

  {
    const failures = [];
    const path = `/v1/combine?names=${enc('אברהם,שרה')}&parsha=bereshit`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      (res.json.results ?? []).forEach((m, i) => checkMatchEnglish(m, `results[${i}]`, `GET ${path}`, failures));
    }
    aggregate('english: combine results carry the English of their pasuk', failures, 'every result carries its pasuk English');
  }

  const crossCheckVerse = async (ref, english, failures, sent) => {
    const path = `/v1/verse?ref=${enc(ref)}`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent, came: `GET ${path} gave status ${res.status} ${trunc(res.text)}` });
    } else if (res.json.english !== english) {
      failures.push({ sent, came: `English here ${trunc(english)}, /v1/verse gives ${trunc(res.json.english)}` });
    }
  };

  {
    const failures = [];
    const path = `/v1/name-pasuk?name=${enc('משה')}`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const verses = Array.isArray(res.json.verses) ? res.json.verses : [];
      if (verses.length === 0) failures.push({ sent: `GET ${path}`, came: 'no pesukim' });
      verses.forEach((v, i) => {
        const ref = isObj(v?.source) && isStr(v.source.en) ? v.source.en : null;
        const why = englishProblem(ref, v?.english);
        if (why) failures.push({ sent: `GET ${path} (verses[${i}])`, came: why });
      });
      if (verses[0]?.source?.en) await crossCheckVerse(verses[0].source.en, verses[0].english, failures, `GET ${path} verse 0`);
    }
    aggregate('english: name-pasuk verses carry their English and agree with /v1/verse', failures, 'every verse has English and verse 0 matches /v1/verse');
  }

  {
    const failures = [];
    const path = `/v1/acrostic?letters=${enc('אלול')}&end=first`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const verses = Array.isArray(res.json.verses) ? res.json.verses : [];
      if (verses.length === 0) failures.push({ sent: `GET ${path}`, came: 'no pesukim' });
      verses.forEach((v, i) => {
        const ref = isObj(v?.source) && isStr(v.source.en) ? v.source.en : null;
        const why = englishProblem(ref, v?.english);
        if (why) failures.push({ sent: `GET ${path} (verses[${i}])`, came: why });
      });
      if (verses[0]?.source?.en) await crossCheckVerse(verses[0].source.en, verses[0].english, failures, `GET ${path} verse 0`);
    }
    aggregate('english: acrostic verses carry their English and agree with /v1/verse', failures, 'every verse has English and verse 0 matches /v1/verse');
  }

  {
    const failures = [];
    const path = `/v1/simcha?names=${enc('משה')}&date=2026-12-24`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const j = res.json;
      (j.pesukim ?? []).forEach((p, pi) =>
        (p.verses ?? []).forEach((v, vi) => {
          const ref = isObj(v?.source) && isStr(v.source.en) ? v.source.en : null;
          const why = englishProblem(ref, v?.english);
          if (why) failures.push({ sent: `GET ${path} (pesukim[${pi}].verses[${vi}])`, came: why });
        }),
      );
      (j.tanachMatches ?? []).forEach((m, i) => checkMatchEnglish(m, `tanachMatches[${i}]`, `GET ${path}`, failures));
      (j.parshaMatches ?? []).forEach((g, gi) =>
        (g.matches ?? []).forEach((m, i) => checkPageMatchEnglish(m, `parshaMatches[${gi}].matches[${i}]`, `GET ${path}`, failures)),
      );
      (j.dafMatches ?? []).forEach((m, i) => checkPageMatchEnglish(m, `dafMatches[${i}]`, `GET ${path}`, failures));
    }
    aggregate('english: simcha pesukim, parsha matches and Tanach matches carry English', failures, 'every pasuk and pasuk match has its English');
  }

  {
    const failures = [];
    const path = '/v1/daf?date=2026-12-24';
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const j = res.json;
      (j.matches ?? []).forEach((m, i) => checkPageMatchEnglish(m, `matches[${i}]`, `GET ${path}`, failures));
      (j.bridges ?? []).forEach((b, bi) => {
        checkPageMatchEnglish(b.onDaf, `bridges[${bi}].onDaf`, `GET ${path}`, failures);
        checkPageMatchEnglish(b.inParsha, `bridges[${bi}].inParsha`, `GET ${path}`, failures);
      });
    }
    aggregate('english: daf bridges give the parsha side English and never the daf side', failures, 'inParsha has English, onDaf and Gemara matches have none');
  }

  {
    const failures = [];
    const path = '/v1/today?date=2026-12-24&tz=UTC&q=2701';
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      const j = res.json;
      (j.hebrew?.yearMatches ?? []).forEach((m, i) => checkMatchEnglish(m, `hebrew.yearMatches[${i}]`, `GET ${path}`, failures));
      if (isObj(j.find)) {
        checkPageMatchEnglish(j.find.onDaf, 'find.onDaf', `GET ${path}`, failures);
        checkPageMatchEnglish(j.find.inParsha, 'find.inParsha', `GET ${path}`, failures);
      }
      if (isObj(j.personal)) {
        const g11 = findByRef(j.personal.inTanach, 'Genesis 1:1');
        (j.personal.inTanach ?? []).forEach((m, i) => checkMatchEnglish(m, `personal.inTanach[${i}]`, `GET ${path}`, failures));
        (j.personal.inParsha ?? []).forEach((m, i) => checkPageMatchEnglish(m, `personal.inParsha[${i}]`, `GET ${path}`, failures));
        (j.personal.onDaf ?? []).forEach((m, i) => checkPageMatchEnglish(m, `personal.onDaf[${i}]`, `GET ${path}`, failures));
        if (!g11) failures.push({ sent: `GET ${path}`, came: 'Genesis 1:1 is not among the personal matches for 2701' });
        else if (g11.english !== ENGLISH_BY_REF['Genesis 1:1']) failures.push({ sent: `GET ${path}`, came: `Genesis 1:1 English is ${trunc(g11.english)}` });
      } else {
        failures.push({ sent: `GET ${path}`, came: 'no personal matches for q=2701' });
      }
    }
    aggregate('english: today year matches, personal Tanach matches and parsha sides carry English', failures, 'Genesis 1:1 is exact and every pasuk match has English');
  }

  {
    const failures = [];
    const path = `/v1/simcha?names=${enc('משה')}&date=2026-12-24&occasion=birthday&age=12`;
    const res = await get(path);
    if (res.status !== 200 || !isObj(res.json)) {
      failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
    } else if (!isObj(res.json.tehillim)) {
      failures.push({ sent: `GET ${path}`, came: 'no tehillim for a birthday' });
    } else {
      const t = res.json.tehillim;
      if (t.kapitel !== 13) failures.push({ sent: `GET ${path}`, came: `kapitel ${t.kapitel}, expected 13` });
      if (!isStr(t.firstVerseEnglish) || !t.firstVerseEnglish.trim()) {
        failures.push({ sent: `GET ${path}`, came: 'firstVerseEnglish is missing' });
      } else {
        await crossCheckVerse('Psalms 13:1', t.firstVerseEnglish, failures, `GET ${path} tehillim`);
      }
    }
    aggregate('english: a birthday kapitel Tehillim carries the English of its first verse', failures, 'firstVerseEnglish is present and agrees with /v1/verse?ref=Psalms 13:1');
  }

  // ---------- English spelling ----------
  {
    const failures = [];
    const cases = [
      { path: `/v1/lookup?q=${enc('Moshe')}`, typed: 'Moshe', used: 'משה', value: 345 },
      { path: `/v1/lookup?q=${enc('Sarah')}`, typed: 'Sarah', used: 'שרה', value: 505 },
    ];
    for (const c of cases) {
      const res = await get(c.path);
      if (res.status !== 200 || !isObj(res.json)) {
        failures.push({ sent: `GET ${c.path}`, came: `status ${res.status} ${trunc(res.text)}` });
        continue;
      }
      const body = res.json;
      if (body.value !== c.value) failures.push({ sent: `GET ${c.path}`, came: `value ${body.value}, expected ${c.value}` });
      if (body.text !== c.used) failures.push({ sent: `GET ${c.path}`, came: `text ${trunc(body.text)}, expected ${c.used}` });
      const a = Array.isArray(body.assumed) ? body.assumed[0] : undefined;
      if (!isObj(a)) { failures.push({ sent: `GET ${c.path}`, came: 'assumed is missing' }); continue; }
      if (a.typed !== c.typed) failures.push({ sent: `GET ${c.path}`, came: `assumed.typed ${trunc(a.typed)}, expected ${c.typed}` });
      if (a.used !== c.used) failures.push({ sent: `GET ${c.path}`, came: `assumed.used ${trunc(a.used)}, expected ${c.used}` });
      if (a.value !== c.value) failures.push({ sent: `GET ${c.path}`, came: `assumed.value ${a.value}, expected ${c.value}` });
      if (a.from !== 'name_list') failures.push({ sent: `GET ${c.path}`, came: `assumed.from ${a.from}, expected name_list` });
      if (!Array.isArray(a.others)) failures.push({ sent: `GET ${c.path}`, came: 'assumed.others is not an array' });
      const note = `Read "${c.typed}" as ${c.used} (${c.value}).`;
      if (!Array.isArray(body.notes) || !body.notes.some((n) => isStr(n) && n.includes(note))) {
        failures.push({ sent: `GET ${c.path}`, came: `notes missing ${note}` });
      }
    }
    aggregate('english names: lookup reads Moshe as משה (345) and Sarah as שרה (505) with assumed and a note', failures, 'value, text, assumed {typed, used, value, from: name_list, others} and the Read note');
  }

  {
    const failures = [];
    const cases = [
      { path: `/v1/breakdown?q=${enc('Moshe')}`, ok: (j) => j.text === 'משה' && j.standard?.total === 345 },
      { path: `/v1/name-pasuk?name=${enc('Sarah')}`, ok: (j) => j.name === 'שרה' && j.assumed?.[0]?.value === 505 },
      { path: `/v1/connect?names=${enc('Moshe, Sarah')}`, ok: (j) => j.assumed?.length === 2 && j.names?.[0]?.text === 'משה' && j.names?.[1]?.text === 'שרה' && j.sum === 345 + 505 },
      { path: `/v1/combine?names=${enc('Moshe, Sarah')}&parsha=bereshit`, ok: (j) => j.assumed?.length === 2 && j.names?.[0]?.text === 'משה' && j.names?.[1]?.text === 'שרה' },
      { path: `/v1/simcha?names=${enc('Moshe')}&date=2026-12-24`, ok: (j) => j.assumed?.[0]?.used === 'משה' },
      { path: `/v1/acrostic?letters=${enc('Elul')}&end=first`, ok: (j) => j.assumed?.[0]?.typed === 'Elul' },
      { path: `/v1/phrase?q=${enc('Moshe')}&limit=1`, ok: (j) => j.phrase === 'משה' && j.assumed?.[0]?.value === 345 },
      { path: `/v1/daf?q=${enc('Moshe')}&date=2026-12-24`, ok: (j) => j.assumed?.[0]?.value === 345 && j.query?.value === 345 },
      { path: `/v1/today?q=${enc('Sarah')}&date=2026-12-24&tz=UTC`, ok: (j) => j.assumed?.[0]?.value === 505 && j.personal?.value === 505 },
    ];
    for (const c of cases) {
      const res = await get(c.path);
      if (res.status !== 200 || !isObj(res.json)) {
        failures.push({ sent: `GET ${c.path}`, came: `status ${res.status} ${trunc(res.text)}` });
        continue;
      }
      if (!c.ok(res.json)) failures.push({ sent: `GET ${c.path}`, came: `unexpected body ${trunc(res.json)}` });
      const errs = [];
      vAssumed(res.json, 'body', errs);
      if (errs.length) failures.push({ sent: `GET ${c.path}`, came: errs.slice(0, 3).join('; ') });
    }
    aggregate('english names: every endpoint that takes a name or word reads English and returns assumed', failures, 'each endpoint answers the Hebrew spelling and carries a valid assumed item');
  }

  {
    const failures = [];
    const cases = [
      { name: 'lookup', path: `/v1/lookup?q=${enc('משה')}` },
      { name: 'breakdown', path: `/v1/breakdown?q=${enc('משה')}` },
      { name: 'name-pasuk', path: `/v1/name-pasuk?name=${enc('שרה')}` },
      { name: 'connect', path: `/v1/connect?names=${enc('אברהם,שרה')}` },
      { name: 'combine', path: `/v1/combine?names=${enc('אברהם,שרה')}&parsha=bereshit` },
      { name: 'simcha', path: `/v1/simcha?names=${enc('משה')}&date=2026-12-24` },
      { name: 'acrostic', path: `/v1/acrostic?letters=${enc('אלול')}&end=first` },
      { name: 'phrase', path: `/v1/phrase?q=${enc('משה')}&limit=1` },
      { name: 'daf', path: `/v1/daf?q=${enc('משה')}&date=2026-12-24` },
      { name: 'today', path: `/v1/today?q=${enc('משה')}&date=2026-12-24&tz=UTC` },
    ];
    for (const c of cases) {
      const res = await get(c.path);
      if (res.status !== 200 || !isObj(res.json)) {
        failures.push({ sent: `GET ${c.path}`, came: `status ${res.status} ${trunc(res.text)}` });
        continue;
      }
      if (res.json.assumed !== undefined) failures.push({ sent: `GET ${c.path}`, came: `Hebrew input got assumed ${trunc(res.json.assumed)}` });
      if (Array.isArray(res.json.notes) && res.json.notes.some((n) => isStr(n) && n.startsWith('Read "'))) {
        failures.push({ sent: `GET ${c.path}`, came: 'Hebrew input got a Read note' });
      }
    }
    aggregate('english names: Hebrew input carries no assumed and no Read note', failures, 'assumed is absent for every Hebrew input');
  }

  {
    const failures = [];
    const bad = [
      `/v1/lookup?q=${enc('Moshe1')}`,
      `/v1/lookup?q=${enc('משהa')}`,
      `/v1/lookup?q=${enc('!!!')}`,
      `/v1/breakdown?q=${enc('abc123')}`,
      `/v1/name-pasuk?name=${enc('abc123')}`,
      `/v1/connect?names=${enc('Moshe, abc123')}`,
      `/v1/combine?names=${enc('Moshe, abc123')}&parsha=bereshit`,
      `/v1/simcha?names=${enc('abc123')}&date=2026-12-24`,
      `/v1/solve?equation=${enc('Moshe + ? = תורה')}`,
      `/v1/skips?word=${enc('Moshe')}&book=genesis`,
    ];
    for (const path of bad) {
      const res = await get(path);
      const reason = checkHostile(res);
      if (reason) failures.push({ sent: `GET ${path}`, came: reason });
      else if (res.status !== 400) failures.push({ sent: `GET ${path}`, came: `status ${res.status}, expected 400` });
    }
    aggregate('english names: mixed letters, digits with letters, empty text, solve and skips stay errors', failures, '400 with the documented error shape');
  }

  {
    const failures = [];
    const paths = [
      '/v1/lookup?q=2701',
      `/v1/solve?equation=${enc('? = 2701')}`,
      `/v1/connect?names=${enc('משה,תורה')}`,
      `/v1/combine?names=${enc('אברהם,שרה')}&parsha=bereshit`,
      `/v1/name-pasuk?name=${enc('משה')}`,
      `/v1/simcha?names=${enc('משה')}&date=2026-12-24&occasion=birthday&age=12`,
      `/v1/acrostic?letters=${enc('אלול')}`,
      `/v1/phrase?q=${enc('בראשית')}`,
      `/v1/verse?ref=${enc('Genesis 1:1')}`,
      `/v1/verse?ref=${enc('Genesis 1:1-3')}`,
      `/v1/baal-haturim?ref=${enc('Genesis 1:1')}`,
      '/v1/daf?date=2026-12-24',
      '/v1/today?q=2701',
    ];
    for (const base of paths) {
      const path = `${base}&english=false`;
      const res = await get(path);
      if (res.status !== 200 || !isObj(res.json)) failures.push({ sent: `GET ${path}`, came: `status ${res.status} ${trunc(res.text)}` });
      else if (/"(english|firstVerseEnglish)":/.test(res.text)) failures.push({ sent: `GET ${path}`, came: 'an English field is still in the answer' });
    }
    aggregate('english: english=false leaves every English field out on every endpoint', failures, '200 with no english or firstVerseEnglish');
    const bad = `/v1/lookup?q=2701&english=maybe`;
    const res = await get(bad);
    if (res.status === 400 && isStr(res.json?.error?.hint)) ok('english: a value other than true or false is a 400');
    else fail('english: a value other than true or false is a 400', `GET ${bad}`, 'status 400 with a hint', `status ${res.status} ${trunc(res.text)}`);
  }

  // ---------- MCP ----------
  const mcpHeaders = (extra = {}) => ({
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${key}`,
    ...extra,
  });
  const mcpPost = async (payload, { raw } = {}) => {
    const body = raw !== undefined ? raw : JSON.stringify(payload);
    const res = await request(mcpBase, '/mcp', { method: 'POST', headers: mcpHeaders(), body });
    return { res, rpc: parseMcp(res) };
  };
  let mcpId = 1;

  {
    const { res, rpc } = await mcpPost({
      jsonrpc: '2.0', id: mcpId++, method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'hostile-check', version: '1.0' } },
    });
    const r = rpc?.result;
    if (res.status === 200 && isObj(r) && isStr(r.protocolVersion) && isObj(r.capabilities) && isObj(r.serverInfo)) {
      ok('mcp: initialize answers with protocolVersion, capabilities and serverInfo');
    } else {
      fail('mcp: initialize answers with protocolVersion, capabilities and serverInfo', 'POST /mcp initialize', 'result {protocolVersion, capabilities, serverInfo}', `status ${res.status} ${trunc(res.text)}`);
    }
  }

  let toolNames = [];
  {
    const { res, rpc } = await mcpPost({ jsonrpc: '2.0', id: mcpId++, method: 'tools/list', params: {} });
    const tools = rpc?.result?.tools;
    if (res.status !== 200 || !Array.isArray(tools)) {
      fail('mcp: tools/list returns 15 described tools', 'POST /mcp tools/list', '15 tools each with description > 100 chars and described parameters', `status ${res.status} ${trunc(res.text)}`);
    } else {
      toolNames = tools.map((t) => t.name);
      const errs = [];
      if (tools.length !== 15) errs.push(`got ${tools.length} tools`);
      if (new Set(toolNames).size !== toolNames.length) errs.push('duplicate tool names');
      for (const t of tools) {
        if (!isStr(t.description) || t.description.length <= 100) errs.push(`${t.name}: description length ${t.description?.length ?? 0}`);
        const props = t.inputSchema?.properties;
        if (!isObj(props) || Object.keys(props).length === 0) errs.push(`${t.name}: no parameters declared`);
        else {
          for (const [pn, pv] of Object.entries(props)) {
            if (!isObj(pv) || !isStr(pv.description) || !pv.description.trim()) errs.push(`${t.name}.${pn}: no description`);
          }
        }
      }
      if (errs.length) fail('mcp: tools/list returns 15 described tools', 'POST /mcp tools/list', '15 tools, description > 100 chars, every parameter described', errs.slice(0, 6).join('; '));
      else ok('mcp: tools/list returns 15 described tools');

      const englishTools = [
        'gematria_lookup',
        'solve_gematria_equation',
        'connect_names',
        'combine_names',
        'name_pasuk',
        'simcha_vort',
        'find_acrostic',
        'find_phrase',
        'explore_verse',
        'match_daf_yomi',
        'gematria_today',
        'search_baal_haturim',
      ];
      const englishErrs = [];
      for (const toolName of englishTools) {
        const tool = tools.find((t) => t.name === toolName);
        if (!tool) englishErrs.push(`${toolName}: missing`);
        else if (!isStr(tool.description) || !/English/.test(tool.description) || !tool.description.includes('JPS 1917')) {
          englishErrs.push(`${toolName}: description does not say the results carry the JPS 1917 English`);
        }
      }
      if (englishErrs.length) fail('mcp: tools that return English say so in their description', 'POST /mcp tools/list', 'each English-returning tool names the English translation in its description', englishErrs.slice(0, 4).join('; '));
      else ok('mcp: tools that return English say so in their description');
    }
  }

  const goodArgs = {
    gematria_lookup: { q: 'בראשית' },
    gematria_breakdown: { q: 'משה' },
    check_gematria_claim: { claim: 'משיח = נחש' },
    solve_gematria_equation: { equation: 'משה + ? = תורה' },
    connect_names: { names: 'אברהם,שרה' },
    combine_names: { names: 'אברהם,שרה', parsha: 'bereshit' },
    name_pasuk: { name: 'משה' },
    simcha_vort: { names: 'משה', date: '2026-12-24' },
    find_acrostic: { letters: 'אלול', end: 'first' },
    find_phrase: { q: 'בראשית' },
    find_letter_skips: { word: 'בראשית', book: 'genesis' },
    explore_verse: { ref: 'Genesis 1:1' },
    match_daf_yomi: { date: '2026-12-24' },
    gematria_today: {},
    search_baal_haturim: { ref: 'Genesis 1:1' },
  };
  const badArgs = {
    gematria_lookup: { q: 'abc123' },
    gematria_breakdown: { q: 'abc123' },
    check_gematria_claim: { claim: 'hello world' },
    solve_gematria_equation: { equation: 'hello' },
    connect_names: { names: 'abc123' },
    combine_names: { names: 'abc123', parsha: 'bereshit' },
    name_pasuk: { name: 'abc123' },
    simcha_vort: { names: 'abc123' },
    find_acrostic: { letters: 'abc123' },
    find_phrase: { q: 'abc123' },
    find_letter_skips: { word: 'abc', book: 'nope' },
    explore_verse: { ref: 'Genesis 99:99' },
    match_daf_yomi: { date: '2026-02-30' },
    gematria_today: { date: '2026-02-30' },
    search_baal_haturim: { ref: 'Genesis 99:99' },
  };
  const toolCall = async (name, args) => {
    const { res, rpc } = await mcpPost({ jsonrpc: '2.0', id: mcpId++, method: 'tools/call', params: { name, arguments: args } });
    return { res, rpc };
  };
  const resultText = (rpc) => {
    const content = rpc?.result?.content;
    if (!Array.isArray(content)) return '';
    return content.map((c) => (isStr(c?.text) ? c.text : '')).join(' ').trim();
  };
  const actionableError = (res, rpc) => {
    if (res.status >= 500 || res.status === 0) return false;
    if (rpc === undefined) return false;
    if (isObj(rpc.error) && isStr(rpc.error.message) && rpc.error.message.trim()) return true;
    if (rpc.result?.isError === true && resultText(rpc).length > 0) return true;
    return false;
  };

  const goodOk = (res, rpc) => {
    const text = resultText(rpc);
    return res.status === 200 && rpc?.result && rpc.result.isError !== true && ((isStr(text) && text.length > 0) || isObj(rpc.result.structuredContent));
  };
  for (const name of Object.keys(goodArgs)) {
    let args = goodArgs[name];
    let { res, rpc } = await toolCall(name, args);
    if (!goodOk(res, rpc) && isStr(args.names)) {
      args = { ...args, names: args.names.split(/[,+]/).map((n) => n.trim()).filter(Boolean) };
      ({ res, rpc } = await toolCall(name, args));
    }
    if (goodOk(res, rpc)) {
      ok(`mcp: tool ${name} answers a good call`);
    } else {
      fail(`mcp: tool ${name} answers a good call`, `POST /mcp tools/call ${name} ${JSON.stringify(goodArgs[name])}`, 'result with content text and no isError', `status ${res.status} ${trunc(res.text)}`);
    }
  }
  {
    const failures = [];
    const calls = [
      ['explore_verse', { ref: 'Genesis 1:1' }],
      ['gematria_lookup', { q: '2701' }],
    ];
    for (const [name, args] of calls) {
      const { res, rpc } = await toolCall(name, args);
      const text = resultText(rpc);
      if (res.status !== 200 || !text.includes(ENGLISH_BY_REF['Genesis 1:1'])) {
        failures.push({ sent: `POST /mcp tools/call ${name} ${JSON.stringify(args)}`, came: `text ${trunc(text)}` });
      }
    }
    aggregate('mcp: rendered text shows the JPS 1917 English of Genesis 1:1 beside the Hebrew', failures, 'tool text contains the exact Genesis 1:1 English');
  }
  {
    const args = { ref: 'Genesis 1:1', english: false };
    const { res, rpc } = await toolCall('explore_verse', args);
    const text = resultText(rpc);
    const name = 'mcp: english=false leaves the English out of the rendered text';
    if (res.status === 200 && rpc?.result?.isError !== true && text && !text.includes(ENGLISH_BY_REF['Genesis 1:1'])) ok(name);
    else fail(name, `POST /mcp tools/call explore_verse ${JSON.stringify(args)}`, 'a good answer with no English', `status ${res.status} ${trunc(text || res.text)}`);
  }
  for (const name of Object.keys(badArgs)) {
    const { res, rpc } = await toolCall(name, badArgs[name]);
    if (actionableError(res, rpc)) {
      ok(`mcp: tool ${name} returns an actionable error for a bad argument`);
    } else {
      fail(`mcp: tool ${name} returns an actionable error for a bad argument`, `POST /mcp tools/call ${name} ${JSON.stringify(badArgs[name])}`, 'isError result with readable text, or a JSON-RPC error', `status ${res.status} ${trunc(res.text)}`);
    }
  }
  {
    const { res, rpc } = await toolCall('no_such_tool_zzz', {});
    if (actionableError(res, rpc)) ok('mcp: unknown tool returns an error, not a crash');
    else fail('mcp: unknown tool returns an error, not a crash', 'POST /mcp tools/call name=no_such_tool_zzz', 'JSON-RPC error or isError result', `status ${res.status} ${trunc(res.text)}`);
  }
  {
    const { res, rpc } = await mcpPost(undefined, { raw: '{ "jsonrpc": "2.0", ' });
    const err = rpc?.error;
    if ((res.status === 200 || res.status === 400) && isObj(err) && err.code === -32700) {
      ok('mcp: malformed JSON returns a JSON-RPC parse error');
    } else {
      fail('mcp: malformed JSON returns a JSON-RPC parse error', 'POST /mcp body \'{ "jsonrpc": "2.0", \'', 'JSON-RPC error code -32700', `status ${res.status} ${trunc(res.text)}`);
    }
  }
  {
    const batch = [
      { jsonrpc: '2.0', id: mcpId++, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'hostile-check', version: '1.0' } } },
      { jsonrpc: '2.0', id: mcpId++, method: 'tools/list', params: {} },
    ];
    const { res, rpc } = await mcpPost(batch);
    const validArray = Array.isArray(rpc) && rpc.length === 2 && rpc.every((r) => r.jsonrpc === '2.0' && ('result' in r || 'error' in r));
    const validError = isObj(rpc) && isObj(rpc.error) && isNum(rpc.error.code);
    if (res.status < 500 && res.status !== 0 && (validArray || validError)) ok('mcp: batch request is answered or refused cleanly');
    else fail('mcp: batch request is answered or refused cleanly', 'POST /mcp batch [initialize, tools/list]', 'JSON-RPC batch response array or JSON-RPC error', `status ${res.status} ${trunc(res.text)}`);
  }
  {
    const res = await request(mcpBase, '/mcp', { method: 'GET', headers: { Accept: 'text/event-stream', Authorization: `Bearer ${key}` } });
    if (res.status === 405) ok('mcp: GET /mcp with a key is 405');
    else fail('mcp: GET /mcp with a key is 405', 'GET /mcp', '405', `status ${res.status} ${trunc(res.text)}`);
  }

  // ---------- English spelling in MCP text ----------
  {
    const failures = [];
    const { res, rpc } = await toolCall('gematria_lookup', { q: 'Moshe' });
    const text = resultText(rpc);
    const sent = 'POST /mcp tools/call gematria_lookup {"q":"Moshe"}';
    if (res.status !== 200 || rpc?.result?.isError === true) {
      failures.push({ sent, came: `status ${res.status} ${trunc(res.text)}` });
    } else if (text.split('\n')[0] !== 'Read "Moshe" as משה (345).') {
      failures.push({ sent, came: `first line ${trunc(text.split('\n')[0])}` });
    }
    const assumed = rpc?.result?.structuredContent?.assumed;
    if (!Array.isArray(assumed) || assumed[0]?.used !== 'משה' || assumed[0]?.value !== 345) {
      failures.push({ sent, came: `structuredContent.assumed ${trunc(assumed)}` });
    }
    aggregate('mcp: gematria_lookup reads Moshe as משה (345) with the assumed line first and assumed in structuredContent', failures, 'first line Read "Moshe" as משה (345). and assumed used משה value 345');
  }
  {
    const failures = [];
    const { res, rpc } = await toolCall('name_pasuk', { name: 'Sarah' });
    const text = resultText(rpc);
    const sent = 'POST /mcp tools/call name_pasuk {"name":"Sarah"}';
    if (res.status !== 200 || rpc?.result?.isError === true) failures.push({ sent, came: `status ${res.status} ${trunc(res.text)}` });
    else if (text.split('\n')[0] !== 'Read "Sarah" as שרה (505).') failures.push({ sent, came: `first line ${trunc(text.split('\n')[0])}` });
    aggregate('mcp: name_pasuk reads Sarah as שרה (505) with the assumed line first', failures, 'first line Read "Sarah" as שרה (505).');
  }
  {
    const failures = [];
    const { res, rpc } = await toolCall('connect_names', { names: 'Moshe, Sarah' });
    const lines = resultText(rpc).split('\n').filter((line) => line.startsWith('Read "'));
    const sent = 'POST /mcp tools/call connect_names {"names":"Moshe, Sarah"}';
    if (res.status !== 200 || rpc?.result?.isError === true) failures.push({ sent, came: `status ${res.status} ${trunc(res.text)}` });
    else if (lines[0] !== 'Read "Moshe" as משה (345).' || lines[1] !== 'Read "Sarah" as שרה (505).') {
      failures.push({ sent, came: `Read lines ${trunc(lines.slice(0, 2).join(' | '))}` });
    }
    aggregate('mcp: connect_names puts each assumed name first, Moshe then Sarah', failures, 'Read "Moshe" as משה (345). then Read "Sarah" as שרה (505).');
  }
  {
    const failures = [];
    const { res, rpc } = await toolCall('gematria_lookup', { q: 'משה' });
    const text = resultText(rpc);
    const sent = 'POST /mcp tools/call gematria_lookup {"q":"משה"}';
    if (res.status !== 200 || rpc?.result?.isError === true) {
      failures.push({ sent, came: `status ${res.status} ${trunc(res.text)}` });
    } else {
      if (text.includes('Read "')) failures.push({ sent, came: `text ${trunc(text)}` });
      const assumed = rpc?.result?.structuredContent?.assumed;
      if (assumed !== undefined) failures.push({ sent, came: `assumed ${trunc(assumed)}` });
    }
    aggregate('mcp: Hebrew input has no assumed line and no assumed in structuredContent', failures, 'no Read line and no assumed field');
  }
  {
    const { rpc } = await mcpPost({ jsonrpc: '2.0', id: mcpId++, method: 'tools/list', params: {} });
    const tools = rpc?.result?.tools ?? [];
    const acceptsEnglish = [
      'gematria_lookup',
      'gematria_breakdown',
      'check_gematria_claim',
      'connect_names',
      'combine_names',
      'name_pasuk',
      'simcha_vort',
      'find_acrostic',
      'find_phrase',
      'match_daf_yomi',
      'gematria_today',
    ];
    const errs = [];
    for (const t of acceptsEnglish) {
      const tool = tools.find((x) => x.name === t);
      const d = tool?.description ?? '';
      if (!/English spelling is accepted/.test(d) || !/which spelling was assumed/.test(d)) {
        errs.push(`${t}: description does not say English is accepted and the assumed spelling told`);
      }
    }
    for (const t of ['solve_gematria_equation', 'find_letter_skips', 'search_baal_haturim']) {
      const tool = tools.find((x) => x.name === t);
      if (/English spelling is accepted/.test(tool?.description ?? '')) errs.push(`${t}: should stay Hebrew only`);
    }
    aggregate('mcp: tools that take a name say English spelling is accepted and the assumed spelling must be told', errs, 'each English-accepting tool description carries the sentence; solve and skips do not');
  }

  // ---------- Time ----------
  const times = [];
  let timeStatusFails = 0;
  for (let i = 0; i < 30; i++) {
    const t0 = performance.now();
    const res = await get(`/v1/lookup?q=${enc('משה')}`);
    times.push(performance.now() - t0);
    if (res.status !== 200) timeStatusFails++;
  }
  times.sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)];
  const worst = times[times.length - 1];
  const timeLine = `median ${median.toFixed(1)} ms, worst ${worst.toFixed(1)} ms (30 lookups)`;
  if (timeStatusFails > 0) {
    fail('time: 30 lookups answer 200', 'GET /v1/lookup?q=משה x30', 'all 200', `${timeStatusFails} non-200 answers, ${timeLine}`);
  } else if (worst > 3000) {
    fail('time: 30 lookups stay under 3 s', 'GET /v1/lookup?q=משה x30', 'worst <= 3000 ms', timeLine);
  } else if (worst > 500 || median > 500) {
    warn('time: 30 lookups', `${timeLine} — over the 500 ms warning line`);
  } else {
    ok(`time: 30 lookups stay under 3 s (${timeLine})`);
  }

  // ---------- Concurrency ----------
  {
    const paths = Object.values(apiRoutes).slice(0, 14);
    const jobs = [];
    for (let i = 0; i < 40; i++) {
      const p = paths[i % paths.length];
      const path = p === '/' || p === '/v1/openapi.json' ? `/v1/lookup?q=${enc('משה')}` : p;
      jobs.push(get(path));
    }
    const responses = await Promise.all(jobs);
    const bad = responses
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.status === 0 || r.status >= 500);
    if (bad.length === 0) {
      ok('concurrency: 40 requests at once, no 5xx');
    } else {
      const b = bad[0];
      fail('concurrency: 40 requests at once, no 5xx', `40 parallel GETs (request ${b.i}: ${paths[b.i % paths.length]})`, 'no 5xx and no network failure', `${bad.length} failed, first status ${b.r.status} ${trunc(b.r.text, 200)}`);
    }
  }

  return results;
}

function parseArgs(argv) {
  const out = { api: 'http://127.0.0.1:8787', mcp: 'http://127.0.0.1:8788', key: DEFAULT_KEY };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--api') out.api = argv[++i];
    else if (a === '--mcp') out.mcp = argv[++i];
    else if (a === '--key') out.key = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('Usage: check.mjs [--api URL] [--mcp URL] --key KEY (or set CLASS_KEY)');
      process.exit(0);
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.key) {
    console.error('A key is required: pass --key or set CLASS_KEY.');
    process.exit(1);
  }
  const results = await runChecks(args);
  let failed = 0;
  const lines = [];
  for (const r of results) {
    if (r.ok && r.warn) lines.push(`WARN ${r.name}: ${r.warn}`);
    else if (r.ok) lines.push(`PASS ${r.name}`);
    else {
      failed++;
      lines.push(`FAIL ${r.name} | sent: ${r.sent} | expected: ${r.expected} | came: ${r.came}`);
    }
  }
  lines.push(`${results.length - failed} passed, ${failed} failed`);
  // Exiting before a pipe has taken everything would drop the last lines.
  process.stdout.write(`${lines.join('\n')}\n`, () => process.exit(failed ? 1 : 0));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
