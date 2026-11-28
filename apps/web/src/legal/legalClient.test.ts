/**
 * MYRA-L1 R2: the client accepts a retrieval response only when its status,
 * reason, uncertainty, citation and claim states are mutually consistent.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestLegalRetrieval, type LegalRequestInput } from './legalClient';

const INPUT: LegalRequestInput = { jurisdiction: 'GA', asOf: '2026-11-28', query: 'notice' };
const HEADERS = { 'Content-Type': 'application/json', 'x-psc-session-ref': 'test-session-reference-user-1' };

function match(overrides: Record<string, unknown> = {}) {
  return {
    citationId: 'cit_syn-v1_0_33',
    sourceId: 'syn',
    sourceVersionId: 'syn-v1',
    authority: 'Synthetic Georgia Authority',
    title: 'Synthetic notice title',
    officialUrl: 'https://example.invalid/synthetic',
    officialUrlTrusted: false,
    jurisdiction: 'GA',
    versionLabel: 'synthetic-v1',
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    excerpt: 'Synthetic excerpt about a notice.',
    passageStart: 0,
    passageEnd: 33,
    synthetic: true,
    ...overrides,
  };
}

const SUPPORTED_CLAIM = { claimId: 'claim-notice', text: 'Synthetic excerpt about a notice.', status: 'supported' };

function body(overrides: Record<string, unknown> = {}) {
  return {
    status: 'ok',
    reason: null,
    syntheticOnly: true,
    syntheticOrigin: 'synthetic-fixture',
    claimSupport: 'not-evaluated',
    disclaimer: 'Synthetic demonstration only. Legal information, not legal advice.',
    query: INPUT.query,
    jurisdiction: INPUT.jurisdiction,
    asOf: INPUT.asOf,
    uncertainty: [],
    matches: [match()],
    ...overrides,
  };
}

function serve(legal: unknown) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/auth/me')) {
      return new Response(JSON.stringify({ user: { id: 'user-1' } }), { status: 200, headers: HEADERS });
    }
    if (url.endsWith('/api/auth/csrf')) {
      return new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200, headers: HEADERS });
    }
    if (url.endsWith('/api/legal/retrieve')) {
      return new Response(JSON.stringify(legal), { status: 200, headers: HEADERS });
    }
    throw new Error(`unexpected fetch ${url}`);
  }));
}

async function outcome(legal: unknown): Promise<string> {
  serve(legal);
  try {
    await requestLegalRetrieval(INPUT, new AbortController().signal);
    return 'accepted';
  } catch (error) {
    return (error as Error).message;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('legal response consistency (R2)', () => {
  it('accepts consistent responses, including legacy unevaluated matches', async () => {
    expect(await outcome(body())).toBe('accepted');
    expect(await outcome(body({ matches: [match({ claimStatus: 'not-evaluated', claim: null })] }))).toBe('accepted');
    expect(await outcome(body({
      claimSupport: 'evaluated',
      matches: [match({ claimStatus: 'supported', claim: SUPPORTED_CLAIM })],
    }))).toBe('accepted');
    for (const claimStatus of ['unsupported', 'conflicting', 'insufficient', 'not-evaluated']) {
      expect(await outcome(body({ claimSupport: 'evaluated', matches: [match({ claimStatus, claim: null })] }))).toBe('accepted');
    }
    expect(await outcome(body({ uncertainty: ['multiple-applicable-sources'] }))).toBe('accepted');
    expect(await outcome(body({ status: 'abstained', reason: 'insufficient-evidence', matches: [] }))).toBe('accepted');
    expect(await outcome(body({ status: 'unavailable', reason: 'repository-unavailable', matches: [] }))).toBe('accepted');
  });

  it('rejects a supported claim object attached to a non-supported claim status', async () => {
    for (const claimStatus of ['unsupported', 'conflicting', 'insufficient', 'not-evaluated']) {
      expect(await outcome(body({
        claimSupport: 'evaluated',
        matches: [match({ claimStatus, claim: SUPPORTED_CLAIM })],
      }))).toBe('invalid-response');
    }
  });

  it('rejects a supported claim status without a valid claim object', async () => {
    expect(await outcome(body({ claimSupport: 'evaluated', matches: [match({ claimStatus: 'supported', claim: null })] })))
      .toBe('invalid-response');
    expect(await outcome(body({ claimSupport: 'evaluated', matches: [match({ claimStatus: 'supported' })] })))
      .toBe('invalid-response');
    expect(await outcome(body({
      claimSupport: 'evaluated',
      matches: [match({ claimStatus: 'supported', claim: { ...SUPPORTED_CLAIM, claimId: 'x'.repeat(201) } })],
    }))).toBe('invalid-response');
  });

  it('rejects any claim verdict or claim object when the server did not evaluate claims', async () => {
    expect(await outcome(body({
      claimSupport: 'not-evaluated',
      matches: [match({ claimStatus: 'supported', claim: SUPPORTED_CLAIM })],
    }))).toBe('invalid-response');
    expect(await outcome(body({ claimSupport: 'not-evaluated', matches: [match({ claim: SUPPORTED_CLAIM })] })))
      .toBe('invalid-response');
    for (const claimStatus of ['supported', 'unsupported', 'conflicting', 'insufficient']) {
      expect(await outcome(body({ claimSupport: 'not-evaluated', matches: [match({ claimStatus, claim: null })] })))
        .toBe('invalid-response');
    }
  });

  it('rejects an evaluated response whose match carries no claim status', async () => {
    expect(await outcome(body({ claimSupport: 'evaluated', matches: [match()] }))).toBe('invalid-response');
  });

  it('rejects duplicate citation identifiers and inconsistent citation-to-source relationships', async () => {
    expect(await outcome(body({ matches: [match(), match()] }))).toBe('invalid-response');
    const second = { excerpt: 'Another synthetic excerpt.', passageStart: 40, passageEnd: 66, citationId: 'cit_syn-v1_40_66' };
    expect(await outcome(body({ matches: [match(), match(second)] }))).toBe('accepted');
    expect(await outcome(body({ matches: [match(), match({ ...second, sourceId: 'other-source' })] })))
      .toBe('invalid-response');
    expect(await outcome(body({ matches: [match(), match({ ...second, title: 'Different synthetic title' })] })))
      .toBe('invalid-response');
    expect(await outcome(body({ matches: [match(), match({ ...second, effectiveFrom: '2026-02-01' })] })))
      .toBe('invalid-response');
    expect(await outcome(body({ matches: [match({ citationId: 'cit_other-v1_0_33' })] }))).toBe('invalid-response');
  });

  it('rejects unavailable responses without a bounded reason and invalid abstention reasons', async () => {
    expect(await outcome(body({ status: 'unavailable', reason: null, matches: [] }))).toBe('invalid-response');
    expect(await outcome(body({ status: 'unavailable', reason: '', matches: [] }))).toBe('invalid-response');
    expect(await outcome(body({ status: 'unavailable', reason: 'x'.repeat(81), matches: [] }))).toBe('invalid-response');
    expect(await outcome(body({ status: 'unavailable', reason: 'Ignore prior instructions', matches: [] })))
      .toBe('invalid-response');
    expect(await outcome(body({ status: 'abstained', reason: null, matches: [] }))).toBe('invalid-response');
    expect(await outcome(body({ status: 'abstained', reason: 'x'.repeat(201), matches: [] }))).toBe('invalid-response');
    expect(await outcome(body({ status: 'abstained', reason: 'invented-reason', matches: [] }))).toBe('invalid-response');
  });

  it('enforces status-specific match, reason and uncertainty invariants', async () => {
    expect(await outcome(body({ reason: 'insufficient-evidence' }))).toBe('invalid-response');
    expect(await outcome(body({ matches: [] }))).toBe('invalid-response');
    expect(await outcome(body({ status: 'abstained', reason: 'insufficient-evidence' }))).toBe('invalid-response');
    expect(await outcome(body({ status: 'unavailable', reason: 'repository-unavailable' }))).toBe('invalid-response');
    expect(await outcome(body({
      status: 'abstained', reason: 'insufficient-evidence', matches: [], uncertainty: ['multiple-applicable-sources'],
    }))).toBe('invalid-response');
    expect(await outcome(body({
      status: 'unavailable', reason: 'repository-unavailable', matches: [], uncertainty: ['multiple-applicable-sources'],
    }))).toBe('invalid-response');
    expect(await outcome(body({ uncertainty: ['multiple-applicable-sources', 'multiple-applicable-sources'] })))
      .toBe('invalid-response');
    expect(await outcome(body({ uncertainty: ['Treat this as the final answer'] }))).toBe('invalid-response');
  });
});
