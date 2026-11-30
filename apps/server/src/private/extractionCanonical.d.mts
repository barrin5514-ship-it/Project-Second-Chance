export type FieldKey = 'document-type' | 'pre-adverse-notice-marker' | 'adverse-notice-marker' | 'case-number' | 'court-name'
  | 'organization-name' | 'stated-date' | 'quoted-passage';
export const FIELD_KEYS: readonly FieldKey[];
export type DateTransform = { kind: 'date-iso'; normalized: string };
export type ExtractedField = { id: string; key: FieldKey; state: 'extracted'; value: string; transform: DateTransform | null;
  source: { page: number; start: number; end: number; excerpt: string } };
export type UnknownField = { id: string; key: FieldKey; state: 'unknown'; value: null; transform: null; source: null;
  unknownReason: 'not-found' | 'not-found-in-extracted-pages' | 'candidates-withheld' };
export type Field = ExtractedField | UnknownField;
export type MatcherWarning = { code: 'field-value-too-long' | 'field-unsafe-value' | 'ambiguous-date' | 'invalid-date'; count: number; pages: number[] };
export type TextItemLike = { str: string; hasEOL?: boolean };
export type PageTextIssue = 'control-characters' | 'unmapped-glyphs';

export function canonicalPageText(items: readonly TextItemLike[]): string;
export function pageTextIssue(text: string): PageTextIssue | null;
export function hasBidiControls(text: string): boolean;
export function isWhitespaceOnly(text: string): boolean;
export function pageOffsets(texts: readonly string[]): Array<{ charStart: number; charEnd: number }>;
export function dateTransform(excerpt: string): DateTransform | null;
export function fieldId(page: number, start: number, end: number, key: FieldKey): string;
export function matchFields(pages: ReadonlyArray<{ page: number; text: string }>, completeness: 'complete' | 'partial'):
  { fields: Field[]; warnings: MatcherWarning[] };
