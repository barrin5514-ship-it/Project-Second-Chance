import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { setMyraSpeechActive } from '../voice/browserSpeech';
import { installFakeSpeech } from '../voice/fakeSpeech.testutil';
import DocumentReview from './DocumentReview';
import {
  createSyntheticExtractionClient,
  SYNTHETIC_CASE_ID,
  SYNTHETIC_DOCUMENT_ID,
  syntheticEmploymentNotice,
  type ExtractionReviewClient,
} from './extractionClient';
import type { ExtractionLoad } from './extractionTypes';
import { dispatchLiveAction } from '../myra/liveJourneyActions';

async function loadedClient(): Promise<{ client: ExtractionReviewClient; load: ExtractionLoad }> {
  const client = createSyntheticExtractionClient();
  const load = await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
  return { client, load };
}

function renderReview(client: ExtractionReviewClient, load: ExtractionLoad, onUpdated = vi.fn()) {
  render(<DocumentReview client={client} caseId={SYNTHETIC_CASE_ID} initialLoad={load} onUpdated={onUpdated} />);
  return onUpdated;
}

describe('DocumentReview', () => {
  it('labels the screen as UI-only synthetic data, not an integrated result', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    expect(screen.getByRole('heading', { name: /review what myra found/i })).toBeInTheDocument();
    expect(screen.getByText(/not connected to a server/i)).toBeInTheDocument();
  });

  it('reads the review summary aloud locally without contacting a provider', async () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    class FakeUtterance {
      text: string;
      rate = 1;
      onend: (() => void) | null = null;
      constructor(text: string) { this.text = text; }
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak, cancel } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
    const { client, load } = await loadedClient();
    renderReview(client, load);

    await userEvent.click(screen.getByRole('button', { name: /read this review aloud/i }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0]?.[0]?.text).toMatch(/organization name/i);
    expect(speak.mock.calls[0]?.[0]?.text).toMatch(/not legal advice/i);
  });

  it('labels review read-aloud as local browser speech and stops it on request, unmount or Myra', async () => {
    const speech = installFakeSpeech();
    try {
      const { client, load } = await loadedClient();
      const { unmount } = render(
        <DocumentReview client={client} caseId={SYNTHETIC_CASE_ID} initialLoad={load} onUpdated={vi.fn()} />,
      );
      expect(screen.getByRole('heading', { name: /review what myra found/i })).toBeInTheDocument();
      expect(screen.getByText(/local browser read-aloud, not myra/i)).toBeInTheDocument();
      const read = () => screen.getByRole('button', { name: /read this review aloud with the browser voice/i });

      await userEvent.click(read());
      expect(speech.speak).toHaveBeenCalledTimes(1);
      speech.cancel.mockClear();
      await userEvent.click(screen.getByRole('button', { name: /stop reading/i }));
      expect(speech.cancel).toHaveBeenCalled();

      await userEvent.click(read());
      speech.cancel.mockClear();
      act(() => setMyraSpeechActive('review-test', true));
      expect(speech.cancel).toHaveBeenCalled();
      expect(read()).toBeDisabled();
      expect(screen.queryByRole('button', { name: /stop reading/i })).not.toBeInTheDocument();
      act(() => setMyraSpeechActive('review-test', false));

      await userEvent.click(read());
      expect(speech.speak).toHaveBeenCalledTimes(3);
      speech.cancel.mockClear();
      unmount();
      expect(speech.cancel).toHaveBeenCalled();
    } finally {
      setMyraSpeechActive('review-test', false);
      speech.uninstall();
    }
  });

  it('lists withheld pages in a partial notice and never calls them empty', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const notice = screen.getByRole('region', { name: /some pages were not read/i });
    expect(within(notice).getByText(/page 2/i)).toHaveTextContent(/image/i);
    expect(within(notice).getByText(/page 3/i)).toHaveTextContent(/could not be read reliably/i);
    expect(within(notice).getByText(/may still contain important information/i)).toBeInTheDocument();
    expect(screen.queryByText(/page 2[^]*empty/i)).not.toBeInTheDocument();
  });

  it('shows provenance and an uncertainty label for every extracted field', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    expect(within(org).getByText('Example Widgets Co. (fictional)')).toBeInTheDocument();
    expect(within(org).getByText(/found on page 1/i)).toBeInTheDocument();
    expect(within(org).getByText(/not yet checked by you/i)).toBeInTheDocument();
  });

  it('explains an unknown field without asserting it is absent from withheld pages', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const caseNumber = screen.getByRole('group', { name: /case or reference number/i });
    expect(within(caseNumber).getByText(/not found in the pages that could be read/i)).toBeInTheDocument();
  });

  it('describes a stated date as a date in the document, never a deadline', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const date = screen.getByRole('group', { name: /date stated in the document/i });
    expect(within(date).getByText(/not a deadline/i)).toBeInTheDocument();
  });

  it('confirms a field through the client and reports it', async () => {
    const { client, load } = await loadedClient();
    const onUpdated = renderReview(client, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /this is correct/i }));
    expect(await within(org).findByText(/you confirmed this/i)).toBeInTheDocument();
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('corrects a field while keeping the original excerpt visible', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /correct this/i }));
    const input = within(org).getByLabelText(/corrected organization name/i);
    await userEvent.clear(input);
    await userEvent.type(input, 'Sample Gadgets LLC (fictional)');
    await userEvent.click(within(org).getByRole('button', { name: /save correction/i }));
    expect(await within(org).findByText(/you corrected this/i)).toBeInTheDocument();
    expect(within(org).getByText('Sample Gadgets LLC (fictional)')).toBeInTheDocument();
    expect(within(org).getByText(/originally found: example widgets co\. \(fictional\)/i)).toBeInTheDocument();
  });

  it('lets the owner enter a value manually for an unknown field', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const caseNumber = screen.getByRole('group', { name: /case or reference number/i });
    await userEvent.click(within(caseNumber).getByRole('button', { name: /enter it yourself/i }));
    await userEvent.type(within(caseNumber).getByLabelText(/case or reference number/i), 'FICT-2026-7');
    await userEvent.click(within(caseNumber).getByRole('button', { name: /save correction/i }));
    expect(await within(caseNumber).findByText('FICT-2026-7')).toBeInTheDocument();
  });

  it('shows a stale-data alert and does not apply the change on a conflict', async () => {
    const { client, load } = await loadedClient();
    const conflicting: ExtractionReviewClient = {
      ...client,
      updateField: async () => ({ ok: false, reason: 'conflict' }),
    };
    const onUpdated = renderReview(conflicting, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /this is correct/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/changed since you opened it/i);
    expect(within(org).queryByText(/you confirmed this/i)).not.toBeInTheDocument();
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it('replaces every extracted value with the deleted state when a confirm reports deletion (UIV-01)', async () => {
    const { client, load } = await loadedClient();
    const onUpdated = renderReview({ ...client, updateField: async () => ({ ok: false, reason: 'deleted' }) }, load);
    expect(screen.getByText('Example Widgets Co. (fictional)')).toBeInTheDocument();
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /this is correct/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/document is no longer available/i);
    expect(screen.queryByText('Example Widgets Co. (fictional)')).not.toBeInTheDocument();
    expect(screen.queryByText(/found on page/i)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('heading', { name: /review what myra found/i })).toHaveFocus();
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it('discards a typed correction draft when the save reports deletion (UIV-01)', async () => {
    const { client, load } = await loadedClient();
    renderReview({ ...client, updateField: async () => ({ ok: false, reason: 'deleted' }) }, load);
    const caseNumber = screen.getByRole('group', { name: /case or reference number/i });
    await userEvent.click(within(caseNumber).getByRole('button', { name: /enter it yourself/i }));
    await userEvent.type(within(caseNumber).getByRole('textbox'), 'FICT-DRAFT-9');
    await userEvent.click(within(caseNumber).getByRole('button', { name: /save correction/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/document is no longer available/i);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('FICT-DRAFT-9')).not.toBeInTheDocument();
    expect(screen.queryByText('Example Widgets Co. (fictional)')).not.toBeInTheDocument();
  });

  it('keeps the review visible for a non-deletion failure so the owner can retry', async () => {
    const { client, load } = await loadedClient();
    renderReview({ ...client, updateField: async () => ({ ok: false, reason: 'unavailable' }) }, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /this is correct/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be saved right now/i);
    expect(screen.getByText('Example Widgets Co. (fictional)')).toBeInTheDocument();
  });

  it('shows a clear not-available-on-server state instead of an error loop', async () => {
    const { client } = await loadedClient();
    renderReview(client, { kind: 'not-available-on-server' } as unknown as ExtractionLoad);
    expect(screen.getByRole('status')).toHaveTextContent(/not available on this server/i);
    expect(screen.queryByRole('button', { name: /run|try again/i })).not.toBeInTheDocument();
  });

  it.each([
    [{ kind: 'stale' } as ExtractionLoad, /no longer matches the document/i],
    [{ kind: 'deleted' } as ExtractionLoad, /document is no longer available/i],
    [{ kind: 'unavailable' } as ExtractionLoad, /cannot be shown right now/i],
  ])('shows only a safe message for %o and no field content', async (load, message) => {
    const { client } = await loadedClient();
    renderReview(client, load);
    expect(screen.getByRole('status')).toHaveTextContent(message);
    expect(screen.queryByText('Example Widgets Co. (fictional)')).not.toBeInTheDocument();
  });

  it('shows an extraction error safely, without internal details', async () => {
    const { client } = await loadedClient();
    const base = syntheticEmploymentNotice();
    renderReview(client, {
      kind: 'loaded',
      extraction: {
        id: base.id,
        documentName: base.documentName,
        extractorVersion: base.extractorVersion,
        documentSha256: base.documentSha256,
        dataVersion: 1,
        updatedAt: base.updatedAt,
        status: 'error',
        failureKind: 'timeout',
      },
    });
    expect(screen.getByRole('status')).toHaveTextContent(/could not be read this time/i);
    expect(screen.queryByText(/timeout/i)).not.toBeInTheDocument();
  });

  it('shows an unsupported document and points to typing the details yourself (F-09)', async () => {
    const { client } = await loadedClient();
    const base = syntheticEmploymentNotice();
    renderReview(client, {
      kind: 'loaded',
      extraction: {
        ...base,
        status: 'unsupported',
        pages: [{ page: 1, state: 'image-only' }],
        warnings: [{ code: 'no-usable-text' }],
      },
    });
    expect(screen.getByRole('status')).toHaveTextContent(/no readable text/i);
    expect(screen.queryByText('Pending owner decision')).not.toBeInTheDocument();
    expect(screen.queryByText(/not available/i)).not.toBeInTheDocument();
    expect(screen.getByText(/you can type the details yourself below/i)).toBeInTheDocument();
    // Nothing typed here is treated as read from the document.
    expect(screen.getByText(/not independently verified/i)).toBeInTheDocument();
    expect(screen.getByText(/page 1 contains images only/i)).toBeInTheDocument();
  });

  it('moves focus to the results heading when asked to', async () => {
    const { client, load } = await loadedClient();
    render(<DocumentReview client={client} caseId={SYNTHETIC_CASE_ID} initialLoad={load} focusHeadingOnMount />);
    expect(screen.getByRole('heading', { name: /review what myra found/i })).toHaveFocus();
  });

  it('does not move focus on mount by default', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    expect(document.body).toHaveFocus();
  });

  it('cancels a correction with Escape and returns focus to the edit button', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /correct this/i }));
    expect(within(org).getByRole('textbox')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(within(org).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(org).getByRole('button', { name: /correct this/i })).toHaveFocus();
  });

  it('returns focus to the edit button after a correction is saved', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /correct this/i }));
    await userEvent.type(within(org).getByRole('textbox'), ' Ltd{Enter}');
    expect(await within(org).findByText(/you corrected this/i)).toBeInTheDocument();
    await waitFor(() => expect(within(org).getByRole('button', { name: /correct this/i })).toHaveFocus());
  });

  it('keeps focus inside the field after confirming removes the confirm button', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /this is correct/i }));
    expect(await within(org).findByText(/you confirmed this/i)).toBeInTheDocument();
    await waitFor(() => expect(within(org).getByRole('button', { name: /correct this/i })).toHaveFocus());
  });

  it('prefills a supported review correction only after the app dispatches a confirmed proposal', async () => {
    const { client, load } = await loadedClient();
    renderReview(client, load);
    const org = screen.getByRole('group', { name: /organization name/i });
    act(() => {
      expect(
        dispatchLiveAction({
          action: {
            type: 'prefill-review-correction',
            field: 'organization-name',
            text: 'Proposed fictional organization name',
          },
          description: 'Open a document-review field with this proposed correction',
        }),
      ).toBe(true);
    });
    const input = within(org).getByLabelText(/corrected organization name/i);
    expect(input).toHaveValue('Proposed fictional organization name');
    expect(within(org).getByText(/found on page 1/i)).toBeInTheDocument();
    await userEvent.click(within(org).getByRole('button', { name: /save correction/i }));
    expect(await within(org).findByText(/you corrected this/i)).toBeInTheDocument();
    expect(within(org).getByText('Proposed fictional organization name')).toBeInTheDocument();
  });
});
