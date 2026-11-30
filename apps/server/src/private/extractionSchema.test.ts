import { beforeAll, describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { validateChildOutcome } from './extractionSchema';
import { extractPdf, type ChildOutcome } from './extractionCore.mjs';
import { addRectanglePage, helveticaDoc, save } from './testFixtures/extractionFixtures';

// T-S / T-PC-2: forged child results must be rejected by exact-key, enum and invariant checks.
// Valid baselines are produced by the real core in-process (test-only), then mutated.

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let ready: Json;
let partial: Json;
let noText: Json;
const clone = (o: unknown): Json => JSON.parse(JSON.stringify(o));
const check = (o: unknown, sha = (o as Json)?.documentSha256 ?? 'a'.repeat(64)) => validateChildOutcome(o, { documentSha256: sha }).ok;

beforeAll(async () => {
  ready = await extractPdf(new Uint8Array(await helveticaDoc([['Court: Example County Court', 'Date: 2026-06-01'], ['Date: June 5, 2026']])));
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage().drawText('Date: 2026-01-01', { x: 50, y: 700, size: 11, font });
  addRectanglePage(doc);
  doc.addPage();
  partial = await extractPdf(new Uint8Array(await save(doc)));
  const img = await PDFDocument.create();
  addRectanglePage(img);
  noText = await extractPdf(new Uint8Array(await save(img)));
  expect([ready.status, partial.completeness, noText.status]).toEqual(['ready', 'partial', 'no-usable-text']);
});

describe('valid outcomes are accepted', () => {
  it('real ready (complete and partial), no-usable-text and child-reported failures pass', () => {
    expect(check(ready)).toBe(true);
    expect(check(partial)).toBe(true);
    expect(check(noText)).toBe(true);
    for (const [kind, reason] of [['unsupported', 'encrypted'], ['invalid', 'malformed'], ['invalid', 'parser-disagreement'], ['too-large', 'pages'], ['too-large', 'fields']]) {
      expect(check({ status: 'failed', kind, reason })).toBe(true);
    }
  });
});

describe('T-S forged frames → rejected', () => {
  const mutations: Array<[string, (o: Json) => void, () => Json]> = [
    ['unknown top-level key', (o) => { o.extra = 1; }, () => ready],
    ['unknown page key', (o) => { o.pages[0].extra = 1; }, () => ready],
    ['unknown field key', (o) => { o.fields[0].extra = 1; }, () => ready],
    ['unknown source key', (o) => { o.fields[0].source.extra = 1; }, () => ready],
    ['unknown warning key', (o) => { o.warnings[0].extra = 1; }, () => partial],
    ['unknown limits key', (o) => { o.limits.extra = 1; }, () => ready],
    ['missing key', (o) => { delete o.completeness; }, () => ready],
    ['missing page key', (o) => { delete o.pages[0].mapping; }, () => ready],
    ['out-of-enum status', (o) => { o.status = 'done'; }, () => ready],
    ['out-of-enum page state', (o) => { o.pages[1].state = 'scanned'; }, () => partial],
    ['out-of-enum page reason', (o) => { o.pages[1] = { ...o.pages[1], state: 'uncertain', reason: 'guessed' }; }, () => partial],
    ['out-of-enum mapping', (o) => { o.pages[0].mapping = 'tounicode'; }, () => ready],
    ['out-of-enum field key', (o) => { o.fields[0].key = 'deadline'; }, () => ready],
    ['out-of-enum unknownReason', (o) => { o.fields.at(-1).unknownReason = 'absent'; }, () => ready],
    ['out-of-enum warning code', (o) => { o.warnings[0].code = 'note'; }, () => partial],
    ['wrong completeness', (o) => { o.completeness = 'complete'; }, () => partial],
    ['pages-not-extracted not equal to the derived set', (o) => { o.warnings[0].pages = [2, 3]; }, () => partial],
    ['blank-pages missing', (o) => { o.warnings = o.warnings.filter((w: Json) => w.code !== 'blank-pages'); }, () => partial],
    ['field on a withheld page', (o) => { const f = o.fields[0]; f.source.page = 2; f.id = `f-2-${f.source.start}-${f.source.end}-${f.key}`; }, () => partial],
    ['excerpt does not match the span (T-B3-9)', (o) => { o.fields[0].source.excerpt = 'Forged'; o.fields[0].value = 'Forged'; }, () => ready],
    ['value differs from excerpt', (o) => { o.fields[0].value = o.fields[0].value + 'x'; }, () => ready],
    ['span against the wrong page (T-B3-1)', (o) => { const f = o.fields.find((x: Json) => x.source?.page === 2); f.source.page = 1; f.id = `f-1-${f.source.start}-${f.source.end}-${f.key}`; }, () => ready],
    ['unknown field with a non-null value', (o) => { o.fields.at(-1).value = 'x'; }, () => ready],
    ['unknown field with a source', (o) => { o.fields.at(-1).source = { page: 1, start: 0, end: 1, excerpt: 'C' }; }, () => ready],
    ['mismatched normalized date', (o) => { const f = o.fields.find((x: Json) => x.transform); f.transform.normalized = '2026-06-02'; }, () => ready],
    ['transform on a non-date key', (o) => { const f = o.fields.find((x: Json) => x.key === 'court-name'); f.transform = { kind: 'date-iso', normalized: '2026-01-01' }; }, () => ready],
    ['wrong id', (o) => { o.fields[0].id = 'f-9-9-9-x'; }, () => ready],
    ['unsorted fields', (o) => { const ex = o.fields.filter((f: Json) => f.state === 'extracted'); o.fields = [ex[1], ex[0], ...o.fields.filter((f: Json) => f.state !== 'extracted' || (f !== ex[0] && f !== ex[1]))]; }, () => ready],
    ['duplicate unknown field', (o) => { o.fields.push(clone(o.fields.at(-1))); }, () => ready],
    ['unsorted warnings', (o) => { o.warnings.reverse(); }, () => partial],
    ['limits not deep-equal', (o) => { o.limits.maxFields = 201; }, () => ready],
    ['wrong extractorVersion', (o) => { o.extractorVersion = 'myra-l2-engine/r3+pdfjs-dist@6.5.438'; }, () => ready],
    ['wrong charStart', (o) => { o.pages[1].charStart += 1; }, () => ready],
    ['text page with empty text', (o) => { o.pages[0].text = ''; }, () => ready],
    ['withheld page carrying text', (o) => { o.pages[1].text = 'leaked'; }, () => partial],
    ['no-usable-text carrying a text page', (o) => { o.pages[0] = { page: 1, state: 'text', text: 'x', mapping: 'standard-encoding', charStart: 0, charEnd: 1 }; }, () => noText],
    ['no-usable-text without its warning', (o) => { o.warnings = o.warnings.filter((w: Json) => w.code !== 'no-usable-text'); }, () => noText],
    ['T-PC-2 pageCount !== pages.length', (o) => { o.pageCount = 3; }, () => ready],
    ['T-PC-2 non-sequential page numbers', (o) => { o.pages[1].page = 3; }, () => ready],
    ['T-PC-2 pageCount 0', (o) => { o.pageCount = 0; o.pages = []; o.fields = []; }, () => ready],
    ['T-PC-2 pageCount 51', (o) => { o.pageCount = 51; }, () => ready],
    ['non-integer offset', (o) => { o.fields[0].source.start = 0.5; }, () => ready],
  ];
  for (const [label, mutate, base] of mutations) {
    it(label, () => {
      const o = clone(base());
      mutate(o);
      expect(check(o, base().documentSha256)).toBe(false);
    });
  }

  it('documentSha256 must equal the parent-computed digest', () => {
    expect(check(ready, 'b'.repeat(64))).toBe(false);
  });

  it('a span that splits a surrogate pair is rejected', () => {
    // Same-length substitution keeps every other offset valid; only the boundary rule can reject it.
    const o = clone(ready);
    const t: string = o.pages[0].text;
    expect(t.slice(7, 9)).toBe('Ex');
    o.pages[0].text = t.slice(0, 7) + '\u{1F600}' + t.slice(9);
    const f = o.fields.find((x: Json) => x.key === 'court-name');
    f.source.start = 8;
    f.source.excerpt = f.value = o.pages[0].text.slice(8, f.source.end);
    f.id = `f-1-8-${f.source.end}-court-name`;
    expect(check(o)).toBe(false);
    f.source.start = 7;
    f.source.excerpt = f.value = o.pages[0].text.slice(7, f.source.end);
    f.id = `f-1-7-${f.source.end}-court-name`;
    expect(check(o)).toBe(true);
  });

  it('child-reported reasons reserved to the parent, extra failure keys and non-child kinds are rejected', () => {
    for (const [kind, reason] of [['invalid', 'checksum-mismatch'], ['invalid', 'input-type'], ['too-large', 'input-bytes'], ['too-large', 'result'],
      ['too-large', 'memory'], ['timeout', 'wall'], ['busy', 'concurrency'], ['cancelled', 'caller-abort'], ['unavailable', 'degraded'], ['unsupported', 'no-text']]) {
      expect([kind, reason, check({ status: 'failed', kind, reason })]).toEqual([kind, reason, false]);
    }
    expect(check({ status: 'failed', kind: 'invalid', reason: 'malformed', detail: 'stack' })).toBe(false);
  });

  it('non-objects are rejected', () => {
    for (const v of [null, 1, 'x', [], undefined]) expect(check(v as unknown as ChildOutcome)).toBe(false);
  });
});
