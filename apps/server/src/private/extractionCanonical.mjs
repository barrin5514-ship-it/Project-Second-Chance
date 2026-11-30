// Canonical page text, per-page spans and the bounded field matcher (contract §7.2, §7.3, §12.5, §12.6).
// Pure functions: no I/O, no PDF parsing. Shared by the contained child (production) and the parent
// validator (date recomputation and id checks only).

export const FIELD_KEYS = Object.freeze([
  'document-type', 'pre-adverse-notice-marker', 'adverse-notice-marker', 'case-number', 'court-name',
  'organization-name', 'stated-date', 'quoted-passage',
]);
const KEY_ORDER = new Map(FIELD_KEYS.map((k, i) => [k, i]));
const MAX_FIELD_VALUE_CHARS = 1000;

export function canonicalPageText(items) {
  let text = '';
  for (const item of items) {
    text += item.str.normalize('NFC');
    if (item.hasEOL) text += '\n';
  }
  return text.replace(/\n+$/u, '');
}

// C0 except \n, DEL and C1 → control-characters; U+FFFD, PUA and lone surrogates → unmapped-glyphs.
const CONTROL_RE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;
const UNMAPPED_RE = /[\uFFFD\uE000-\uF8FF\u{f0000}-\u{10ffff}]/u;
export function pageTextIssue(text) {
  if (CONTROL_RE.test(text)) return 'control-characters';
  if (!text.isWellFormed() || UNMAPPED_RE.test(text)) return 'unmapped-glyphs';
  return null;
}

const BIDI_RE = /[\u202a-\u202e\u2066-\u2069\u200e\u200f]/u;
export const hasBidiControls = (text) => BIDI_RE.test(text);
export const isWhitespaceOnly = (text) => !/\S/u.test(text);

export function pageOffsets(texts) {
  const out = [];
  let pos = 0;
  texts.forEach((t, i) => {
    if (i > 0) pos += 1; // "\f" separator
    out.push({ charStart: pos, charEnd: pos + t.length });
    pos += t.length;
  });
  return out;
}

export const fieldId = (page, start, end, key) => `f-${page}-${start}-${end}-${key}`;

// ---- dates ----
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_ALT = '(?:January|February|March|April|May|June|July|August|September|October|November|December|(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec)\\.?)';
const DAY = '(?:0?[1-9]|[12]\\d|3[01])';
const YEAR = '(?:19|20)\\d{2}';
const ISO_RE = /\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/gu;
const MDY_RE = new RegExp(`\\b${MONTH_ALT} +${DAY}, +${YEAR}\\b`, 'giu');
const DMY_RE = new RegExp(`\\b${DAY} +${MONTH_ALT} +${YEAR}\\b`, 'giu');
const NUMERIC_RE = /\b(\d{1,2})\/(\d{1,2})\/((?:19|20)\d{2})\b/gu;

function monthIndex(word) {
  const w = word.replace(/\.$/u, '').toLowerCase();
  const i = MONTHS.findIndex((m) => m === w || m.slice(0, 3) === w || (w === 'sept' && m === 'september'));
  return i + 1;
}
const pad = (n, w) => String(n).padStart(w, '0');
function validYmd(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1)) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Returns { form, ymd } for forms 1-2, { form: 'numeric', a, b } for form 3, or null.
function parseDate(excerpt) {
  let m = /^((?:19|20)\d{2})-(\d{2})-(\d{2})$/u.exec(excerpt);
  if (m) return { form: 'named', ymd: [Number(m[1]), Number(m[2]), Number(m[3])] };
  m = new RegExp(`^(${MONTH_ALT}) +(${DAY}), +(${YEAR})$`, 'iu').exec(excerpt);
  if (m) return { form: 'named', ymd: [Number(m[3]), monthIndex(m[1]), Number(m[2])] };
  m = new RegExp(`^(${DAY}) +(${MONTH_ALT}) +(${YEAR})$`, 'iu').exec(excerpt);
  if (m) return { form: 'named', ymd: [Number(m[3]), monthIndex(m[2]), Number(m[1])] };
  m = /^(\d{1,2})\/(\d{1,2})\/((?:19|20)\d{2})$/u.exec(excerpt);
  if (m) return { form: 'numeric', a: Number(m[1]), b: Number(m[2]) };
  return null;
}

export function dateTransform(excerpt) {
  const p = parseDate(excerpt);
  if (!p || p.form !== 'named') return null;
  const [y, mo, d] = p.ymd;
  return validYmd(y, mo, d) ? { kind: 'date-iso', normalized: `${pad(y, 4)}-${pad(mo, 2)}-${pad(d, 2)}` } : null;
}

// ---- matcher ----
// Each matcher yields { start, end } candidate spans for one page; overlap is resolved per key.
function regexSpans(re, text, group) {
  const out = [];
  re.lastIndex = 0;
  for (const m of text.matchAll(re)) {
    if (group) {
      const g = group.find((name) => m.indices?.groups?.[name]);
      if (!g) continue;
      const [s, e] = m.indices.groups[g];
      out.push({ start: s, end: e });
    } else {
      out.push({ start: m.index, end: m.index + m[0].length });
    }
  }
  return out;
}

const MATCHERS = {
  'document-type': (t) => regexSpans(/\b(?:investigative consumer report|consumer report|background check report)\b/giu, t),
  'pre-adverse-notice-marker': (t) => regexSpans(/\bpre[- ]?adverse +action +notice\b/giu, t),
  'adverse-notice-marker': (t) => regexSpans(/(?<!pre[- ]?)\badverse +action +notice\b/giu, t),
  'case-number': (t) => regexSpans(/\b(?:case|docket|reference|file) +(?:no\.?|number|#) *:? *(?<v>[A-Z0-9](?:[A-Z0-9-]{1,38}[A-Z0-9]))\b/giud, t, ['v'])
    .filter((s) => /\d/u.test(t.slice(s.start, s.end))),
  'court-name': (t) => regexSpans(/^ *court *: *(?<v>[^\n]{2,200}?) *$/gimud, t, ['v']),
  'organization-name': (t) => regexSpans(/^ *(?:employer|company|consumer reporting agency|issued by) *: *(?<v>[^\n]{2,200}?) *$/gimud, t, ['v']),
  'stated-date': (t) => [ISO_RE, MDY_RE, DMY_RE, NUMERIC_RE].flatMap((re) => regexSpans(re, t)),
  // Upper bound left open so that over-long passages are detected and withheld rather than silently missed.
  'quoted-passage': (t) => regexSpans(/"(?<v>[^"\n]{20,})"|“(?<v2>[^“”\n]{20,})”/gud, t, ['v', 'v2']),
};

function nonOverlapping(spans) {
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let lastEnd = -1;
  for (const s of spans) if (s.start >= lastEnd) { out.push(s); lastEnd = s.end; }
  return out;
}

function bump(counter, page) {
  counter.count += 1;
  counter.pages.add(page);
}

export function matchFields(pages, completeness) {
  const extracted = [];
  const withheldKeys = new Set();
  const counters = Object.fromEntries(['field-value-too-long', 'field-unsafe-value', 'ambiguous-date', 'invalid-date']
    .map((c) => [c, { count: 0, pages: new Set() }]));

  for (const { page, text } of pages) {
    for (const key of FIELD_KEYS) {
      for (const { start, end } of nonOverlapping(MATCHERS[key](text))) {
        const excerpt = text.slice(start, end);
        if (excerpt.length === 0 || /^\s|\s$/u.test(excerpt)) continue;
        if (excerpt.length > MAX_FIELD_VALUE_CHARS) { bump(counters['field-value-too-long'], page); withheldKeys.add(key); continue; }
        if (hasBidiControls(excerpt)) { bump(counters['field-unsafe-value'], page); withheldKeys.add(key); continue; }
        let transform = null;
        if (key === 'stated-date') {
          const parsed = parseDate(excerpt);
          transform = dateTransform(excerpt);
          if (parsed?.form === 'named' && !transform) bump(counters['invalid-date'], page);
          if (parsed?.form === 'numeric') {
            const { a, b } = parsed;
            if (a < 1 || a > 31 || b < 1 || b > 31) bump(counters['invalid-date'], page);
            else if (a <= 12 && b <= 12 && a !== b) bump(counters['ambiguous-date'], page);
          }
        }
        extracted.push({ id: fieldId(page, start, end, key), key, state: 'extracted', value: excerpt, transform,
          source: { page, start, end, excerpt } });
      }
    }
  }

  extracted.sort((a, b) => a.source.page - b.source.page || a.source.start - b.source.start || a.source.end - b.source.end
    || KEY_ORDER.get(a.key) - KEY_ORDER.get(b.key));
  const found = new Set(extracted.map((f) => f.key));
  const unknown = FIELD_KEYS.filter((k) => !found.has(k)).map((key) => ({
    id: `u-${key}`, key, state: 'unknown', value: null, transform: null, source: null,
    unknownReason: withheldKeys.has(key) ? 'candidates-withheld' : completeness === 'partial' ? 'not-found-in-extracted-pages' : 'not-found',
  }));
  const warnings = Object.entries(counters).filter(([, c]) => c.count > 0)
    .map(([code, c]) => ({ code, count: c.count, pages: [...c.pages].sort((x, y) => x - y) }));
  return { fields: [...extracted, ...unknown], warnings };
}
