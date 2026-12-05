import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';

const mocks = vi.hoisted(() => ({
  validatePdfInWorker: vi.fn(async () => ({ pages: 1 })),
}));

vi.mock('./pdfValidation', () => ({
  validatePdfInWorker: mocks.validatePdfInWorker,
  PDF_VALIDATION_TIMEOUT_MS: 3_000,
}));

import { validateUpload } from './uploadValidation';

async function onePagePdf(): Promise<Buffer> {
  const document = await PDFDocument.create();
  document.addPage();
  return Buffer.from(await document.save());
}

describe('validateUpload PDF parse deadline', () => {
  it('forwards an explicit deadline to the worker', async () => {
    const bytes = await onePagePdf();

    await validateUpload({ buffer: bytes, originalName: 'notice.pdf', pdfTimeoutMs: 40_000 });

    expect(mocks.validatePdfInWorker).toHaveBeenLastCalledWith(expect.any(Buffer), {
      timeoutMs: 40_000,
    });
  });

  it('omits the deadline when the caller does not supply one, so the production default applies', async () => {
    const bytes = await onePagePdf();

    await validateUpload({ buffer: bytes, originalName: 'notice.pdf' });

    expect(mocks.validatePdfInWorker).toHaveBeenLastCalledWith(expect.any(Buffer));
    expect(mocks.validatePdfInWorker.mock.calls.at(-1)).toHaveLength(1);
  });

  it('refuses the override outside a test run', async () => {
    const bytes = await onePagePdf();
    const saved = process.env.VITEST;
    delete process.env.VITEST;
    try {
      await expect(
        validateUpload({ buffer: bytes, originalName: 'notice.pdf', pdfTimeoutMs: 40_000 }),
      ).rejects.toThrow(/test-only/i);
    } finally {
      if (saved === undefined) delete process.env.VITEST;
      else process.env.VITEST = saved;
    }
  });
});
