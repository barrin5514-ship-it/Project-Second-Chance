import { describe, expect, it, vi } from 'vitest';
import { createCaseReviewApi } from './caseReviewApi';
import { FIXTURE_CASE, FIXTURE_CASE_ID } from './fixtures/fictionalCase';
import { CaseReviewError } from './types';

const DIGEST = 'a'.repeat(64);

/** The screen's fixture, written the way the server sends it (see apps/server/src/caseReview/types.ts). */
const WIRE_KIND: Record<string, string> = {
  'court-notice': 'notice-of-hearing',
  'court-order': 'continuance-order',
  'charging-summary': 'charging-summary',
  'employment-notice': 'employment-adverse-action-letter',
};
const toWire = (): Record<string, unknown> => ({
  caseId: FIXTURE_CASE.caseId,
  overview: {
    titleEn: FIXTURE_CASE.overview.titleEn,
    titleEs: FIXTURE_CASE.overview.titleEs,
    caseNumber: 'FIC-0001',
    courtName: 'Fictional Court',
    courtNameEs: 'Tribunal ficticio',
    partyName: 'Casey Ortiz (fictional)',
    partyNameEs: 'Casey Ortiz (ficticio)',
    documentCount: FIXTURE_CASE.inventory.length,
    eventCount: FIXTURE_CASE.events.length,
    issueCount: FIXTURE_CASE.issues.length,
    missingCount: FIXTURE_CASE.missing.length,
    duplicateCount: FIXTURE_CASE.duplicates.length,
  },
  inventory: FIXTURE_CASE.inventory.map((item) => ({
    id: `inv-${item.id}`,
    documentId: item.id,
    kind: WIRE_KIND[item.documentType ?? ''] ?? 'proof-of-service',
    titleEn: item.titleEn,
    titleEs: item.titleEs,
    pages: item.pages,
    sha256: 'b'.repeat(64),
    source: 'case-index',
    extracted: null,
  })),
  events: FIXTURE_CASE.events.map(({ corrected, ...event }) =>
    corrected === null ? event : { ...event, corrected: { ...corrected, correctedAt: Date.parse(corrected.correctedAt), correctedByYou: true } },
  ),
  issues: FIXTURE_CASE.issues,
  missing: FIXTURE_CASE.missing.map((item) => ({ kind: 'proof-of-service', labelEn: item.titleEn, labelEs: item.titleEs })),
  duplicates: FIXTURE_CASE.duplicates.map((group) => ({ sha256: 'b'.repeat(64), documentIds: group.documentIds, titleEn: 'Copies', titleEs: 'Copias' })),
  limitsEn: [FIXTURE_CASE.limitsEn],
  limitsEs: [FIXTURE_CASE.limitsEs],
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

function harness(respond: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => respond(String(input), init ?? {}));
  const api = createCaseReviewApi({ fetch: fetchMock as unknown as typeof fetch, csrf: async () => 'csrf-token-1' });
  return { api, fetchMock };
}
const lastInit = (fetchMock: ReturnType<typeof vi.fn>): RequestInit => fetchMock.mock.calls.at(-1)![1] as RequestInit;
const header = (init: RequestInit, name: string): string | undefined =>
  (init.headers as Record<string, string> | undefined)?.[name];

describe('the Case Review API client', () => {
  it('opens the fictional case with the sign-in cookie and a CSRF token, and returns the id', async () => {
    const { api, fetchMock } = harness(() => json({ caseId: FIXTURE_CASE_ID, created: true }));
    await expect(api.open()).resolves.toEqual({ caseId: FIXTURE_CASE_ID, created: true });
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/case-review/open');
    const init = lastInit(fetchMock);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(init.cache).toBe('no-store');
    expect(header(init, 'x-csrf-token')).toBe('csrf-token-1');
  });

  it('refuses an open reply whose case id is not the expected shape', async () => {
    const { api } = harness(() => json({ caseId: '../../etc', created: true }));
    await expect(api.open()).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('loads the case with a plain GET (no CSRF token) and returns the validated data', async () => {
    const { api, fetchMock } = harness(() => json(toWire()));
    const data = await api.load(FIXTURE_CASE_ID);
    expect(data.events).toHaveLength(FIXTURE_CASE.events.length);
    expect(data.issues[0]!.evidence[0]!.excerpt).toBe(FIXTURE_CASE.issues[0]!.evidence[0]!.excerpt);
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/case-review/${FIXTURE_CASE_ID}`);
    const init = lastInit(fetchMock);
    expect(init.method ?? 'GET').toBe('GET');
    expect(header(init, 'x-csrf-token')).toBeUndefined();
    expect(init.credentials).toBe('same-origin');
  });

  it('rejects a case reply that is missing its events rather than showing a partial case', async () => {
    const { api } = harness(() => json({ ...toWire(), events: undefined }));
    await expect(api.load(FIXTURE_CASE_ID)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('rejects an event with an unknown kind, and an issue whose evidence is empty', async () => {
    const badKind = { ...toWire(), events: [{ ...FIXTURE_CASE.events[0], corrected: undefined, kind: 'verdict' }] };
    const noEvidence = { ...toWire(), issues: [{ ...FIXTURE_CASE.issues[0], evidence: [] }] };
    await expect(harness(() => json(badKind)).api.load(FIXTURE_CASE_ID)).rejects.toMatchObject({ code: 'unavailable' });
    await expect(harness(() => json(noEvidence)).api.load(FIXTURE_CASE_ID)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('never builds a request from an unsafe case id', async () => {
    const { api, fetchMock } = harness(() => json(FIXTURE_CASE));
    await expect(api.load('../admin')).rejects.toMatchObject({ code: 'not-found' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'signed-out'],
    [403, 'signed-out'],
    [404, 'not-found'],
    [409, 'changed'],
    [400, 'invalid'],
    [422, 'invalid'],
    [429, 'rate-limited'],
    [500, 'unavailable'],
    [503, 'unavailable'],
  ])('maps HTTP %i to the closed failure %s, carrying no server text', async (status, code) => {
    const { api } = harness(() => json({ error: 'secret server detail /var/db' }, status));
    const failure = await api.load(FIXTURE_CASE_ID).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(CaseReviewError);
    expect((failure as CaseReviewError).code).toBe(code);
    expect(String((failure as Error).message)).not.toContain('secret');
  });

  it('treats a network failure as unavailable', async () => {
    const { api } = harness(() => {
      throw new TypeError('network down');
    });
    await expect(api.load(FIXTURE_CASE_ID)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('saves a correction as a PUT with the changed fields only, JSON and a CSRF token', async () => {
    const updated = { ...FIXTURE_CASE.events[0], date: '2026-03-11', corrected: { date: '2026-03-11', correctedAt: '2026-12-09T00:00:00.000Z' } };
    const { api, fetchMock } = harness(() => json(updated));
    const event = await api.saveCorrection(FIXTURE_CASE_ID, 'ev-charging', { date: '2026-03-11' });
    expect(event.corrected?.date).toBe('2026-03-11');
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/case-review/${FIXTURE_CASE_ID}/events/ev-charging`);
    const init = lastInit(fetchMock);
    expect(init.method).toBe('PUT');
    expect(header(init, 'x-csrf-token')).toBe('csrf-token-1');
    expect(header(init, 'Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({ date: '2026-03-11' });
  });

  it('restores an indexed value with DELETE on the correction route', async () => {
    const { api, fetchMock } = harness(() => new Response(null, { status: 204 }));
    await api.restore(FIXTURE_CASE_ID, 'ev-charging');
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/case-review/${FIXTURE_CASE_ID}/events/ev-charging/correction`);
    expect(lastInit(fetchMock).method).toBe('DELETE');
    expect(header(lastInit(fetchMock), 'x-csrf-token')).toBe('csrf-token-1');
  });

  it('asks for a report preview in the chosen language and validates the SHA-256 digest', async () => {
    const preview = { digest: DIGEST, sections: [{ id: 'timeline', title: 'Timeline', lines: ['one'] }] };
    const { api, fetchMock } = harness(() => json(preview));
    await expect(api.preview(FIXTURE_CASE_ID, 'es')).resolves.toEqual(preview);
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/case-review/${FIXTURE_CASE_ID}/report/preview?lang=es`);
    expect(lastInit(fetchMock).method).toBe('POST');
    await expect(harness(() => json({ ...preview, digest: 'not-a-digest' })).api.preview(FIXTURE_CASE_ID, 'en')).rejects.toMatchObject({
      code: 'unavailable',
    });
  });

  it('approves exactly the digest it is given', async () => {
    const { api, fetchMock } = harness(() => json({ approved: true }));
    await api.approve(FIXTURE_CASE_ID, DIGEST);
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/case-review/${FIXTURE_CASE_ID}/report/approve`);
    expect(JSON.parse(String(lastInit(fetchMock).body))).toEqual({ digest: DIGEST });
    expect(header(lastInit(fetchMock), 'x-csrf-token')).toBe('csrf-token-1');
    await expect(api.approve(FIXTURE_CASE_ID, 'short')).rejects.toMatchObject({ code: 'invalid' });
  });

  it('downloads the PDF only as a PDF, with the language and digest in the query', async () => {
    const { api, fetchMock } = harness(
      () => new Response('%PDF-1.7 test', { status: 200, headers: { 'content-type': 'application/pdf' } }),
    );
    const blob = await api.download(FIXTURE_CASE_ID, 'en', DIGEST);
    expect(blob.type).toBe('application/pdf');
    expect(fetchMock.mock.calls[0]![0]).toBe(`/api/case-review/${FIXTURE_CASE_ID}/report.pdf?lang=en&digest=${DIGEST}`);
    const wrong = harness(() => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }));
    await expect(wrong.api.download(FIXTURE_CASE_ID, 'en', DIGEST)).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('reports a changed case (409) when the PDF is refused', async () => {
    const { api } = harness(() => json({ error: 'x' }, 409));
    await expect(api.download(FIXTURE_CASE_ID, 'en', DIGEST)).rejects.toMatchObject({ code: 'changed' });
  });

  it('only ever calls same-origin case-review paths', async () => {
    const { api, fetchMock } = harness(() => json({ caseId: FIXTURE_CASE_ID, created: false }));
    await api.open();
    for (const call of fetchMock.mock.calls) expect(String(call[0])).toMatch(/^\/api\/case-review\//);
  });
});

describe('the Case Review API client and the page session (CR-01)', () => {
  const SESSION = 'X-PSC-Session-Ref';

  function pinned(replyHeader?: () => string | undefined) {
    const references = ['ref-account-A', 'ref-account-B'];
    const sessionRef = vi.fn(async () => references.shift() ?? 'ref-later');
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      const value = replyHeader?.();
      return json({ caseId: FIXTURE_CASE_ID, created: false }, 200, value === undefined ? {} : { [SESSION]: value });
    });
    const api = createCaseReviewApi({ fetch: fetchMock as unknown as typeof fetch, csrf: async () => 'csrf-token-1', sessionRef });
    return { api, fetchMock, sessionRef };
  }

  it('keeps sending the reference the page started with, even after the account changes', async () => {
    const { api, fetchMock, sessionRef } = pinned();
    await api.pin?.();
    await api.open();
    await api.open();
    expect(sessionRef).toHaveBeenCalledTimes(1);
    for (const call of fetchMock.mock.calls) expect(header(call[1] as RequestInit, SESSION)).toBe('ref-account-A');
  });

  it('pins on the first change when the screen has not pinned yet, and then never moves', async () => {
    const { api, fetchMock, sessionRef } = pinned();
    await api.open();
    await api.open();
    expect(sessionRef).toHaveBeenCalledTimes(1);
    expect(header(fetchMock.mock.calls[1]![1] as RequestInit, SESSION)).toBe('ref-account-A');
  });

  it('refuses a reply that belongs to a different session than the page started with', async () => {
    const { api } = pinned(() => 'ref-account-B');
    await api.pin?.();
    await expect(api.open()).rejects.toMatchObject({ code: 'changed' });
  });

  it('accepts a reply that carries the page reference, or none', async () => {
    const { api } = pinned(() => 'ref-account-A');
    await api.pin?.();
    await expect(api.open()).resolves.toEqual({ caseId: FIXTURE_CASE_ID, created: false });
  });
});
