// Independent regression probes, 2026-11-30. Synthetic data only.
// Added after baseline verification; these are not builder TDD evidence.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import DocumentReview from './DocumentReview';
import { createSyntheticExtractionClient, syntheticEmploymentNotice, SYNTHETIC_CASE_ID } from './extractionClient';
import { createExtractionApiClient } from './extractionApiClient';

it('removes displayed extraction after a field update reports document deletion', async () => {
  const client = { ...createSyntheticExtractionClient(), updateField: async () => ({ ok: false as const, reason: 'deleted' as const }) };
  render(<DocumentReview client={client} caseId={SYNTHETIC_CASE_ID} initialLoad={{ kind: 'loaded', extraction: syntheticEmploymentNotice() }} />);
  const org = screen.getByRole('group', { name: 'Organization name' });
  await userEvent.click(within(org).getByRole('button', { name: 'This is correct' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('no longer available');
  expect(screen.queryByRole('group', { name: 'Organization name' })).not.toBeInTheDocument();
});

it('refuses malformed warning entries instead of passing them to the renderer', async () => {
  const caseId = 'case_AAAAAAAAAAAAAAAAAAAAAA';
  const documentId = 'doc_BBBBBBBBBBBBBBBBBBBBBB';
  const session = { id: 'acct-fictional-review', sessionRef: 'fictional-review-ref' };
  const api = createExtractionApiClient({
    session: () => session,
    csrf: async () => 'fictional-csrf',
    fetch: async () => new Response(JSON.stringify({
      accountId: session.id, caseId, documentId,
      extraction: { id: 'ext_CCCCCCCCCCCCCCCCCCCCCC', caseId, documentId,
        synthetic: true, status: 'ready', completeness: 'complete',
        extractorVersion: 'fictional-reader', dataVersion: 1, updatedAt: 1,
        pages: [{ page: 1, state: 'text' }], fields: [], warnings: [null] },
    }), { headers: { 'X-PSC-Session-Ref': session.sessionRef } }),
  });
  expect(await api.latest(caseId, documentId)).toEqual({ ok: false, failure: { code: 'unavailable', retryAfterSeconds: null } });
});
