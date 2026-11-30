import type { Field } from './extractionCanonical.mjs';
import type { EngineLimits } from './extractionLimits.mjs';

export type UnsupportedPageReason = 'font-feature-detected' | 'type3-font' | 'composite-font' | 'embedded-font' | 'font-outside-subset' | 'form-field-values';
export type UncertainPageReason = 'font-unresolved' | 'tounicode-present' | 'encoding-oracle-mismatch' | 'font-inspection-mismatch'
  | 'font-inspection-unavailable' | 'unmapped-glyphs' | 'text-content-mismatch' | 'invisible-text' | 'control-characters';
type PageBase = { page: number; charStart: number; charEnd: number };
export type PageResult =
  | (PageBase & { state: 'text'; text: string; mapping: 'standard-encoding' })
  | (PageBase & { state: 'blank' | 'image-only'; text: '' })
  | (PageBase & { state: 'unsupported'; text: ''; reason: UnsupportedPageReason })
  | (PageBase & { state: 'uncertain'; text: ''; reason: UncertainPageReason });
export type Warning =
  | { code: 'pages-not-extracted' | 'blank-pages' | 'images-not-read' | 'annotations-not-extracted' | 'bidi-controls'; pages: number[] }
  | { code: 'field-value-too-long' | 'field-unsafe-value' | 'ambiguous-date' | 'invalid-date'; count: number; pages: number[] }
  | { code: 'no-usable-text' };
export type ReadyOutcome = { status: 'ready'; completeness: 'complete' | 'partial'; extractorVersion: string; documentSha256: string;
  pageCount: number; pages: PageResult[]; fields: Field[]; warnings: Warning[]; limits: EngineLimits };
export type NoUsableTextOutcome = { status: 'no-usable-text'; extractorVersion: string; documentSha256: string; pageCount: number;
  pages: PageResult[]; fields: []; warnings: Warning[]; limits: EngineLimits };
export type ChildFailed = { status: 'failed'; kind: string; reason: string };
export type ChildOutcome = ReadyOutcome | NoUsableTextOutcome | ChildFailed;

export type CoreTestHooks = {
  disableScan?: boolean;
  disableToUnicodeRule?: boolean;
  fontExport?: (data: Record<string, unknown>) => Record<string, unknown>;
  glyph?: (g: Record<string, unknown>) => Record<string, unknown>;
  pdfjsPageCount?: (n: number) => number;
};
export function extractPdf(bytes: Uint8Array, hooks?: CoreTestHooks): Promise<ChildOutcome>;
