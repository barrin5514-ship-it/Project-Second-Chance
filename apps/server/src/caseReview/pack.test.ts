import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDemoPdf } from '../demoDocuments/demoDocumentPdf';
import { DEMO_DOCUMENTS, isDemoDocumentSha256 } from '../demoDocuments/demoDocumentCatalog';
import { extractPdf } from '../private/extractionCore.mjs';
import {
  CASE_REVIEW_PACK,
  CASE_REVIEW_EVENTS,
  CASE_REVIEW_PACK_DOCUMENTS,
  CASE_REVIEW_PACK_SHA256S,
} from './pack';

const FICTIONAL_BANNER = 'FICTIONAL DEMONSTRATION DOCUMENT - NOT A REAL LEGAL RECORD';
const FICTIONAL_FOOTER =
  'FICTIONAL - generated for demonstration only. Not a real notice or record.';

describe('fictional Case Review pack', () => {
  it('ships seven deterministic ASCII PDFs, one to three pages each, with the fictional banner and footer on every page', async () => {
    expect(CASE_REVIEW_PACK_DOCUMENTS).toHaveLength(7);
    expect(CASE_REVIEW_PACK.documents).toHaveLength(7);

    for (const document of CASE_REVIEW_PACK_DOCUMENTS) {
      expect(document.pages.length).toBeGreaterThanOrEqual(1);
      expect(document.pages.length).toBeLessThanOrEqual(3);
      expect(document.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(createHash('sha256').update(document.bytes).digest('hex')).toBe(document.sha256);
      // Rebuilding from the reviewed page lines produces the same bytes.
      expect(buildDemoPdf(document.pages).equals(document.bytes)).toBe(true);

      for (const page of document.pages) {
        expect(page.length).toBeGreaterThan(1);
        expect(page[0]).toBe(FICTIONAL_BANNER);
        expect(page[page.length - 1]).toBe(FICTIONAL_FOOTER);
        for (const line of page) expect(line).toMatch(/^[\x20-\x7e]*$/);
      }

      const outcome = await extractPdf(new Uint8Array(document.bytes));
      expect(outcome.status).toBe('ready');
      if (outcome.status !== 'ready') throw new Error('expected ready pack document');
      expect(outcome.pageCount).toBe(document.pages.length);
      for (const page of outcome.pages) {
        expect(page.text).toContain(FICTIONAL_BANNER);
        expect(page.text).toContain(FICTIONAL_FOOTER);
      }
    }
  });

  it('keeps every reviewed event excerpt verbatim on its document PDF page', async () => {
    expect(CASE_REVIEW_EVENTS.length).toBeGreaterThanOrEqual(10);
    for (const event of CASE_REVIEW_EVENTS) {
      const document = CASE_REVIEW_PACK_DOCUMENTS.find((item) => item.id === event.documentId);
      expect(document, event.id).toBeDefined();
      expect(event.page).toBeGreaterThanOrEqual(1);
      expect(event.page).toBeLessThanOrEqual(document!.pages.length);
      expect(document!.pages[event.page - 1]).toContain(event.excerpt);

      const outcome = await extractPdf(new Uint8Array(document!.bytes));
      expect(outcome.status).toBe('ready');
      if (outcome.status !== 'ready') throw new Error('expected ready pack document');
      expect(outcome.pages[event.page - 1]!.text).toContain(event.excerpt);
      expect(event.source).toBe('case-index');
      expect(event.labelEn.length).toBeGreaterThan(0);
      expect(event.labelEs.length).toBeGreaterThan(0);
      expect(event.plainEn.length).toBeGreaterThan(0);
      expect(event.plainEs.length).toBeGreaterThan(0);
    }
  });

  it('ships the second notice as an exact duplicate and adds exactly the pack hashes to the extraction allow-list', () => {
    const first = CASE_REVIEW_PACK_DOCUMENTS.find((item) => item.id === 'notice-of-hearing');
    const copy = CASE_REVIEW_PACK_DOCUMENTS.find((item) => item.id === 'notice-of-hearing-copy');
    expect(first).toBeDefined();
    expect(copy).toBeDefined();
    expect(copy!.sha256).toBe(first!.sha256);
    expect(copy!.bytes.equals(first!.bytes)).toBe(true);

    const unique = new Set(CASE_REVIEW_PACK_DOCUMENTS.map((document) => document.sha256));
    expect(unique.size).toBe(6);
    expect(new Set(CASE_REVIEW_PACK_SHA256S)).toEqual(unique);
    for (const sha256 of unique) expect(isDemoDocumentSha256(sha256)).toBe(true);
    for (const document of DEMO_DOCUMENTS) expect(isDemoDocumentSha256(document.sha256)).toBe(true);
    expect(isDemoDocumentSha256('0'.repeat(64))).toBe(false);
  });
});
