// Child-side extraction core (contract §5.1, §12.4, §13.1, §13.2, §14.2). Runs only inside the contained
// child in production; the parent never imports it. Order: pdf-lib structural pre-scan (bounds, raw and
// decoded feature scan, font walk, forms) → PDF.js text and operator lists → per-page state with the
// committed encoding oracle → canonical text → matcher. Text from any non-`text` page is withheld.
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import pdfLib from 'pdf-lib';
import { ENGINE_LIMITS, EXTRACTOR_VERSION } from './extractionLimits.mjs';
import { AGL, expectedGlyphName } from './extractionEncodingOracle.mjs';
import { canonicalPageText, hasBidiControls, isWhitespaceOnly, matchFields, pageOffsets, pageTextIssue } from './extractionCanonical.mjs';

const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRef, PDFRawStream, PDFString, PDFHexString } = pdfLib;
const L = ENGINE_LIMITS;

class Fail extends Error {
  constructor(kind, reason) { super(`${kind}/${reason}`); this.kind = kind; this.reason = reason; }
}
const fail = (kind, reason) => { throw new Fail(kind, reason); };

const STANDARD_12 = new Set(['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Times-Roman', 'Times-Bold',
  'Times-Italic', 'Times-BoldItalic', 'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique']);
const ALLOWED_ENCODINGS = new Set(['WinAnsiEncoding', 'MacRomanEncoding', 'StandardEncoding']);
const FEATURE_EXACT = new Set(['FontFile', 'FontFile2', 'FontFile3', 'Type0', 'Type3']);

// Severity order (§13.1): unsupported above uncertain; within a state the earlier entry wins.
const RANK = ['unsupported/font-feature-detected', 'unsupported/type3-font', 'unsupported/composite-font', 'unsupported/embedded-font',
  'unsupported/font-outside-subset', 'unsupported/form-field-values', 'uncertain/font-unresolved', 'uncertain/tounicode-present',
  'uncertain/font-inspection-unavailable', 'uncertain/font-inspection-mismatch', 'uncertain/encoding-oracle-mismatch',
  'uncertain/invisible-text', 'uncertain/text-content-mismatch', 'uncertain/control-characters', 'uncertain/unmapped-glyphs'];
const worst = (outcomes) => outcomes.reduce((a, b) => (a === null || RANK.indexOf(b) < RANK.indexOf(a) ? b : a), null);

// ---------- feature scan (detection only; bounds nothing) ----------
const NAME_TOKEN = /\/([^\x00\t\n\f\r ()<>[\]{}/%]*)/g;
function decodeName(raw) {
  return raw.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}
const isFeatureName = (n) => FEATURE_EXACT.has(n) || n.startsWith('CIDFontType');
function scanBytes(buf) {
  const s = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength).toString('latin1');
  for (const m of s.matchAll(NAME_TOKEN)) if (isFeatureName(decodeName(m[1]))) return true;
  return false;
}
function scanParsedObjects(context) {
  const seen = new Set();
  const visit = (o) => {
    if (o === null || o === undefined || seen.has(o)) return false;
    if (o instanceof PDFName) return isFeatureName(o.decodeText());
    if (o instanceof PDFDict) { seen.add(o); for (const [k, v] of o.entries()) if (visit(k) || visit(v)) return true; }
    if (o instanceof PDFArray) { seen.add(o); for (const v of o.asArray()) if (visit(v)) return true; }
    if (o instanceof PDFRawStream) return visit(o.dict);
    return false;
  };
  return context.enumerateIndirectObjects().some(([, o]) => visit(o));
}

// ---------- pdf-lib structural pre-scan ----------
const nameOf = (o) => (o instanceof PDFName ? o.decodeText() : undefined);

function decodeStreams(context) {
  const decoded = new Map();
  let aggregate = 0;
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const type = nameOf(dict.lookup(PDFName.of('Type')));
    if (nameOf(dict.lookup(PDFName.of('Subtype'))) === 'Image') continue;
    let filter = dict.lookup(PDFName.of('Filter'));
    if (filter instanceof PDFArray) {
      if (filter.size() !== 1) fail('unsupported', 'filter');
      filter = filter.lookup(0);
    }
    const parms = dict.lookup(PDFName.of('DecodeParms'));
    if (parms && type !== 'XRef') {
      const p = parms instanceof PDFArray ? parms.lookup(0) : parms;
      const predictor = p instanceof PDFDict ? p.lookup(PDFName.of('Predictor')) : undefined;
      if (predictor && predictor.asNumber?.() > 1) fail('unsupported', 'filter');
    }
    let bytes;
    if (filter === undefined) bytes = Buffer.from(obj.contents);
    else if (nameOf(filter) === 'FlateDecode') {
      try {
        bytes = inflateSync(obj.contents, { maxOutputLength: L.maxStreamDecodedBytes + 1 });
      } catch (e) {
        if (e && e.code === 'ERR_BUFFER_TOO_LARGE') fail('too-large', 'stream-decoded');
        fail('invalid', 'malformed');
      }
    } else fail('unsupported', 'filter');
    if (bytes.length > L.maxStreamDecodedBytes) fail('too-large', 'stream-decoded');
    aggregate += bytes.length;
    if (aggregate > L.maxAggregateDecodedBytes) fail('too-large', 'aggregate-decoded');
    decoded.set(ref.toString(), bytes);
  }
  return decoded;
}

function classifyFont(dict, hooks) {
  const subtype = nameOf(dict.lookup(PDFName.of('Subtype')));
  if (subtype === 'Type3') return { outcome: 'unsupported/type3-font' };
  if (subtype === 'Type0' || dict.has(PDFName.of('DescendantFonts')) || (subtype ?? '').startsWith('CIDFontType')) return { outcome: 'unsupported/composite-font' };
  const fd = dict.lookup(PDFName.of('FontDescriptor'));
  if (fd instanceof PDFDict && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => fd.has(PDFName.of(k)))) return { outcome: 'unsupported/embedded-font' };
  const baseFont = nameOf(dict.lookup(PDFName.of('BaseFont')));
  const encRaw = dict.lookup(PDFName.of('Encoding'));
  const encoding = encRaw === undefined ? 'StandardEncoding' : nameOf(encRaw);
  if (subtype !== 'Type1' || !STANDARD_12.has(baseFont) || !ALLOWED_ENCODINGS.has(encoding)) return { outcome: 'unsupported/font-outside-subset' };
  if (dict.has(PDFName.of('ToUnicode')) && !hooks.disableToUnicodeRule) return { outcome: 'uncertain/tounicode-present' };
  return { outcome: null, baseFont, encoding };
}

const lookupRef = (context, v) => (v instanceof PDFRef ? context.lookup(v) : v);

/** Walks fonts reachable from page resources, including Form XObjects (acyclic, depth ≤ 8). */
function walkPage(context, resources, hooks) {
  const outcomes = [];
  const accepted = [];
  const visit = (res, depth, path) => {
    if (!(res instanceof PDFDict)) return;
    const fontsRaw = res.get(PDFName.of('Font'));
    if (fontsRaw !== undefined) {
      const fonts = lookupRef(context, fontsRaw);
      if (!(fonts instanceof PDFDict)) outcomes.push('uncertain/font-unresolved');
      else for (const [, v] of fonts.entries()) {
        const f = lookupRef(context, v);
        if (!(f instanceof PDFDict)) { outcomes.push('uncertain/font-unresolved'); continue; }
        const c = classifyFont(f, hooks);
        if (c.outcome) outcomes.push(c.outcome); else accepted.push({ baseFont: c.baseFont, encoding: c.encoding });
      }
    }
    const xo = lookupRef(context, res.get(PDFName.of('XObject')));
    if (!(xo instanceof PDFDict)) return;
    for (const [, v] of xo.entries()) {
      const s = lookupRef(context, v);
      if (!(s instanceof PDFRawStream) || nameOf(s.dict.lookup(PDFName.of('Subtype'))) !== 'Form') continue;
      const key = v instanceof PDFRef ? v.toString() : null;
      if ((key && path.includes(key)) || depth + 1 > 8) fail('unsupported', 'form-xobject');
      visit(lookupRef(context, s.dict.get(PDFName.of('Resources'))), depth + 1, key ? [...path, key] : path);
    }
  };
  visit(resources, 0, []);
  return { outcomes, accepted };
}

function contentRefs(pageNode) {
  const c = pageNode.get(PDFName.of('Contents'));
  if (c instanceof PDFRef) return [c];
  if (c instanceof PDFArray) return c.asArray().filter((x) => x instanceof PDFRef);
  return [];
}
const countDo = (buf) => (Buffer.from(buf).toString('latin1').match(/\bDo\b/g) ?? []).length;

/** Conservative expanded content work: content bytes plus, per `Do`, the largest reachable form's work. */
function operatorWork(context, decoded, pages) {
  const memo = new Map();
  const formsWork = (res, path) => {
    const xo = lookupRef(context, res instanceof PDFDict ? res.get(PDFName.of('XObject')) : undefined);
    let max = 0;
    if (xo instanceof PDFDict) for (const [, v] of xo.entries()) {
      if (!(v instanceof PDFRef) || path.includes(v.toString())) continue;
      const s = context.lookup(v);
      if (!(s instanceof PDFRawStream) || nameOf(s.dict.lookup(PDFName.of('Subtype'))) !== 'Form') continue;
      const k = v.toString();
      if (!memo.has(k)) {
        const bytes = decoded.get(k) ?? Buffer.alloc(0);
        memo.set(k, bytes.length + countDo(bytes) * formsWork(lookupRef(context, s.dict.get(PDFName.of('Resources'))), [...path, k]));
      }
      max = Math.max(max, memo.get(k));
    }
    return max;
  };
  let total = 0;
  for (const page of pages) {
    const res = page.node.Resources();
    const inner = formsWork(res, []);
    for (const ref of contentRefs(page.node)) {
      const bytes = decoded.get(ref.toString()) ?? Buffer.alloc(0);
      total += bytes.length + countDo(bytes) * inner;
      if (total > L.maxOperatorWorkBytes) fail('too-large', 'operator-work');
    }
  }
}

function nonEmptyValue(v) {
  if (v === undefined) return false;
  if (v instanceof PDFString || v instanceof PDFHexString) return v.decodeText().length > 0;
  if (v instanceof PDFArray) return v.size() > 0;
  return true;
}

/** AcroForm/XFA and annotations (§12.4 item 6-7). Returns per-page flags. */
function formsAndAnnotations(doc, pages) {
  const context = doc.context;
  const pageIndexByRef = new Map(pages.map((p, i) => [p.ref.toString(), i]));
  const annotPage = new Map();
  const formPages = new Set();
  const annotationPages = new Set();
  pages.forEach((p, i) => {
    const annots = lookupRef(context, p.node.get(PDFName.of('Annots')));
    if (!(annots instanceof PDFArray)) return;
    for (const a of annots.asArray()) {
      if (a instanceof PDFRef) annotPage.set(a.toString(), i);
      const d = lookupRef(context, a);
      if (!(d instanceof PDFDict)) continue;
      const sub = nameOf(d.lookup(PDFName.of('Subtype')));
      if (sub === 'Link' || !d.has(PDFName.of('AP'))) continue;
      if (sub === 'Widget') formPages.add(i); else annotationPages.add(i);
    }
  });
  const acro = lookupRef(context, doc.catalog.get(PDFName.of('AcroForm')));
  if (acro instanceof PDFDict) {
    if (acro.has(PDFName.of('XFA'))) fail('unsupported', 'xfa');
    let count = 0;
    const locate = (ref, dict) => {
      const p = dict.get(PDFName.of('P'));
      if (p instanceof PDFRef && pageIndexByRef.has(p.toString())) return pageIndexByRef.get(p.toString());
      if (ref && annotPage.has(ref.toString())) return annotPage.get(ref.toString());
      return undefined;
    };
    const visit = (ref, depth) => {
      if (depth > 16 || ++count > 1000) fail('unsupported', 'interactive-form');
      const d = lookupRef(context, ref);
      if (!(d instanceof PDFDict)) return;
      const kids = lookupRef(context, d.get(PDFName.of('Kids')));
      const kidList = kids instanceof PDFArray ? kids.asArray() : [];
      const fieldKids = kidList.filter((k) => { const kd = lookupRef(context, k); return kd instanceof PDFDict && kd.has(PDFName.of('T')); });
      if (fieldKids.length > 0) { for (const k of fieldKids) visit(k, depth + 1); return; }
      const widgets = kidList.length > 0 ? kidList.map((k) => [k, lookupRef(context, k)]) : [[ref, d]];
      const valued = nonEmptyValue(d.lookup(PDFName.of('V'))) || widgets.some(([, w]) => w instanceof PDFDict && w.has(PDFName.of('AP')));
      if (!valued) return;
      for (const [wref, w] of widgets) {
        const idx = w instanceof PDFDict ? locate(wref instanceof PDFRef ? wref : null, w) : undefined;
        if (idx === undefined) fail('unsupported', 'interactive-form');
        formPages.add(idx);
      }
    };
    const fields = lookupRef(context, acro.get(PDFName.of('Fields')));
    if (fields instanceof PDFArray) for (const f of fields.asArray()) visit(f, 1);
  }
  return { formPages, annotationPages };
}

async function preScan(bytes, hooks) {
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: true });
  } catch {
    fail('invalid', 'malformed');
  }
  if (doc.isEncrypted) fail('unsupported', 'encrypted');
  const context = doc.context;
  if (context.enumerateIndirectObjects().length > L.maxObjects) fail('too-large', 'objects');
  const decoded = decodeStreams(context);
  const featureHit = !hooks.disableScan && (scanBytes(bytes) || [...decoded.values()].some(scanBytes) || scanParsedObjects(context));
  let pages;
  try { pages = doc.getPages(); } catch { fail('invalid', 'malformed'); }
  operatorWork(context, decoded, pages);
  const walks = pages.map((p) => walkPage(context, p.node.Resources(), hooks));
  const { formPages, annotationPages } = formsAndAnnotations(doc, pages);
  return { pageCount: pages.length, featureHit, walks, formPages, annotationPages };
}

// ---------- PDF.js ----------
const SAFE_OPTIONS = Object.freeze({
  isEvalSupported: false, enableXfa: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: true, disableAutoFetch: true,
  disableStream: true, disableRange: true, useWorkerFetch: false, isOffscreenCanvasSupported: false, verbosity: 0, fontExtraProperties: true,
});

function opSets(OPS) {
  return {
    text: new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]),
    image: new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintImageXObjectRepeat,
      OPS.paintImageMaskXObjectRepeat, OPS.paintImageMaskXObjectGroup, OPS.paintInlineImageXObjectGroup, OPS.paintSolidColorImageMask]),
    paint: new Set([OPS.stroke, OPS.closeStroke, OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke,
      OPS.closeEOFillStroke, OPS.shadingFill, OPS.rawFillPath]),
  };
}

const isGlyph = (x) => x !== null && typeof x === 'object' && !Array.isArray(x) && ('unicode' in x || 'fontChar' in x);
function collectGlyphs(args, out) {
  for (const a of args ?? []) {
    if (Array.isArray(a)) collectGlyphs(a, out);
    else if (isGlyph(a)) out.push(a);
  }
}

function analyzeOperators(ol, OPS, sets) {
  const stack = [];
  let cur = { mode: 0, font: null };
  const r = { hasText: false, paints: false, images: false, invisible: false, glyphs: [] };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i];
    const args = ol.argsArray[i];
    if (fn === OPS.save || fn === OPS.paintFormXObjectBegin) stack.push({ ...cur });
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) cur = stack.pop() ?? cur;
    else if (fn === OPS.setFont) cur.font = args?.[0] ?? null;
    else if (fn === OPS.setTextRenderingMode) cur.mode = args?.[0];
    else if (fn === OPS.constructPath) { if (args?.[0] !== OPS.endPath) r.paints = true; }
    else if (sets.image.has(fn)) { r.paints = true; r.images = true; }
    else if (sets.paint.has(fn)) r.paints = true;
    else if (sets.text.has(fn)) {
      r.hasText = true;
      if (cur.mode === 3 || cur.mode === 7) r.invisible = true;
      const gs = [];
      collectGlyphs(args, gs);
      for (const g of gs) r.glyphs.push({ font: cur.font, glyph: g });
    }
  }
  return r;
}

const isControlChar = (u) => /[\u0000-\u001f\u007f-\u009f]/u.test(u);
const nonSpace = (s) => [...s.normalize('NFKC')].filter((c) => /\S/u.test(c)).join('');

/** Encoding oracle and inspection checks for a walk-accepted text page (§13.1, §14.2). */
function oraclePage(ops, fontsByName, accepted, hooks) {
  const glyphs = ops.glyphs.map(({ font, glyph }) => ({ font, glyph: hooks.glyph ? hooks.glyph({ ...glyph }) : glyph }));
  const issues = [];
  const fontInfo = new Map();
  for (const name of new Set(glyphs.map((g) => g.font))) {
    let fd = fontsByName(name);
    if (fd && hooks.fontExport) fd = hooks.fontExport({ ...fd });
    if (!fd || typeof fd.name !== 'string' || !Array.isArray(fd.defaultEncoding)) { issues.push('uncertain/font-inspection-unavailable'); continue; }
    if (fd.composite === true || fd.isType3Font === true || fd.missingFile === false || fd.type !== 'Type1') { issues.push('uncertain/font-inspection-mismatch'); continue; }
    const encs = [...new Set(accepted.filter((a) => a.baseFont === fd.name).map((a) => a.encoding))];
    if (encs.length === 0) { issues.push('uncertain/font-unresolved'); continue; }
    if (encs.length > 1) { issues.push('uncertain/font-inspection-mismatch'); continue; }
    const diff = fd.differences;
    if (diff && typeof diff === 'object' && Object.keys(diff).length > 0) { issues.push('uncertain/encoding-oracle-mismatch'); continue; }
    fontInfo.set(name, { fd, encoding: encs[0] });
  }
  for (const { font, glyph } of glyphs) {
    const info = fontInfo.get(font);
    if (!info) continue;
    const code = glyph.originalCharCode;
    if (!Number.isSafeInteger(code) || code < 0 || code > 255) { issues.push('uncertain/font-inspection-unavailable'); continue; }
    const expectedName = expectedGlyphName(info.encoding, code);
    const expected = expectedName === undefined ? undefined : AGL[expectedName];
    if (expected === undefined || isControlChar(expected) || info.fd.defaultEncoding[code] !== expectedName || glyph.unicode !== expected) {
      issues.push('uncertain/encoding-oracle-mismatch');
    }
  }
  return { issue: worst(issues), glyphText: glyphs.map((g) => (typeof g.glyph.unicode === 'string' ? g.glyph.unicode : '')).join('') };
}

async function loadPdfjs() {
  return import('pdfjs-dist/legacy/build/pdf.mjs');
}

// ---------- assembly ----------
const WARNING_ORDER = ['pages-not-extracted', 'blank-pages', 'images-not-read', 'annotations-not-extracted', 'bidi-controls',
  'field-value-too-long', 'field-unsafe-value', 'ambiguous-date', 'invalid-date', 'no-usable-text'];

function pageEntry(page, stateReason, text) {
  if (stateReason === 'text') return { page, state: 'text', text, mapping: 'standard-encoding' };
  if (stateReason === 'blank' || stateReason === 'image-only') return { page, state: stateReason, text: '' };
  const [state, reason] = stateReason.split('/');
  return { page, state, text: '', reason };
}

async function extract(bytes, hooks) {
  const documentSha256 = createHash('sha256').update(bytes).digest('hex');
  const scan = await preScan(bytes, hooks);
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), ...SAFE_OPTIONS });
  let pdf;
  try {
    pdf = await task.promise;
  } catch (e) {
    await task.destroy().catch(() => {});
    if (e && e.name === 'PasswordException') fail('unsupported', 'encrypted');
    fail('invalid', 'malformed');
  }
  try {
    const numPages = hooks.pdfjsPageCount ? hooks.pdfjsPageCount(pdf.numPages) : pdf.numPages;
    if (numPages !== scan.pageCount) fail('invalid', 'parser-disagreement');
    if (numPages > L.maxPages) fail('too-large', 'pages');
    if (numPages < 1) fail('invalid', 'malformed');
    const sets = opSets(pdfjs.OPS);
    let totalOps = 0;
    let totalItems = 0;
    const results = [];
    for (let i = 0; i < numPages; i++) {
      const walk = scan.walks[i];
      const structural = worst([...walk.outcomes, ...(scan.formPages.has(i) ? ['unsupported/form-field-values'] : [])]);
      let page; let ol; let tc;
      try {
        page = await pdf.getPage(i + 1);
        ol = await page.getOperatorList();
        tc = await page.getTextContent({ includeMarkedContent: false });
      } catch (e) {
        if (e instanceof Fail) throw e;
        // A page already withheld by the walk or scan keeps its withheld state; otherwise fail the request.
        const withheld = scan.featureHit ? 'unsupported/font-feature-detected' : structural;
        if (withheld) { results.push({ stateReason: withheld, text: '', images: false }); continue; }
        fail('invalid', 'page-text');
      }
      totalOps += ol.fnArray.length;
      if (ol.fnArray.length > L.maxOperatorsPerPage || totalOps > L.maxOperatorsTotal) fail('too-large', 'operators');
      totalItems += tc.items.length;
      if (totalItems > L.maxTextItems) fail('too-large', 'text-items');
      const ops = analyzeOperators(ol, pdfjs.OPS, sets);
      let stateReason;
      let text = '';
      if (scan.formPages.has(i) && !(scan.featureHit && ops.hasText)) stateReason = 'unsupported/form-field-values';
      else if (!ops.hasText) stateReason = ops.paints ? 'image-only' : 'blank';
      else if (scan.featureHit) stateReason = 'unsupported/font-feature-detected';
      else if (structural) stateReason = structural;
      else {
        const fontsByName = (n) => { try { return n && page.commonObjs.has(n) ? page.commonObjs.get(n) : undefined; } catch { return undefined; } };
        const oracle = oraclePage(ops, fontsByName, walk.accepted, hooks);
        const canonical = canonicalPageText(tc.items.filter((it) => typeof it.str === 'string'));
        if (oracle.issue) stateReason = oracle.issue;
        else if (ops.invisible) stateReason = 'uncertain/invisible-text';
        else if (nonSpace(oracle.glyphText) !== nonSpace(tc.items.map((it) => it.str ?? '').join(''))) stateReason = 'uncertain/text-content-mismatch';
        else if (pageTextIssue(canonical)) stateReason = `uncertain/${pageTextIssue(canonical)}`;
        else if (isWhitespaceOnly(canonical)) stateReason = 'uncertain/text-content-mismatch';
        else { stateReason = 'text'; text = canonical; }
      }
      results.push({ stateReason, text, images: ops.images });
    }

    const pages = results.map((r, i) => pageEntry(i + 1, r.stateReason, r.text));
    const outputChars = pages.reduce((n, p) => n + p.text.length, 0);
    if (outputChars > L.maxOutputChars) fail('too-large', 'output-chars');
    pageOffsets(pages.map((p) => p.text)).forEach((o, i) => Object.assign(pages[i], o));

    const pagesWhere = (pred) => pages.filter(pred).map((p) => p.page);
    const warn = [];
    const withheld = pagesWhere((p) => p.state !== 'text' && p.state !== 'blank');
    if (withheld.length) warn.push({ code: 'pages-not-extracted', pages: withheld });
    const blank = pagesWhere((p) => p.state === 'blank');
    if (blank.length) warn.push({ code: 'blank-pages', pages: blank });
    const images = pagesWhere((p) => p.state === 'text' && results[p.page - 1].images);
    if (images.length) warn.push({ code: 'images-not-read', pages: images });
    const annots = [...scan.annotationPages].sort((a, b) => a - b).map((i) => i + 1);
    if (annots.length) warn.push({ code: 'annotations-not-extracted', pages: annots });
    const bidi = pagesWhere((p) => p.state === 'text' && hasBidiControls(p.text));
    if (bidi.length) warn.push({ code: 'bidi-controls', pages: bidi });

    const textPages = pages.filter((p) => p.state === 'text');
    const base = { extractorVersion: EXTRACTOR_VERSION, documentSha256, pageCount: numPages, pages };
    if (textPages.length === 0) {
      warn.push({ code: 'no-usable-text' });
      return { status: 'no-usable-text', ...base, fields: [], warnings: warn, limits: { ...L } };
    }
    const completeness = withheld.length || images.length || annots.length ? 'partial' : 'complete';
    const { fields, warnings: matcherWarnings } = matchFields(textPages.map((p) => ({ page: p.page, text: p.text })), completeness);
    if (fields.length > L.maxFields) fail('too-large', 'fields');
    const warnings = [...warn, ...matcherWarnings].sort((a, b) => WARNING_ORDER.indexOf(a.code) - WARNING_ORDER.indexOf(b.code));
    return { status: 'ready', completeness, ...base, fields, warnings, limits: { ...L } };
  } finally {
    await task.destroy().catch(() => {});
  }
}

/**
 * Returns a child outcome. Known failures become `{ status: 'failed', kind, reason }`; unexpected errors
 * propagate so the child entry exits non-zero (parent: child-crashed). `hooks` are test-only.
 */
export async function extractPdf(bytes, hooks = {}) {
  try {
    return await extract(bytes, hooks);
  } catch (e) {
    if (e instanceof Fail) return { status: 'failed', kind: e.kind, reason: e.reason };
    throw e;
  }
}
