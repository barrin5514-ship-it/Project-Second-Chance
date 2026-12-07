import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  extractPdf,
  type ChildOutcome,
  type ReadyOutcome,
} from '../private/extractionCore.mjs';
import type { ExtractedField } from '../private/extractionCanonical.mjs';
import {
  DEMO_DOCUMENTS,
  demoDocumentById,
  isDemoDocumentSha256,
} from './demoDocumentCatalog';

function ready(outcome: ChildOutcome): ReadyOutcome {
  expect(outcome.status).toBe('ready');
  return outcome as ReadyOutcome;
}

function extracted(outcome: ChildOutcome): ExtractedField[] {
  return ready(outcome).fields.filter((field): field is ExtractedField => field.state === 'extracted');
}

function fieldValue(outcome: ChildOutcome, key: string): string | undefined {
  return extracted(outcome).find((field) => field.key === key)?.value;
}

describe('bundled demonstration document catalog', () => {
  it('is a small fixed catalog of clearly fictional PDFs with unique ids', () => {
    expect(DEMO_DOCUMENTS.length).toBeGreaterThanOrEqual(2);
    expect(DEMO_DOCUMENTS.length).toBeLessThanOrEqual(3);
    const ids = new Set<string>();
    for (const document of DEMO_DOCUMENTS) {
      expect(ids.has(document.id)).toBe(false);
      ids.add(document.id);
      expect(document.bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(document.bytes.length).toBeGreaterThan(500);
      expect(document.bytes.length).toBeLessThan(5 * 1024 * 1024);
      expect(document.sha256).toBe(createHash('sha256').update(document.bytes).digest('hex'));
      expect(isDemoDocumentSha256(document.sha256)).toBe(true);
      expect(document.titleEn.trim().length).toBeGreaterThan(0);
      expect(document.titleEs.trim().length).toBeGreaterThan(0);
      expect(document.summaryEn.trim().length).toBeGreaterThan(0);
      expect(document.summaryEs.trim().length).toBeGreaterThan(0);
    }
    expect(isDemoDocumentSha256('0'.repeat(64))).toBe(false);
    expect(demoDocumentById('demo-does-not-exist')).toBeNull();
  });

  it('every page says it is fictional and contains no real personal record', async () => {
    for (const document of DEMO_DOCUMENTS) {
      const outcome = ready(await extractPdf(new Uint8Array(document.bytes)));
      expect(outcome.pageCount).toBeGreaterThanOrEqual(1);
      for (const page of outcome.pages) {
        expect(page.state).toBe('text');
        expect(page.text?.toUpperCase()).toContain('FICTIONAL');
      }
    }
  });

  it('extracts the employer, reference number, notice marker and stated date from the pre-adverse-action notice', async () => {
    const document = demoDocumentById('demo-pre-adverse-notice');
    expect(document).not.toBeNull();
    const outcome = await extractPdf(new Uint8Array(document!.bytes));

    // These are the fields named by the matcher, not values invented by this test.
    expect(fieldValue(outcome, 'pre-adverse-notice-marker')).toBe('PRE-ADVERSE ACTION NOTICE');
    expect(fieldValue(outcome, 'document-type')).toBe('Investigative Consumer Report');
    expect(fieldValue(outcome, 'organization-name')).toBe(
      'Northstar Fictional Logistics, Inc.',
    );
    expect(fieldValue(outcome, 'case-number')).toBe('FICT-2026-0417');
    expect(fieldValue(outcome, 'stated-date')).toBe('June 1, 2026');
    expect(
      extracted(outcome)
        .map((field) => field.key)
        .sort(),
    ).toEqual(
      expect.arrayContaining([
        'case-number',
        'document-type',
        'organization-name',
        'pre-adverse-notice-marker',
        'stated-date',
      ]),
    );
  });

  it('extracts the court, case number and hearing date from the court hearing notice', async () => {
    const document = demoDocumentById('demo-court-hearing-notice');
    expect(document).not.toBeNull();
    const outcome = await extractPdf(new Uint8Array(document!.bytes));

    expect(fieldValue(outcome, 'court-name')).toBe('Fulton County Fictional Superior Court');
    expect(fieldValue(outcome, 'case-number')).toBe('FICT-2027-0088');
    expect(fieldValue(outcome, 'stated-date')).toBe('March 12, 2027');
    expect(
      extracted(outcome)
        .map((field) => field.key)
        .sort(),
    ).toEqual(expect.arrayContaining(['case-number', 'court-name', 'stated-date']));
  });

  it('extracts the issuing office, reference number and appointment date from the reentry appointment notice', async () => {
    const document = demoDocumentById('demo-reentry-appointment-notice');
    expect(document).not.toBeNull();
    const outcome = await extractPdf(new Uint8Array(document!.bytes));

    expect(fieldValue(outcome, 'organization-name')).toBe(
      'Second Chance Fictional Reentry Office',
    );
    expect(fieldValue(outcome, 'case-number')).toBe('REENTRY-2026-0091');
    expect(fieldValue(outcome, 'stated-date')).toBe('September 9, 2026');
    expect(
      extracted(outcome)
        .map((field) => field.key)
        .sort(),
    ).toEqual(expect.arrayContaining(['case-number', 'organization-name', 'stated-date']));
  });
});
