// Engine limits and version binding (contract §12.5, §13.1). Module constants; no caller override.
export const PDFJS_VERSION = '6.5.438';
export const EXTRACTOR_VERSION = `myra-l2-engine/r4+pdfjs-dist@${PDFJS_VERSION}`;

export const ENGINE_LIMITS = Object.freeze({
  maxInputBytes: 5242880, maxPages: 50, maxObjects: 20000, maxStreamDecodedBytes: 2000000,
  maxAggregateDecodedBytes: 25000000, maxOperatorWorkBytes: 50000000, maxOperatorsPerPage: 200000,
  maxOperatorsTotal: 2000000, maxTextItems: 100000, maxOutputChars: 200000, maxFields: 200,
  maxFieldValueChars: 1000, maxResultFrameBytes: 4194304, wallTimeoutMs: 8000,
  terminationGraceMs: 2000, jobMemoryBytes: 268435456, v8MaxOldSpaceMb: 96,
});
