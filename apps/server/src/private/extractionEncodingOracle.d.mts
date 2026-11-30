export type OracleEncoding = 'StandardEncoding' | 'WinAnsiEncoding' | 'MacRomanEncoding';
export const ENCODINGS: Readonly<Record<OracleEncoding, ReadonlyArray<string | undefined>>>;
export const AGL: Readonly<Record<string, string>>;
export function expectedGlyphName(encoding: OracleEncoding, code: number): string | undefined;
export function expectedUnicode(encoding: OracleEncoding, code: number): string | undefined;
