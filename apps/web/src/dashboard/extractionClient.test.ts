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

describe('synthetic manual entry double (F-09, mirrors CP-P9)', () => {
  const input = { fieldId: 'case-number', page: 2, value: 'FICT-0001 (fictional)' } as const;

  it('creates a pending, manual, not-independently-verified assertion that is not listed until confirmed', async () => {
    const manual = createSyntheticExtractionClient().manual!;
    const created = await manual.create(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, input);
    if (!created.ok || created.assertion === null) throw new Error('expected stored');
    expect(created.assertion).toMatchObject({
      ...input,
      confirmationState: 'pending',
      revision: 1,
      dataVersion: 1,
      source: 'manual_assertion',
      notIndependentlyVerified: true,
    });
    expect(created.assertion.id).toMatch(/^man_[A-Za-z0-9_-]{22}$/);
    expect(await manual.list(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).toEqual({ ok: true, assertions: [] });

    const confirmed = await manual.update(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, created.assertion.id, {
      action: 'confirm',
      expectedDataVersion: 1,
    });
    expect(confirmed.ok && confirmed.assertion?.confirmationState).toBe('confirmed');
    const listed = await manual.list(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    expect(listed.ok && listed.assertions.map((a) => a.value)).toEqual(['FICT-0001 (fictional)']);

    await manual.update(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, created.assertion.id, {
      action: 'revoke',
      expectedDataVersion: 2,
    });
    expect(await manual.list(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).toEqual({ ok: true, assertions: [] });
  });

  it('refuses stale versions, out-of-range pages, blank values and other documents', async () => {
    const manual = createSyntheticExtractionClient().manual!;
    const created = await manual.create(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, input);
    if (!created.ok || created.assertion === null) throw new Error('expected stored');
    expect(
      await manual.update(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, created.assertion.id, { action: 'confirm', expectedDataVersion: 9 }),
    ).toEqual({ ok: false, reason: 'conflict' });
    expect(await manual.create(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, { ...input, page: 51 })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await manual.create(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, { ...input, value: '  ' })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await manual.create(SYNTHETIC_CASE_ID, 'other-document', input)).toEqual({ ok: false, reason: 'deleted' });
  });

  it('deletes a pending assertion on request', async () => {
    const manual = createSyntheticExtractionClient().manual!;
    const created = await manual.create(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, input);
    if (!created.ok || created.assertion === null) throw new Error('expected stored');
    expect(
      await manual.update(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, created.assertion.id, { action: 'delete', expectedDataVersion: 1 }),
    ).toEqual({ ok: true, assertion: null });
    expect(
      await manual.update(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, created.assertion.id, { action: 'confirm', expectedDataVersion: 1 }),
    ).toEqual({ ok: false, reason: 'deleted' });
  });
});

describe('synthetic preview scenarios (UI-only)', () => {
  it('reader-updated starts with the verified warning shape and no outdated values', async () => {
    const client = createSyntheticScenarioClient('reader-updated');
    expect(client.mode).toBe('ui-only-synthetic');
    const load = await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    if (load.kind !== 'upgrade-invalidated') throw new Error(`expected warning: ${load.kind}`);
    expect(load.notice).toEqual({
      oldExtractorVersions: ['myra-l2-engine/r3+pdfjs-dist@6.5.438'],
      newExtractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
      reviewLoss: true,
      deletionAt: load.notice.deletionAt,
      deletionAtIso: new Date(load.notice.deletionAt).toISOString(),
    });
    expect(JSON.stringify(load)).not.toMatch(/Example Widgets/);
  });

  it('reader-updated refuses re-extraction while the warning stands, like the server 409', async () => {
    const client = createSyntheticScenarioClient('reader-updated');
    expect((await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).kind).toBe('upgrade-invalidated');
    expect((await client.loadLatest(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).kind).toBe('upgrade-invalidated');
  });

  it('acknowledging deletes the earlier review without re-running; a re-run is a separate request', async () => {
    const client = createSyntheticScenarioClient('reader-updated');
    expect(await client.acknowledgeUpgradeNotice(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID)).toEqual({ kind: 'none' });
    const load = await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
    if (load.kind !== 'loaded' || load.extraction.status !== 'ready') throw new Error('expected ready');
    expect(load.extraction.fields.every((f) => f.state === 'extracted' || f.state === 'unknown')).toBe(true);
    expect(load.extraction.fields.every((f) => f.correctedValue === null)).toBe(true);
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
