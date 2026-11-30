import { describe, expect, it } from 'vitest';
import {
  createSyntheticExtractionClient,
  createSyntheticScenarioClient,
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

describe('synthetic preview scenarios (UI-only)', () => {
  it('reader-updated starts with a removal-pending notice and no outdated values', async () => {
    const client = createSyntheticScenarioClient('reader-updated');
    expect(client.mode).toBe('ui-only-synthetic');
    const load = await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(load).toEqual({
      kind: 'upgrade-invalidated',
      notice: { phase: 'removal-pending', reviewedFieldCount: 2 },
    });
    expect(JSON.stringify(load)).not.toMatch(/Example Widgets/);
  });

  it('reader-updated re-runs only on request, returning fresh unchecked results and clearing the notice', async () => {
    const client = createSyntheticScenarioClient('reader-updated');
    const load = await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(load.kind).toBe('loaded');
    if (load.kind !== 'loaded' || load.extraction.status !== 'ready') throw new Error('expected ready');
    expect(load.extraction.fields.every((f) => f.state === 'extracted' || f.state === 'unknown')).toBe(true);
    expect(load.extraction.fields.every((f) => f.correctedValue === null)).toBe(true);
    expect((await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).kind).toBe('loaded');
  });

  it('acknowledging a pending notice does not remove it; nothing is removed until a re-run', async () => {
    const client = createSyntheticScenarioClient('reader-updated');
    expect((await client.acknowledgeUpgradeNotice(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).kind).toBe(
      'upgrade-invalidated',
    );
  });

  it('no-readable-text loads an unsupported record whose fields cannot be reviewed or created', async () => {
    const client = createSyntheticScenarioClient('no-readable-text');
    const load = await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    if (load.kind !== 'loaded') throw new Error('expected loaded');
    expect(load.extraction.status).toBe('unsupported');
    expect(
      await client.updateField(SYNTHETIC_CASE_ID, load.extraction.id, 'u-case-number', { state: 'corrected', value: 'X' }, 1),
    ).toEqual({ ok: false, reason: 'invalid' });
  });
});
