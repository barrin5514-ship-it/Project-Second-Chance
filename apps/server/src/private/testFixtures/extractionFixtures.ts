// Synthetic, fictional PDF builders for engine tests (test-only; never imported by production code).
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef, PDFString, StandardFonts, type PDFPage } from 'pdf-lib';

export type FontSpec = Record<string, unknown>;

export async function helveticaDoc(pages: string[][], opts: { font?: StandardFonts; objectStreams?: boolean } = {}): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(opts.font ?? StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([612, 792]);
    let y = 720;
    for (const line of lines) {
      page.drawText(line, { x: 50, y, size: 11, font });
      y -= 22;
    }
  }
  return Buffer.from(await doc.save({ useObjectStreams: opts.objectStreams ?? false }));
}

/** Hex-encodes single-byte character codes for a raw `Tj`. */
export const hexCodes = (codes: number[]) => `<${codes.map((c) => c.toString(16).padStart(2, '0')).join('')}>`;
export const latin1Codes = (s: string) => [...s].map((c) => c.charCodeAt(0));

function toPdf(doc: PDFDocument, value: unknown): unknown {
  if (value instanceof PDFRef || value instanceof PDFDict || value instanceof PDFArray) return value;
  if (typeof value === 'string' && value.startsWith('/')) return PDFName.of(value.slice(1));
  if (Array.isArray(value)) return doc.context.obj(value.map((v) => toPdf(doc, v)) as never);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = toPdf(doc, v);
    return doc.context.obj(out as never);
  }
  return value;
}

export function addFont(doc: PDFDocument, spec: FontSpec): PDFRef {
  return doc.context.register(toPdf(doc, spec) as PDFDict);
}

export function addStream(doc: PDFDocument, content: string | Uint8Array, dict: FontSpec = {}, compress = false): PDFRef {
  const bytes = typeof content === 'string' ? Buffer.from(content, 'latin1') : content;
  const stream = compress ? doc.context.flateStream(bytes, toPdf(doc, dict) as never) : doc.context.stream(bytes, toPdf(doc, dict) as never);
  return doc.context.register(stream);
}

/** A page whose resources map each `/Fn` name to the given font refs and whose content is raw operators. */
export function rawPage(doc: PDFDocument, fonts: Record<string, PDFRef>, content: string, extra: { xobjects?: Record<string, PDFRef> } = {}): PDFPage {
  const page = doc.addPage([612, 792]);
  const fontDict = doc.context.obj({});
  for (const [name, ref] of Object.entries(fonts)) fontDict.set(PDFName.of(name), ref);
  const resources = doc.context.obj({ Font: fontDict });
  if (extra.xobjects) {
    const xo = doc.context.obj({});
    for (const [name, ref] of Object.entries(extra.xobjects)) xo.set(PDFName.of(name), ref);
    resources.set(PDFName.of('XObject'), xo);
  }
  page.node.set(PDFName.of('Resources'), resources);
  page.node.set(PDFName.of('Contents'), addStream(doc, content));
  return page;
}

export const textOps = (font: string, hex: string, pre = '') => `BT /${font} 12 Tf ${pre} 50 700 Td ${hex} Tj ET`;
export const standardFont = (baseFont: string, encoding?: string, extra: FontSpec = {}): FontSpec =>
  ({ Type: '/Font', Subtype: '/Type1', BaseFont: `/${baseFont}`, ...(encoding ? { Encoding: `/${encoding}` } : {}), ...extra });

export async function singleRawFontDoc(spec: FontSpec | ((doc: PDFDocument) => FontSpec), codes: number[], pre = ''): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const ref = addFont(doc, typeof spec === 'function' ? spec(doc) : spec);
  rawPage(doc, { F1: ref }, textOps('F1', hexCodes(codes), pre));
  return save(doc);
}

export async function save(doc: PDFDocument, objectStreams = false): Promise<Buffer> {
  return Buffer.from(await doc.save({ useObjectStreams: objectStreams }));
}

export function addRectanglePage(doc: PDFDocument): PDFPage {
  const page = doc.addPage([612, 792]);
  page.drawRectangle({ x: 10, y: 10, width: 50, height: 50 });
  return page;
}

/** Adds a FreeText annotation with an appearance stream to `page`. */
export function addFreeTextAnnotation(doc: PDFDocument, page: PDFPage): void {
  const ap = addStream(doc, '0 0 1 rg 0 0 10 10 re f', { Type: '/XObject', Subtype: '/Form', BBox: [0, 0, 10, 10] });
  const annot = doc.context.register(doc.context.obj({
    Type: PDFName.of('Annot'), Subtype: PDFName.of('FreeText'), Rect: [10, 10, 20, 20].map((n) => PDFNumber.of(n)),
    Contents: PDFString.of('Synthetic note'), AP: doc.context.obj({ N: ap }),
  } as never));
  page.node.set(PDFName.of('Annots'), doc.context.obj([annot]));
}

export async function pageCountDoc(n: number): Promise<Buffer> {
  return helveticaDoc(Array.from({ length: n }, (_, i) => [`Synthetic page ${i + 1}`]));
}

/** A valid Helvetica text PDF padded with an unreferenced image-typed stream to exactly `target` bytes. */
export async function paddedDoc(target: number): Promise<Buffer> {
  let pad = target - 2_000;
  for (let attempt = 0; attempt < 6; attempt++) {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    doc.addPage([612, 792]).drawText('Synthetic padded page', { x: 50, y: 700, size: 11, font });
    addStream(doc, new Uint8Array(Math.max(0, pad)), { Type: '/XObject', Subtype: '/Image', Width: 1, Height: 1, ColorSpace: '/DeviceGray', BitsPerComponent: 8, Filter: '/DCTDecode' });
    const bytes = await save(doc);
    if (bytes.length === target) return bytes;
    pad += target - bytes.length;
  }
  throw new Error('could not pad to target size');
}
