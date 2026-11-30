import { describe, expect, it } from 'vitest';
import {
  createSyntheticExtractionClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
} from './extractionClient';

const ORG_FIELD = 'f-1-40-71-organization-name';

describe('synthetic extraction client (UI-only double)', () => {
  it('declares itself UI-only so the screen can label it', () => {
    expect(createSyntheticExtractionClient().mode).toBe('ui-only-synthetic');
  });

  it('returns the fictional extraction after it is requested', async () => {
    const client = createSyntheticExtractionClient();
    expect(await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).toEqual({ kind: 'none' });
    const result = await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(result.kind).toBe('loaded');
    const latest = await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(latest).toEqual(result);
  });

  it('keeps the original value when a field is corrected and bumps the data version', async () => {
    const client = createSyntheticExtractionClient();
    await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    const result = await client.updateField(
      SYNTHETIC_CASE_ID,
      'ext-fictional-001',
      ORG_FIELD,
      { state: 'corrected', value: 'Sample Gadgets LLC (fictional)' },
      1,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const field = result.extraction.fields.find((f) => f.id === ORG_FIELD);
    expect(field).toMatchObject({
      state: 'corrected',
      originalValue: 'Example Widgets Co. (fictional)',
      correctedValue: 'Sample Gadgets LLC (fictional)',
      source: { page: 1, excerpt: 'Example Widgets Co. (fictional)' },
    });
    expect(result.extraction.dataVersion).toBe(2);
  });

  it('rejects a stale data version as a conflict without changing anything', async () => {
    const client = createSyntheticExtractionClient();
    await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    const result = await client.updateField(SYNTHETIC_CASE_ID, 'ext-fictional-001', ORG_FIELD, { state: 'confirmed' }, 7);
    expect(result).toEqual({ ok: false, reason: 'conflict' });
    const latest = await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(latest.kind === 'loaded' && latest.extraction.dataVersion).toBe(1);
  });

  it('rejects corrections longer than 200 characters and unknown field ids', async () => {
    const client = createSyntheticExtractionClient();
    await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(
      await client.updateField(SYNTHETIC_CASE_ID, 'ext-fictional-001', ORG_FIELD, { state: 'corrected', value: 'x'.repeat(201) }, 1),
    ).toEqual({ ok: false, reason: 'invalid' });
    expect(
      await client.updateField(SYNTHETIC_CASE_ID, 'ext-fictional-001', 'made-up', { state: 'confirmed' }, 1),
    ).toEqual({ ok: false, reason: 'invalid' });
  });

  it('treats foreign case or document ids as deleted, never returning content', async () => {
    const client = createSyntheticExtractionClient();
    await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(await client.loadLatest('other-case', SYNTHETIC_DOCUMENT_ID)).toEqual({ kind: 'deleted' });
    expect(
      await client.updateField('other-case', 'ext-fictional-001', ORG_FIELD, { state: 'confirmed' }, 1),
    ).toEqual({ ok: false, reason: 'deleted' });
  });
});
