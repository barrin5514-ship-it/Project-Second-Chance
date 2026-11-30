// Parent-side closed-schema validation of the child's result (contract §12.5, §13.1, §13.2).
// Exact key sets, closed enums and recomputed invariants; any violation → invalid-result.
// Never parses the PDF: it only checks the child's JSON against its own constants.
import type { ChildOutcome } from './extractionCore.mjs';
import { FIELD_KEYS, dateTransform, fieldId, hasBidiControls, isWhitespaceOnly, pageOffsets, pageTextIssue } from './extractionCanonical.mjs';
import { ENGINE_LIMITS, EXTRACTOR_VERSION } from './extractionLimits.mjs';

export type ValidationResult = { ok: true; outcome: ChildOutcome } | { ok: false };

type Obj = Record<string, unknown>;

/** Failure reasons the child may report inside a valid frame; all others are reserved to the parent. */
const CHILD_FAILURES: Readonly<Record<string, readonly string[]>> = {
  unsupported: ['encrypted', 'xfa', 'interactive-form', 'filter', 'form-xobject'],
  invalid: ['malformed', 'parser-disagreement', 'page-text'],
  'too-large': ['pages', 'objects', 'stream-decoded', 'aggregate-decoded', 'operator-work', 'operators', 'text-items', 'output-chars', 'fields'],
};
const UNSUPPORTED_REASONS = ['font-feature-detected', 'type3-font', 'composite-font', 'embedded-font', 'font-outside-subset', 'form-field-values'];
const UNCERTAIN_REASONS = ['font-unresolved', 'tounicode-present', 'encoding-oracle-mismatch', 'font-inspection-mismatch',
  'font-inspection-unavailable', 'unmapped-glyphs', 'text-content-mismatch', 'invisible-text', 'control-characters'];
const WARNING_ORDER = ['pages-not-extracted', 'blank-pages', 'images-not-read', 'annotations-not-extracted', 'bidi-controls',
  'field-value-too-long', 'field-unsafe-value', 'ambiguous-date', 'invalid-date', 'no-usable-text'];
const PAGE_LIST_WARNINGS = new Set(WARNING_ORDER.slice(0, 5));
const COUNT_WARNINGS = new Set(WARNING_ORDER.slice(5, 9));
const UNKNOWN_REASONS = ['not-found', 'not-found-in-extracted-pages', 'candidates-withheld'];
const KEY_ORDER = new Map<string, number>(FIELD_KEYS.map((k, i) => [k, i]));

class Invalid extends Error {}
function assert(cond: unknown): asserts cond {
  if (!cond) throw new Invalid();
}
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
function keys(o: unknown, expected: readonly string[]): Obj {
  assert(isObj(o));
  const k = Object.keys(o).sort();
  assert(k.length === expected.length && [...expected].sort().every((e, i) => e === k[i]));
  return o;
}
const nat = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const str = (v: unknown): v is string => typeof v === 'string';
const isHigh = (c: number) => c >= 0xd800 && c <= 0xdbff;
const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff;
const onBoundary = (t: string, i: number) => i === 0 || i === t.length || !(isHigh(t.charCodeAt(i - 1)) && isLow(t.charCodeAt(i)));

function strictlyAscendingPages(v: unknown, pageCount: number): number[] {
  assert(Array.isArray(v) && v.length >= 1);
  v.forEach((p, i) => assert(nat(p) && p >= 1 && p <= pageCount && (i === 0 || p > (v[i - 1] as number))));
  return v as number[];
}
const sameList = (a: number[] | undefined, b: number[]) => (a ?? []).length === b.length && b.every((x, i) => a![i] === x);

type Page = { page: number; state: string; text: string; charStart: number; charEnd: number };

function validatePage(p: unknown, index: number): Page {
  assert(isObj(p));
  const base = ['page', 'state', 'text', 'charStart', 'charEnd'];
  switch (p.state) {
    case 'text':
      keys(p, [...base, 'mapping']);
      assert(p.mapping === 'standard-encoding');
      assert(str(p.text) && !isWhitespaceOnly(p.text) && pageTextIssue(p.text) === null);
      break;
    case 'blank': case 'image-only':
      keys(p, base);
      assert(p.text === '');
      break;
    case 'unsupported': case 'uncertain':
      keys(p, [...base, 'reason']);
      assert(p.text === '' && (p.state === 'unsupported' ? UNSUPPORTED_REASONS : UNCERTAIN_REASONS).includes(p.reason as string));
      break;
    default:
      assert(false);
  }
  assert(p.page === index + 1 && nat(p.charStart) && nat(p.charEnd));
  return p as unknown as Page;
}

function validateFields(fieldsRaw: unknown, pages: Page[], completeness: 'complete' | 'partial'): void {
  assert(Array.isArray(fieldsRaw) && fieldsRaw.length <= ENGINE_LIMITS.maxFields);
  const extractedKeys = new Set<string>();
  const ids = new Set<string>();
  let prev: [number, number, number, number] | null = null;
  let seenUnknown = false;
  let prevUnknownKey = -1;
  for (const f of fieldsRaw) {
    assert(isObj(f) && str(f.key) && KEY_ORDER.has(f.key));
    const keyIdx = KEY_ORDER.get(f.key)!;
    assert(str(f.id) && !ids.has(f.id));
    ids.add(f.id);
    if (f.state === 'extracted') {
      assert(!seenUnknown);
      keys(f, ['id', 'key', 'state', 'value', 'transform', 'source']);
      const s = keys(f.source, ['page', 'start', 'end', 'excerpt']);
      assert(nat(s.page) && nat(s.start) && nat(s.end) && str(s.excerpt) && str(f.value));
      const page = pages[s.page - 1];
      assert(page && page.state === 'text');
      assert(s.start < s.end && s.end <= page.text.length && onBoundary(page.text, s.start) && onBoundary(page.text, s.end));
      assert(page.text.slice(s.start, s.end) === s.excerpt && f.value === s.excerpt);
      assert(f.value.length <= ENGINE_LIMITS.maxFieldValueChars && !hasBidiControls(f.value));
      assert(f.id === fieldId(s.page, s.start, s.end, f.key as never));
      if (f.key === 'stated-date') {
        const want = dateTransform(f.value);
        if (want === null) assert(f.transform === null);
        else { const t = keys(f.transform, ['kind', 'normalized']); assert(t.kind === want.kind && t.normalized === want.normalized); }
      } else assert(f.transform === null);
      const cur: [number, number, number, number] = [s.page, s.start, s.end, keyIdx];
      if (prev) {
        const cmp = cur.findIndex((x, i) => x !== prev![i]);
        assert(cmp !== -1 && cur[cmp]! > prev[cmp]!);
      }
      prev = cur;
      extractedKeys.add(f.key);
    } else if (f.state === 'unknown') {
      keys(f, ['id', 'key', 'state', 'value', 'transform', 'source', 'unknownReason']);
      assert(f.value === null && f.transform === null && f.source === null && f.id === `u-${f.key}`);
      assert(UNKNOWN_REASONS.includes(f.unknownReason as string));
      const derived = completeness === 'partial' ? 'not-found-in-extracted-pages' : 'not-found';
      assert(f.unknownReason === 'candidates-withheld' || f.unknownReason === derived);
      assert(keyIdx > prevUnknownKey && !extractedKeys.has(f.key));
      prevUnknownKey = keyIdx;
      seenUnknown = true;
    } else assert(false);
  }
  const unknownKeys = new Set(fieldsRaw.filter((f) => (f as Obj).state === 'unknown').map((f) => (f as Obj).key));
  for (const k of FIELD_KEYS) assert(extractedKeys.has(k) !== unknownKeys.has(k));
}

function validateDocument(o: Obj, documentSha256: string): void {
  const isReady = o.status === 'ready';
  keys(o, isReady
    ? ['status', 'completeness', 'extractorVersion', 'documentSha256', 'pageCount', 'pages', 'fields', 'warnings', 'limits']
    : ['status', 'extractorVersion', 'documentSha256', 'pageCount', 'pages', 'fields', 'warnings', 'limits']);
  assert(o.extractorVersion === EXTRACTOR_VERSION && o.documentSha256 === documentSha256);
  assert(nat(o.pageCount) && o.pageCount >= 1 && o.pageCount <= ENGINE_LIMITS.maxPages);
  assert(Array.isArray(o.pages) && o.pages.length === o.pageCount);
  const pages = o.pages.map(validatePage);
  pageOffsets(pages.map((p) => p.text)).forEach((off, i) => assert(pages[i]!.charStart === off.charStart && pages[i]!.charEnd === off.charEnd));
  assert(pages.reduce((n, p) => n + p.text.length, 0) <= ENGINE_LIMITS.maxOutputChars);

  const lim = keys(o.limits, Object.keys(ENGINE_LIMITS));
  for (const [k, v] of Object.entries(ENGINE_LIMITS)) assert(lim[k] === v);

  assert(Array.isArray(o.warnings) && o.warnings.length <= 16);
  const byCode = new Map<string, Obj>();
  let prevIdx = -1;
  for (const w of o.warnings) {
    assert(isObj(w) && str(w.code));
    const idx = WARNING_ORDER.indexOf(w.code);
    assert(idx > prevIdx);
    prevIdx = idx;
    if (PAGE_LIST_WARNINGS.has(w.code)) { keys(w, ['code', 'pages']); strictlyAscendingPages(w.pages, o.pageCount); }
    else if (COUNT_WARNINGS.has(w.code)) {
      keys(w, ['code', 'count', 'pages']);
      const ps = strictlyAscendingPages(w.pages, o.pageCount);
      assert(nat(w.count) && w.count >= 1 && w.count >= ps.length);
    } else keys(w, ['code']);
    byCode.set(w.code, w);
  }
  const pagesOf = (code: string) => byCode.get(code)?.pages as number[] | undefined;
  const where = (pred: (p: Page) => boolean) => pages.filter(pred).map((p) => p.page);
  const textPages = where((p) => p.state === 'text');
  const withheld = where((p) => p.state !== 'text' && p.state !== 'blank');
  assert(sameList(pagesOf('pages-not-extracted'), withheld));
  assert(sameList(pagesOf('blank-pages'), where((p) => p.state === 'blank')));
  assert(sameList(pagesOf('bidi-controls'), where((p) => p.state === 'text' && hasBidiControls(p.text))));
  for (const p of pagesOf('images-not-read') ?? []) assert(textPages.includes(p));
  for (const code of COUNT_WARNINGS) for (const p of pagesOf(code) ?? []) assert(textPages.includes(p));

  if (isReady) {
    assert(textPages.length >= 1 && !byCode.has('no-usable-text'));
    const derived = withheld.length || byCode.has('images-not-read') || byCode.has('annotations-not-extracted') ? 'partial' : 'complete';
    assert(o.completeness === derived);
    validateFields(o.fields, pages, derived);
  } else {
    assert(textPages.length === 0 && byCode.has('no-usable-text'));
    assert(Array.isArray(o.fields) && o.fields.length === 0);
    for (const code of COUNT_WARNINGS) assert(!byCode.has(code));
  }
}

export function validateChildOutcome(value: unknown, ctx: { documentSha256: string }): ValidationResult {
  try {
    assert(isObj(value));
    if (value.status === 'failed') {
      keys(value, ['status', 'kind', 'reason']);
      assert(str(value.kind) && str(value.reason) && (CHILD_FAILURES[value.kind] ?? []).includes(value.reason));
    } else {
      assert(value.status === 'ready' || value.status === 'no-usable-text');
      validateDocument(value, ctx.documentSha256);
    }
    return { ok: true, outcome: value as unknown as ChildOutcome };
  } catch {
    // Assertion failures and any unexpected shape error are both rejections (fail closed).
    return { ok: false };
  }
}
