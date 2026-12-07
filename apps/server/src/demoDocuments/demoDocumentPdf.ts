/**
 * Minimal deterministic PDF writer for the bundled demonstration documents.
 *
 * The output is plain, uncompressed PDF 1.4 with the standard Helvetica font
 * (WinAnsiEncoding) and no timestamps, object streams, embedded files, forms,
 * JavaScript or external references. Because the bytes are deterministic, the
 * catalog can publish a stable plaintext SHA-256 that the extraction gate uses.
 */

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const LEFT_MARGIN = 50;
const TOP_BASELINE = 750;
const LINE_HEIGHT = 15;

export type DemoPdfPage = readonly string[];

function escapePdfText(value: string): string {
  // The catalog is ASCII-only; reject anything else rather than silently
  // emitting an ambiguous byte sequence.
  if (!/^[\x20-\x7e]*$/.test(value)) {
    throw new Error('demo-pdf-text-must-be-printable-ascii');
  }
  return value.replace(/([\\()])/g, '\\$1');
}

function contentStream(pages: readonly DemoPdfPage[]): string {
  const operators: string[] = [];
  for (const lines of pages) {
    operators.push('BT', '/F1 11 Tf', `${LINE_HEIGHT} TL`, `${LEFT_MARGIN} ${TOP_BASELINE} Td`);
    const drawn = lines.filter((line) => line.length > 0);
    drawn.forEach((line, lineIndex) => {
      if (lineIndex > 0) operators.push('T*');
      operators.push(`(${escapePdfText(line)}) Tj`);
    });
    operators.push('ET');
  }
  return `${operators.join('\n')}\n`;
}

function objectBody(number: number, body: string): string {
  return `${number} 0 obj\n${body}\nendobj\n`;
}

/**
 * Build a one- or multi-page PDF. Page headers are the caller's responsibility,
 * so every page can repeat the fictional notice required by the catalog tests.
 */
export function buildDemoPdf(pages: readonly DemoPdfPage[]): Buffer {
  if (pages.length < 1) throw new Error('demo-pdf-needs-a-page');

  // Objects are numbered contiguously: catalog=1, page tree=2, pages, font,
  // then one content stream per page. A gap here makes the xref lie about
  // which object lives at each offset, and PDF.js then sees a blank page.
  const pageNumbers = pages.map((_, index) => 3 + index);
  const fontNumber = 3 + pages.length;
  const contentNumber = fontNumber + 1;

  const objects: string[] = [];
  objects.push(objectBody(1, '<< /Type /Catalog /Pages 2 0 R >>'));
  objects.push(
    objectBody(
      2,
      `<< /Type /Pages /Kids [${pageNumbers.map((number) => `${number} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    ),
  );
  pages.forEach((_, index) => {
    const pageNumber = pageNumbers[index]!;
    const contentRef = contentNumber + index;
    objects.push(
      objectBody(
        pageNumber,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontNumber} 0 R >> >> /Contents ${contentRef} 0 R >>`,
      ),
    );
  });
  objects.push(
    objectBody(
      fontNumber,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    ),
  );

  // Each page gets its own content stream so page text never bleeds together.
  const streams = pages.map((lines) => contentStream([lines]));
  streams.forEach((stream, index) => {
    objects.push(
      objectBody(
        contentNumber + index,
        `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}endstream`,
      ),
    );
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += object;
  }
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
