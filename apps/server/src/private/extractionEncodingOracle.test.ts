import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { AGL, ENCODINGS, expectedGlyphName, expectedUnicode, type OracleEncoding } from './extractionEncodingOracle.mjs';

// T-F-15. The published PDF 32000-1 Annex D was not fetched in this session. The committed tables are
// compared against two separately maintained implementations: pdf-lib's WinAnsi mapping and the
// tables inside the installed PDF.js worker (test-only source read; production never uses them),
// plus the WHATWG windows-1252 / macintosh decoders. Every intentional difference is listed here.

const require = createRequire(import.meta.url);
const workerSource = readFileSync(require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs'), 'utf8');
function pdfjsTable(name: string): string[] {
  const m = new RegExp(`^const ${name} = (\\[.*\\]);$`, 'm').exec(workerSource);
  if (!m) throw new Error(`table ${name} not found`);
  return JSON.parse(m[1]!) as string[];
}

const WINANSI_UNDEFINED = [0x7f, 0x81, 0x8d, 0x8f, 0x90, 0x9d];
// PDF MacRomanEncoding has no entries for these Mac OS Roman symbol positions (fail closed).
const MACROMAN_UNDEFINED = [0xad, 0xb0, 0xb2, 0xb3, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xbd, 0xc3, 0xc5, 0xc6, 0xd7, 0xf0];

describe('T-F-15 committed encoding tables', () => {
  it('each table has 256 entries and codes 0..31 are undefined', () => {
    for (const enc of Object.keys(ENCODINGS) as OracleEncoding[]) {
      expect(ENCODINGS[enc]).toHaveLength(256);
      for (let c = 0; c < 32; c++) expect(ENCODINGS[enc][c]).toBeUndefined();
    }
  });

  it('WinAnsiEncoding equals pdf-lib WinAnsi (name and code) for every defined code, and the six Annex D gaps are undefined', () => {
    const sf = require('@pdf-lib/standard-fonts') as { Encodings: { WinAnsi: { unicodeMappings: Record<string, [number, string]> } } };
    const byCode = new Map<number, [number, string]>();
    for (const [u, [code, name]] of Object.entries(sf.Encodings.WinAnsi.unicodeMappings)) if (!byCode.has(code)) byCode.set(code, [Number(u), name]);
    for (let c = 32; c < 256; c++) {
      if (WINANSI_UNDEFINED.includes(c)) { expect(expectedGlyphName('WinAnsiEncoding', c)).toBeUndefined(); continue; }
      if (c === 0x9f) {
        // Recorded discrepancy: pdf-lib names U+0178 at 0x9F 'ydieresis'; AGL and the PDF.js table use 'Ydieresis'.
        expect(byCode.get(c)).toEqual([0x178, 'ydieresis']);
        expect(expectedGlyphName('WinAnsiEncoding', c)).toBe('Ydieresis');
        expect(expectedUnicode('WinAnsiEncoding', c)).toBe('Ÿ');
        continue;
      }
      expect([c, expectedGlyphName('WinAnsiEncoding', c)]).toEqual([c, byCode.get(c)?.[1]]);
    }
  });

  it('WinAnsi Unicode equals the windows-1252 decoder except the AGL space/hyphen names at 0xA0/0xAD', () => {
    const dec = new TextDecoder('windows-1252');
    for (let c = 32; c < 256; c++) {
      if (WINANSI_UNDEFINED.includes(c)) { expect(expectedUnicode('WinAnsiEncoding', c)).toBeUndefined(); continue; }
      const want = c === 0xa0 ? ' ' : c === 0xad ? '-' : dec.decode(new Uint8Array([c]));
      expect([c, expectedUnicode('WinAnsiEncoding', c)]).toEqual([c, want]);
    }
  });

  it('MacRoman Unicode equals the macintosh decoder except 0xCA space, 0xDB currency and the 15 omitted symbol codes', () => {
    const dec = new TextDecoder('macintosh');
    for (let c = 32; c < 256; c++) {
      if (c === 0x7f || MACROMAN_UNDEFINED.includes(c)) { expect(expectedUnicode('MacRomanEncoding', c)).toBeUndefined(); continue; }
      const want = c === 0xca ? ' ' : c === 0xdb ? '¤' : dec.decode(new Uint8Array([c]));
      expect([c, expectedUnicode('MacRomanEncoding', c)]).toEqual([c, want]);
    }
  });

  it('every table agrees with the installed PDF.js worker table at every code the committed table defines', () => {
    for (const enc of ['StandardEncoding', 'WinAnsiEncoding', 'MacRomanEncoding'] as const) {
      const theirs = pdfjsTable(enc);
      for (let c = 0; c < 256; c++) {
        const ours = ENCODINGS[enc][c];
        if (ours !== undefined) expect([enc, c, ours]).toEqual([enc, c, theirs[c]]);
      }
    }
  });

  it('StandardEncoding spot values from Annex D', () => {
    const spots: Array<[number, string, string]> = [
      [0x27, 'quoteright', '’'], [0x60, 'quoteleft', '‘'], [0xa4, 'fraction', '⁄'], [0xa9, 'quotesingle', "'"],
      [0xae, 'fi', 'ﬁ'], [0xaf, 'fl', 'ﬂ'], [0xe8, 'Lslash', 'Ł'], [0xf5, 'dotlessi', 'ı'], [0xfb, 'germandbls', 'ß'],
      [0xcf, 'caron', 'ˇ'], [0xcd, 'hungarumlaut', '˝'],
    ];
    for (const [c, name, u] of spots) {
      expect(expectedGlyphName('StandardEncoding', c)).toBe(name);
      expect(expectedUnicode('StandardEncoding', c)).toBe(u);
    }
    for (const c of [0x7f, 0x80, 0xa0, 0xb0, 0xbe, 0xc0, 0xc9, 0xcc, 0xe0, 0xe2, 0xff]) expect(expectedGlyphName('StandardEncoding', c)).toBeUndefined();
  });

  it('every glyph name used by a table has an AGL entry, and lookups outside 0..255 or non-integers are undefined', () => {
    for (const enc of Object.keys(ENCODINGS) as OracleEncoding[]) {
      for (const name of ENCODINGS[enc]) if (name !== undefined) expect([name, typeof AGL[name]]).toEqual([name, 'string']);
    }
    expect(expectedUnicode('WinAnsiEncoding', 256)).toBeUndefined();
    expect(expectedUnicode('WinAnsiEncoding', -1)).toBeUndefined();
    expect(expectedUnicode('WinAnsiEncoding', 65.5)).toBeUndefined();
    expect(expectedUnicode('WinAnsiEncoding', 0x41)).toBe('A');
  });
});
