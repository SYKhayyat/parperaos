export const API_BASE = 'https://gematria-api.siachshai.online';
export const KEY_STORAGE = 'parperaos.key';
export const REQUEST_TIMEOUT_MS = 12000;
export function buildUrl(path, params = {}) {
    const url = new URL(path, API_BASE);
    for (const [name, value] of Object.entries(params)) {
        if (value === undefined || value === '')
            continue;
        url.searchParams.set(name, String(value));
    }
    return url.toString();
}
export const lookupUrl = (q) => buildUrl('/v1/lookup', { q });
export const breakdownUrl = (q) => buildUrl('/v1/breakdown', { q });
export const todayUrl = () => buildUrl('/v1/today');
function errorBody(body) {
    if (typeof body !== 'object' || body === null)
        return null;
    const error = body.error;
    if (typeof error !== 'object' || error === null)
        return null;
    const { code, message, hint } = error;
    if (typeof code !== 'string' || typeof message !== 'string' || typeof hint !== 'string')
        return null;
    return { code, message, hint };
}
export function problemFromResponse(status, body) {
    const fromApi = errorBody(body);
    if (status === 401) {
        return {
            code: fromApi?.code ?? 'unauthorized',
            message: 'המפתח חסר או שגוי.',
            hint: 'הזינו מפתח API תקין בתיבת המפתח ונסו שוב.',
            retryable: false,
        };
    }
    if (fromApi) {
        return { code: fromApi.code, message: fromApi.message, hint: fromApi.hint, retryable: status >= 500 };
    }
    if (status >= 500) {
        return { code: 'server', message: 'השרת לא ענה כמצופה.', hint: 'נסו שוב בעוד רגע.', retryable: true };
    }
    if (status === 404) {
        return { code: 'not_found', message: 'הכתובת לא נמצאה.', hint: 'בדקו את הכתובת ונסו שוב.', retryable: false };
    }
    return { code: `http_${status}`, message: 'הבקשה נכשלה.', hint: 'נסו שוב.', retryable: status === 429 };
}
export function problemFromNetwork(timedOut) {
    return timedOut
        ? { code: 'timeout', message: 'הרשת איטית מדי והבקשה לא הסתיימה.', hint: 'נסו שוב בעוד רגע.', retryable: true }
        : { code: 'network', message: 'אין חיבור אל ה-API.', hint: 'בדקו את החיבור ונסו שוב.', retryable: true };
}
export async function requestJson(path, params, key, options = {}) {
    const doFetch = options.fetch ?? globalThis.fetch;
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
    try {
        const response = await doFetch(buildUrl(path, params), {
            headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
            signal: controller.signal,
        });
        const body = await response.json().catch(() => null);
        if (!response.ok)
            return { ok: false, problem: problemFromResponse(response.status, body) };
        if (typeof body !== 'object' || body === null) {
            return { ok: false, problem: problemFromResponse(502, null) };
        }
        return { ok: true, data: body };
    }
    catch {
        return { ok: false, problem: problemFromNetwork(timedOut) };
    }
    finally {
        clearTimeout(timer);
    }
}
export function readStoredKey(storage) {
    return storage.getItem(KEY_STORAGE) ?? '';
}
export function writeStoredKey(storage, key) {
    if (key)
        storage.setItem(KEY_STORAGE, key);
    else
        storage.removeItem(KEY_STORAGE);
}
export function formatNumber(n) {
    const negative = n < 0;
    const digits = Math.abs(Math.trunc(n)).toString();
    const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return negative ? `-${grouped}` : grouped;
}
export function wordCountLabel(words) {
    if (words === 1)
        return 'מילה אחת';
    if (words === 2)
        return 'שתי מילים';
    if (words >= 3)
        return `${words} מילים`;
    return '';
}
export function viewMatch(m) {
    const kind = m.kind === 'verse' ? 'פסוק' : wordCountLabel(m.words);
    const detail = m.occurrences > 1 ? `${kind} · ${formatNumber(m.occurrences)} פעמים` : kind;
    return {
        phrase: m.text,
        value: m.value,
        valueText: formatNumber(m.value),
        sourceHe: m.source.he,
        sourceEn: m.source.en,
        detail,
        reading: m.reading ?? null,
        english: m.english ?? null,
    };
}
export function formatLetterPairs(letters) {
    return letters.map((l) => `${l.letter} ${formatNumber(l.value)}`).join(' · ');
}
export const PHRASE_PAGE = 20;
export function phraseSummary(p) {
    if (p.total === 0)
        return 'הביטוי אינו כתוב בתנ״ך.';
    const found = `${formatNumber(p.occurrences)} מופעים, ${formatNumber(p.total)} פסוקים.`;
    if (p.verses.length === 0 || p.verses.length === p.total)
        return found;
    return `${found} מוצגים ${formatNumber(p.offset + 1)}–${formatNumber(p.offset + p.verses.length)}.`;
}
export const TODAY_FIND_TERM = 'המציאה של היום';
export function findLine(find) {
    const half = (label, p) => `${label}: ${p.text} (${p.where})`;
    return `${half('על הדף', find.onDaf)} = ${formatNumber(find.value)} = ${half('בפרשה', find.inParsha)}`;
}
export function noteAttrs(note) {
    return /[\u0590-\u05EA]/.test(note) ? { dir: 'rtl', lang: 'he' } : { dir: 'ltr', lang: 'en' };
}
export function cardFromLookup(lookup, typed) {
    const top = lookup.matches[0] ?? lookup.appearsInTanach;
    return {
        name: lookup.text ?? typed.trim(),
        value: lookup.value,
        phrase: top ? top.text : '',
        source: top ? `${top.source.he} · ${top.source.en}` : '',
    };
}
export function wrapLines(text, maxWidth, measure, maxLines) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0 || maxLines < 1)
        return [];
    const lines = [];
    let current = '';
    for (const word of words) {
        const candidate = current === '' ? word : `${current} ${word}`;
        if (current !== '' && measure(candidate) > maxWidth) {
            lines.push(current);
            current = word;
        }
        else {
            current = candidate;
        }
    }
    if (current !== '')
        lines.push(current);
    if (lines.length > maxLines) {
        const kept = lines.slice(0, maxLines);
        kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
        return kept;
    }
    return lines;
}
const PAPER = '#f6efdf';
const INK = '#241c14';
const MUTED = '#7a6a58';
const ACCENT = '#8d4a23';
const HEBREW_FONT = '"Frank Ruhl Libre", "David", "Times New Roman", Times, serif';
const NO_KEY_LINE = 'כדי לחפש צריך מפתח API — הזינו אותו בתיבת המפתח.';
export function drawCard(ctx, width, height, data) {
    const pad = Math.round(width * 0.085);
    ctx.direction = 'ltr';
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(width - pad - Math.round(width * 0.12), pad, Math.round(width * 0.12), Math.max(3, Math.round(width * 0.004)));
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = INK;
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    const nameSize = Math.round(width * 0.075);
    ctx.font = `${nameSize}px ${HEBREW_FONT}`;
    ctx.fillText(data.name, width - pad, pad + nameSize * 1.4);
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.fillStyle = ACCENT;
    const valueSize = Math.round(width * 0.24);
    ctx.font = `bold ${valueSize}px ${HEBREW_FONT}`;
    ctx.fillText(formatNumber(data.value), width / 2, Math.round(height * 0.47));
    if (data.phrase) {
        const phraseSize = Math.round(width * 0.062);
        ctx.fillStyle = INK;
        ctx.font = `${phraseSize}px ${HEBREW_FONT}`;
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        const lines = wrapLines(data.phrase, width - pad * 2, (line) => ctx.measureText(line).width, 3);
        const lineHeight = Math.round(phraseSize * 1.4);
        const startY = Math.round(height * 0.63);
        lines.forEach((line, i) => ctx.fillText(line, width / 2, startY + i * lineHeight));
    }
    if (data.source) {
        const sourceSize = Math.round(width * 0.033);
        ctx.fillStyle = MUTED;
        ctx.font = `${sourceSize}px ${HEBREW_FONT}`;
        ctx.direction = 'rtl';
        ctx.textAlign = 'right';
        ctx.fillText(data.source, width - pad, height - pad);
    }
}
function node(tag, attrs = {}, text) {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs))
        el.setAttribute(name, value);
    if (text !== undefined)
        el.textContent = text;
    return el;
}
function byId(id) {
    const el = document.getElementById(id);
    if (!el)
        throw new Error(`missing #${id}`);
    return el;
}
function renderMatch(m) {
    const view = viewMatch(m);
    const item = node('li', { class: 'match' });
    item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, view.phrase));
    if (view.english)
        item.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, view.english));
    const meta = node('p', { class: 'match-meta' });
    meta.append(node('bdi', { dir: 'ltr', class: 'match-value' }, view.valueText), document.createTextNode(' · '), node('bdi', { dir: 'rtl', lang: 'he' }, view.sourceHe), document.createTextNode(' · '), node('bdi', { dir: 'ltr', lang: 'en' }, view.sourceEn), document.createTextNode(` · ${view.detail}`));
    if (view.reading === 'kri')
        meta.append(document.createTextNode(' · קרי'));
    item.append(meta);
    return item;
}
function renderBreakdown(b) {
    const wrap = node('div', { class: 'breakdown' });
    wrap.append(node('p', { class: 'letters', dir: 'rtl', lang: 'he' }, formatLetterPairs(b.standard.letters)));
    const details = node('details', { class: 'methods' });
    details.append(node('summary', {}, 'שיטות נוספות'));
    const list = node('ul');
    for (const method of b.methods) {
        const item = node('li', { title: method.describe });
        item.append(node('bdi', { lang: 'he', dir: 'rtl' }, method.he), document.createTextNode(' · '), node('bdi', { dir: 'ltr' }, method.en), document.createTextNode(' — '), node('bdi', { dir: 'ltr' }, formatNumber(method.value)));
        list.append(item);
    }
    details.append(list);
    wrap.append(details);
    return wrap;
}
function renderProblem(target, problem, retry) {
    target.replaceChildren();
    target.append(node('span', { class: 'problem-title' }, problem.message));
    if (problem.hint) {
        target.append(document.createTextNode(' '), node('bdi', { class: 'problem-hint', dir: 'auto' }, problem.hint));
    }
    if (problem.retryable && retry) {
        const button = node('button', { type: 'button', class: 'retry' }, 'נסו שוב');
        button.addEventListener('click', retry);
        target.append(document.createTextNode(' '), button);
    }
}
function renderLookup(lookup, breakdown) {
    const result = byId('lookup-result');
    result.replaceChildren();
    const head = node('p', { class: 'result-head' });
    head.append(document.createTextNode('הערך: '), node('strong', { class: 'value', dir: 'ltr' }, formatNumber(lookup.value)));
    result.append(head);
    if (lookup.text)
        result.append(node('p', { class: 'result-text', dir: 'rtl', lang: 'he' }, lookup.text));
    if (breakdown)
        result.append(renderBreakdown(breakdown));
    if (lookup.matches.length === 0) {
        result.append(node('p', { class: 'empty' }, 'לא נמצא ביטוי בעל ערך זה בתנ״ך.'));
    }
    else {
        const list = node('ol', { class: 'matches' });
        for (const match of lookup.matches)
            list.append(renderMatch(match));
        result.append(list);
    }
    const notes = lookup.rarity?.note ? [lookup.rarity.note, ...lookup.notes] : lookup.notes;
    for (const note of notes) {
        const attrs = noteAttrs(note);
        result.append(node('p', { class: 'note', dir: attrs.dir, lang: attrs.lang }, note));
    }
    result.hidden = false;
}
function renderPhrase(phrase, turn) {
    const result = byId('phrase-result');
    result.replaceChildren();
    const list = node('ol', { class: 'matches' });
    for (const verse of phrase.verses) {
        const item = node('li', { class: 'match' });
        item.append(node('p', { class: 'match-phrase', dir: 'rtl', lang: 'he' }, verse.text));
        if (verse.english)
            item.append(node('p', { class: 'match-english', dir: 'ltr', lang: 'en' }, verse.english));
        const meta = node('p', { class: 'match-meta' });
        meta.append(node('bdi', { dir: 'rtl', lang: 'he' }, verse.source.he), document.createTextNode(' · '), node('bdi', { dir: 'ltr', lang: 'en' }, verse.source.en));
        if (verse.times > 1)
            meta.append(document.createTextNode(` · ${formatNumber(verse.times)} פעמים`));
        if (verse.reading === 'kri')
            meta.append(document.createTextNode(' · קרי'));
        item.append(meta);
        list.append(item);
    }
    result.append(list);
    for (const note of phrase.notes) {
        const attrs = noteAttrs(note);
        result.append(node('p', { class: 'note', dir: attrs.dir, lang: attrs.lang }, note));
    }
    const pages = [
        ['הקודם', Math.max(0, phrase.offset - phrase.limit), phrase.offset > 0],
        ['הבא', phrase.offset + phrase.limit, phrase.offset + phrase.limit < phrase.total],
    ];
    for (const [label, offset, shown] of pages) {
        if (!shown)
            continue;
        const button = node('button', { type: 'button', class: 'retry' }, label);
        button.addEventListener('click', () => turn(offset));
        result.append(button);
    }
    result.hidden = false;
}
function renderToday(today) {
    const dl = byId('today-result');
    dl.replaceChildren();
    const add = (term, ...values) => {
        dl.append(node('dt', {}, term));
        const dd = node('dd');
        for (const value of values)
            dd.append(typeof value === 'string' ? document.createTextNode(value) : value);
        dl.append(dd);
    };
    add('תאריך עברי', node('bdi', { lang: 'he', dir: 'rtl' }, today.hebrew.he));
    const parsha = today.parsha.special ? `${today.parsha.he} — ${today.parsha.special}` : today.parsha.he;
    add('פרשת השבוע', node('bdi', { lang: 'he', dir: 'rtl' }, parsha), ' · ', node('bdi', { dir: 'ltr', lang: 'en' }, today.parsha.en));
    const daf = today.daf;
    add('הדף היומי', node('bdi', { lang: 'he', dir: 'rtl' }, `${daf.he} ${formatNumber(daf.daf)}`), ' · ', node('bdi', { dir: 'ltr', lang: 'en' }, `${daf.en} ${daf.daf}${daf.approximate ? ' (approximate)' : ''}`));
    if (today.find) {
        add(TODAY_FIND_TERM, node('bdi', { lang: 'he', dir: 'rtl' }, findLine(today.find)));
    }
    dl.hidden = false;
}
function renderCard(data) {
    const canvas = byId('card-canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx)
        return;
    drawCard(ctx, canvas.width, canvas.height, data);
    byId('card-body').hidden = false;
    byId('card-empty').hidden = true;
    canvas.setAttribute('aria-label', `כרטיס: ${data.name}, ${formatNumber(data.value)}${data.phrase ? `, ${data.phrase}` : ''}`);
}
function boot() {
    const form = byId('lookup-form');
    const qInput = byId('q');
    const keyInput = byId('key');
    const submit = byId('lookup-submit');
    const status = byId('lookup-status');
    const result = byId('lookup-result');
    const todayStatus = byId('today-status');
    const todayResult = byId('today-result');
    let key = '';
    try {
        key = readStoredKey(sessionStorage);
    }
    catch {
        key = '';
    }
    keyInput.value = key;
    if (!key)
        status.textContent = NO_KEY_LINE;
    function rememberKey() {
        const next = keyInput.value.trim();
        if (next === key)
            return;
        key = next;
        if (key && status.textContent === NO_KEY_LINE)
            status.textContent = '';
        try {
            writeStoredKey(sessionStorage, key);
        }
        catch {
            return;
        }
    }
    async function loadToday() {
        if (!key) {
            todayResult.hidden = true;
            todayStatus.textContent = 'הזינו מפתח API בתיבת המפתח שלמעלה כדי לראות את היום.';
            return;
        }
        todayStatus.textContent = 'טוען את היום…';
        const response = await requestJson('/v1/today', {}, key);
        if (!response.ok) {
            renderProblem(todayStatus, response.problem, () => void loadToday());
            return;
        }
        todayStatus.textContent = '';
        renderToday(response.data);
    }
    async function runLookup(raw) {
        const q = raw.trim();
        if (q === '') {
            result.hidden = true;
            status.textContent = 'הזינו מילה, שם או מספר.';
            return;
        }
        if (!key) {
            result.hidden = true;
            status.textContent = NO_KEY_LINE;
            return;
        }
        submit.disabled = true;
        status.textContent = 'מחשב…';
        result.hidden = true;
        const [lookupResponse, breakdownResponse] = await Promise.all([
            requestJson('/v1/lookup', { q }, key),
            requestJson('/v1/breakdown', { q }, key),
        ]);
        submit.disabled = false;
        if (!lookupResponse.ok) {
            renderProblem(status, lookupResponse.problem, () => void runLookup(q));
            return;
        }
        const lookup = lookupResponse.data;
        const breakdown = breakdownResponse.ok ? breakdownResponse.data : null;
        status.textContent =
            lookup.matches.length === 0 ? 'אין תוצאות להצגה.' : `נמצאו ${formatNumber(lookup.matches.length)} תוצאות.`;
        renderLookup(lookup, breakdown);
        renderCard(cardFromLookup(lookup, q));
    }
    async function runPhrase(raw, offset) {
        const phraseStatus = byId('phrase-status');
        const phraseResult = byId('phrase-result');
        const q = raw.trim();
        phraseResult.hidden = true;
        if (q === '') {
            phraseStatus.textContent = 'הזינו מילה או ביטוי.';
            return;
        }
        if (!key) {
            phraseStatus.textContent = NO_KEY_LINE;
            return;
        }
        phraseStatus.textContent = 'מחפש…';
        const response = await requestJson('/v1/phrase', { q, limit: PHRASE_PAGE, offset }, key);
        if (!response.ok) {
            renderProblem(phraseStatus, response.problem, () => void runPhrase(q, offset));
            return;
        }
        phraseStatus.textContent = phraseSummary(response.data);
        renderPhrase(response.data, (next) => void runPhrase(q, next));
    }
    byId('phrase-form').addEventListener('submit', (event) => {
        event.preventDefault();
        void runPhrase(byId('phrase-q').value, 0);
    });
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        rememberKey();
        void runLookup(qInput.value);
    });
    keyInput.addEventListener('input', rememberKey);
    keyInput.addEventListener('change', () => {
        rememberKey();
        void loadToday();
    });
    byId('card-download').addEventListener('click', () => {
        const canvas = byId('card-canvas');
        canvas.toBlob((blob) => {
            if (!blob)
                return;
            const url = URL.createObjectURL(blob);
            const link = node('a', { href: url, download: 'parperaos-card.png' });
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
    });
    void loadToday();
}
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading')
        document.addEventListener('DOMContentLoaded', boot);
    else
        boot();
}
