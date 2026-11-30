export const PDFJS_VERSION: string;
export const EXTRACTOR_VERSION: string;
export interface EngineLimits {
  maxInputBytes: number; maxPages: number; maxObjects: number; maxStreamDecodedBytes: number;
  maxAggregateDecodedBytes: number; maxOperatorWorkBytes: number; maxOperatorsPerPage: number;
  maxOperatorsTotal: number; maxTextItems: number; maxOutputChars: number; maxFields: number;
  maxFieldValueChars: number; maxResultFrameBytes: number; wallTimeoutMs: number;
  terminationGraceMs: number; jobMemoryBytes: number; v8MaxOldSpaceMb: number;
}
export const ENGINE_LIMITS: Readonly<EngineLimits>;
