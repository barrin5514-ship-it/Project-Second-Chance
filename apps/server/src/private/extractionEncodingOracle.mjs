// Committed encoding oracle (contract §13.1, §14.2): PDF 32000-1 Annex D code → glyph name for the three
// allowed simple encodings, and the Adobe Glyph List subset (glyph name → Unicode) those names need.
// Independent of PDF.js at runtime. Codes Annex D leaves unassigned are undefined here (fail closed):
// WinAnsi 0x7F/0x81/0x8D/0x8F/0x90/0x9D are NOT treated as bullet, and the 15 Mac OS Roman symbol
// positions are absent from MacRomanEncoding.

const ASCII_NAMES = [
  'space', 'exclam', 'quotedbl', 'numbersign', 'dollar', 'percent', 'ampersand', 'quotesingle', 'parenleft', 'parenright',
  'asterisk', 'plus', 'comma', 'hyphen', 'period', 'slash', 'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven',
  'eight', 'nine', 'colon', 'semicolon', 'less', 'equal', 'greater', 'question', 'at',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  'bracketleft', 'backslash', 'bracketright', 'asciicircum', 'underscore', 'grave',
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
  'braceleft', 'bar', 'braceright', 'asciitilde',
]; // codes 0x20..0x7E

// Latin-1 supplement names for U+00A1..U+00FF in code-point order (AGL).
const LATIN1_NAMES = [
  'exclamdown', 'cent', 'sterling', 'currency', 'yen', 'brokenbar', 'section', 'dieresis', 'copyright', 'ordfeminine',
  'guillemotleft', 'logicalnot', 'hyphen', 'registered', 'macron', 'degree', 'plusminus', 'twosuperior', 'threesuperior', 'acute',
  'mu', 'paragraph', 'periodcentered', 'cedilla', 'onesuperior', 'ordmasculine', 'guillemotright', 'onequarter', 'onehalf',
  'threequarters', 'questiondown', 'Agrave', 'Aacute', 'Acircumflex', 'Atilde', 'Adieresis', 'Aring', 'AE', 'Ccedilla', 'Egrave',
  'Eacute', 'Ecircumflex', 'Edieresis', 'Igrave', 'Iacute', 'Icircumflex', 'Idieresis', 'Eth', 'Ntilde', 'Ograve', 'Oacute',
  'Ocircumflex', 'Otilde', 'Odieresis', 'multiply', 'Oslash', 'Ugrave', 'Uacute', 'Ucircumflex', 'Udieresis', 'Yacute', 'Thorn',
  'germandbls', 'agrave', 'aacute', 'acircumflex', 'atilde', 'adieresis', 'aring', 'ae', 'ccedilla', 'egrave', 'eacute',
  'ecircumflex', 'edieresis', 'igrave', 'iacute', 'icircumflex', 'idieresis', 'eth', 'ntilde', 'ograve', 'oacute', 'ocircumflex',
  'otilde', 'odieresis', 'divide', 'oslash', 'ugrave', 'uacute', 'ucircumflex', 'udieresis', 'yacute', 'thorn', 'ydieresis',
]; // codes 0xA1..0xFF

function table(entries) {
  const t = new Array(256).fill(undefined);
  for (const [code, name] of entries) t[code] = name;
  return Object.freeze(t);
}
const asciiEntries = (overrides) => ASCII_NAMES.map((n, i) => [0x20 + i, overrides[0x20 + i] ?? n]);

const WIN_ANSI = table([
  ...asciiEntries({}),
  [0x80, 'Euro'], [0x82, 'quotesinglbase'], [0x83, 'florin'], [0x84, 'quotedblbase'], [0x85, 'ellipsis'], [0x86, 'dagger'],
  [0x87, 'daggerdbl'], [0x88, 'circumflex'], [0x89, 'perthousand'], [0x8a, 'Scaron'], [0x8b, 'guilsinglleft'], [0x8c, 'OE'],
  [0x8e, 'Zcaron'], [0x91, 'quoteleft'], [0x92, 'quoteright'], [0x93, 'quotedblleft'], [0x94, 'quotedblright'], [0x95, 'bullet'],
  [0x96, 'endash'], [0x97, 'emdash'], [0x98, 'tilde'], [0x99, 'trademark'], [0x9a, 'scaron'], [0x9b, 'guilsinglright'], [0x9c, 'oe'],
  [0x9e, 'zcaron'], [0x9f, 'Ydieresis'], [0xa0, 'space'],
  ...LATIN1_NAMES.map((n, i) => [0xa1 + i, n]),
]);

const STANDARD = table([
  ...asciiEntries({ 0x27: 'quoteright', 0x60: 'quoteleft' }),
  [0xa1, 'exclamdown'], [0xa2, 'cent'], [0xa3, 'sterling'], [0xa4, 'fraction'], [0xa5, 'yen'], [0xa6, 'florin'], [0xa7, 'section'],
  [0xa8, 'currency'], [0xa9, 'quotesingle'], [0xaa, 'quotedblleft'], [0xab, 'guillemotleft'], [0xac, 'guilsinglleft'],
  [0xad, 'guilsinglright'], [0xae, 'fi'], [0xaf, 'fl'], [0xb1, 'endash'], [0xb2, 'dagger'], [0xb3, 'daggerdbl'],
  [0xb4, 'periodcentered'], [0xb6, 'paragraph'], [0xb7, 'bullet'], [0xb8, 'quotesinglbase'], [0xb9, 'quotedblbase'],
  [0xba, 'quotedblright'], [0xbb, 'guillemotright'], [0xbc, 'ellipsis'], [0xbd, 'perthousand'], [0xbf, 'questiondown'],
  [0xc1, 'grave'], [0xc2, 'acute'], [0xc3, 'circumflex'], [0xc4, 'tilde'], [0xc5, 'macron'], [0xc6, 'breve'], [0xc7, 'dotaccent'],
  [0xc8, 'dieresis'], [0xca, 'ring'], [0xcb, 'cedilla'], [0xcd, 'hungarumlaut'], [0xce, 'ogonek'], [0xcf, 'caron'], [0xd0, 'emdash'],
  [0xe1, 'AE'], [0xe3, 'ordfeminine'], [0xe8, 'Lslash'], [0xe9, 'Oslash'], [0xea, 'OE'], [0xeb, 'ordmasculine'], [0xf1, 'ae'],
  [0xf5, 'dotlessi'], [0xf8, 'lslash'], [0xf9, 'oslash'], [0xfa, 'oe'], [0xfb, 'germandbls'],
]);

const MAC_ROMAN_HIGH = [
  'Adieresis', 'Aring', 'Ccedilla', 'Eacute', 'Ntilde', 'Odieresis', 'Udieresis', 'aacute', 'agrave', 'acircumflex', 'adieresis',
  'atilde', 'aring', 'ccedilla', 'eacute', 'egrave', 'ecircumflex', 'edieresis', 'iacute', 'igrave', 'icircumflex', 'idieresis',
  'ntilde', 'oacute', 'ograve', 'ocircumflex', 'odieresis', 'otilde', 'uacute', 'ugrave', 'ucircumflex', 'udieresis', 'dagger',
  'degree', 'cent', 'sterling', 'section', 'bullet', 'paragraph', 'germandbls', 'registered', 'copyright', 'trademark', 'acute',
  'dieresis', undefined, 'AE', 'Oslash', undefined, 'plusminus', undefined, undefined, 'yen', 'mu', undefined, undefined, undefined,
  undefined, undefined, 'ordfeminine', 'ordmasculine', undefined, 'ae', 'oslash', 'questiondown', 'exclamdown', 'logicalnot',
  undefined, 'florin', undefined, undefined, 'guillemotleft', 'guillemotright', 'ellipsis', 'space', 'Agrave', 'Atilde', 'Otilde',
  'OE', 'oe', 'endash', 'emdash', 'quotedblleft', 'quotedblright', 'quoteleft', 'quoteright', 'divide', undefined, 'ydieresis',
  'Ydieresis', 'fraction', 'currency', 'guilsinglleft', 'guilsinglright', 'fi', 'fl', 'daggerdbl', 'periodcentered',
  'quotesinglbase', 'quotedblbase', 'perthousand', 'Acircumflex', 'Ecircumflex', 'Aacute', 'Edieresis', 'Egrave', 'Iacute',
  'Icircumflex', 'Idieresis', 'Igrave', 'Oacute', 'Ocircumflex', undefined, 'Ograve', 'Uacute', 'Ucircumflex', 'Ugrave', 'dotlessi',
  'circumflex', 'tilde', 'macron', 'breve', 'dotaccent', 'ring', 'cedilla', 'hungarumlaut', 'ogonek', 'caron',
]; // codes 0x80..0xFF
const MAC_ROMAN = table([...asciiEntries({}), ...MAC_ROMAN_HIGH.map((n, i) => [0x80 + i, n]).filter(([, n]) => n !== undefined)]);

export const ENCODINGS = Object.freeze({ StandardEncoding: STANDARD, WinAnsiEncoding: WIN_ANSI, MacRomanEncoding: MAC_ROMAN });

const aglEntries = [
  ...ASCII_NAMES.map((n, i) => [n, String.fromCharCode(0x20 + i)]),
  ...LATIN1_NAMES.filter((n) => n !== 'hyphen').map((n) => [n, String.fromCharCode(0xa1 + LATIN1_NAMES.indexOf(n))]),
  ['quoteright', '’'], ['quoteleft', '‘'], ['Euro', '€'], ['quotesinglbase', '‚'], ['florin', 'ƒ'],
  ['quotedblbase', '„'], ['ellipsis', '…'], ['dagger', '†'], ['daggerdbl', '‡'], ['circumflex', 'ˆ'],
  ['perthousand', '‰'], ['Scaron', 'Š'], ['guilsinglleft', '‹'], ['OE', 'Œ'], ['Zcaron', 'Ž'],
  ['quotedblleft', '“'], ['quotedblright', '”'], ['bullet', '•'], ['endash', '–'], ['emdash', '—'],
  ['tilde', '˜'], ['trademark', '™'], ['scaron', 'š'], ['guilsinglright', '›'], ['oe', 'œ'],
  ['zcaron', 'ž'], ['Ydieresis', 'Ÿ'], ['fraction', '⁄'], ['fi', 'ﬁ'], ['fl', 'ﬂ'], ['breve', '˘'],
  ['dotaccent', '˙'], ['ring', '˚'], ['hungarumlaut', '˝'], ['ogonek', '˛'], ['caron', 'ˇ'],
  ['Lslash', 'Ł'], ['lslash', 'ł'], ['dotlessi', 'ı'],
];
export const AGL = Object.freeze(Object.fromEntries(aglEntries));

export function expectedGlyphName(encoding, code) {
  const t = ENCODINGS[encoding];
  if (!t || !Number.isSafeInteger(code) || code < 0 || code > 255) return undefined;
  return t[code];
}

export function expectedUnicode(encoding, code) {
  const name = expectedGlyphName(encoding, code);
  return name === undefined ? undefined : AGL[name];
}
