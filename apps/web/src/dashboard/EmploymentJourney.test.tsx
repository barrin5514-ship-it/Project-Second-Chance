import { StrictMode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EmploymentJourney, { explainNotice, statedNoticeDates } from './EmploymentJourney';
import { SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID, syntheticEmploymentNotice } from './extractionClient';
import { createSyntheticExtractionClient, type ExtractionReviewClient } from './extractionClient';
import { dispatchLiveAction, isDraftEditorOpen } from '../myra/liveJourneyActions';

async function goToEvidence() {
  await userEvent.click(screen.getByRole('button', { name: /use the sample notice/i }));
  return screen.findByRole('heading', { name: /step 3 of 5/i });
}

describe('EmploymentJourney', () => {
  it('starts at the upload step with a synthetic-only boundary and no real file picker', () => {
    const { container } = render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    expect(screen.getByRole('heading', { name: /step 1 of 5: add the notice/i })).toBeInTheDocument();
    expect(screen.getByText(/real documents cannot be added here/i)).toBeInTheDocument();
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('shows the five steps with the current one marked', () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    const progress = screen.getByRole('list', { name: /progress/i });
    const items = within(progress).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/add the notice/i),
      expect.stringMatching(/reading/i),
      expect.stringMatching(/evidence/i),
      expect.stringMatching(/check and correct/i),
      expect.stringMatching(/summary/i),
    ]);
    expect(items[0]).toHaveAttribute('aria-current', 'step');
  });

  it('explains a possible pre-adverse notice in plain language and treats stated dates as dates, not deadlines', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToEvidence();
    await userEvent.click(screen.getByRole('button', { name: /continue to check and correct/i }));
    await screen.findByRole('group', { name: /organization name/i });
    await userEvent.click(screen.getByRole('button', { name: /continue to summary/i }));

    expect(await screen.findByRole('heading', { name: /what this notice may be/i })).toBeInTheDocument();
    expect(screen.getByText(/pre-adverse action notice wording/i)).toBeInTheDocument();
    expect(screen.getByText(/chance to respond before a final decision|before a final decision/i)).toBeInTheDocument();
    expect(screen.getByText(/myra does not decide whether this notice applies to you/i)).toBeInTheDocument();
    expect(screen.getByText(/march 3, 2026/i)).toBeInTheDocument();
    expect(screen.getByText(/dates marked.*written in the notice|your own edits/i)).toBeInTheDocument();
    expect(screen.queryByText(/the deadline is|must respond by/i)).not.toBeInTheDocument();
  });

  it('uses the live case and document selection it is given', async () => {
    const base = createSyntheticExtractionClient();
    const seen: Array<[string, string]> = [];
    const client: ExtractionReviewClient = {
      ...base,
      requestExtraction: async (caseId, documentId) => {
        seen.push([caseId, documentId]);
        return base.requestExtraction(caseId, documentId);
      },
    };
    render(
      <EmploymentJourney
        client={client}
        caseId="case_AAAAAAAAAAAAAAAAAAAAAA"
        documentId="doc_BBBBBBBBBBBBBBBBBBBBBB"
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /use the sample notice/i }));
    expect(seen).toEqual([['case_AAAAAAAAAAAAAAAAAAAAAA', 'doc_BBBBBBBBBBBBBBBBBBBBBB']]);
  });

  it('processes the sample and moves focus to the evidence step', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    const heading = await goToEvidence();
    expect(heading).toHaveFocus();
    const pages = screen.getByRole('list', { name: /pages in this document/i });
    expect(within(pages).getByText(/page 1/i)).toHaveTextContent(/read/i);
    expect(within(pages).getByText(/page 2/i)).toHaveTextContent(/not read/i);
  });

  it('keeps the user on the reading step with a retry when processing is unavailable', async () => {
    const failing: ExtractionReviewClient = {
      ...createSyntheticExtractionClient(),
      requestExtraction: async () => ({ kind: 'unavailable' }),
    };
    render(<EmploymentJourney client={failing} />);
    await userEvent.click(screen.getByRole('button', { name: /use the sample notice/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be read right now/i);
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /step 3 of 5/i })).not.toBeInTheDocument();
  });

  it('shows a clear not-available-on-server state instead of a retry loop', async () => {
    const calls = vi.fn();
    const unsupported: ExtractionReviewClient = {
      ...createSyntheticExtractionClient(),
      requestExtraction: async () => {
        calls();
        return { kind: 'not-available-on-server' } as unknown as Awaited<
          ReturnType<ExtractionReviewClient['requestExtraction']>
        >;
      },
    };
    render(<EmploymentJourney client={unsupported} />);
    await userEvent.click(screen.getByRole('button', { name: /use the sample notice/i }));
    expect(await screen.findByText(/not available on this server/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it('carries corrections into a summary that makes no legal decision', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToEvidence();
    await userEvent.click(screen.getByRole('button', { name: /continue to check and correct/i }));
    const org = await screen.findByRole('group', { name: /organization name/i });
    await userEvent.click(within(org).getByRole('button', { name: /this is correct/i }));
    await within(org).findByText(/you confirmed this/i);
    await userEvent.click(screen.getByRole('button', { name: /continue to summary/i }));

    const summary = await screen.findByRole('heading', { name: /step 5 of 5/i });
    expect(summary).toHaveFocus();
    const checked = screen.getByRole('list', { name: /details you checked/i });
    expect(within(checked).getByText(/example widgets co\. \(fictional\)/i)).toBeInTheDocument();
    expect(screen.getByText(/3 details still need checking/i)).toBeInTheDocument();
    expect(screen.getByText(/pages 2, 3 were not read/i)).toBeInTheDocument();
    expect(screen.getByText(/does not decide eligibility or work out deadlines/i)).toBeInTheDocument();
  });

  it('lets the user go back a step', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToEvidence();
    await userEvent.click(screen.getByRole('button', { name: /^back$/i }));
    expect(screen.getByRole('heading', { name: /step 1 of 5/i })).toHaveFocus();
  });
});

/** The letter is written once the person says what they want from it. */
async function writeLetter() {
  await userEvent.click(screen.getByRole('radio', { name: 'Just let them know' }));
  await userEvent.click(screen.getByRole('button', { name: 'Write my draft' }));
}

async function goToReviewedSummary() {
  await goToEvidence();
  await userEvent.click(screen.getByRole('button', { name: /continue to check and correct/i }));
  const org = await screen.findByRole('group', { name: /organization name/i });
  await userEvent.click(within(org).getByRole('button', { name: /this is correct/i }));
  await within(org).findByText(/you confirmed this/i);
  await userEvent.click(screen.getByRole('button', { name: /continue to summary/i }));
  return screen.findByRole('heading', { name: /step 5 of 5/i });
}

describe('EmploymentJourney response draft (FR-14/FR-15)', () => {
  it('offers an editable draft using only details the user confirmed', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToReviewedSummary();
    await writeLetter();

    const draft = await screen.findByLabelText(/draft response/i);
    expect((draft as HTMLTextAreaElement).value).toContain('Example Widgets Co. (fictional)');
    expect((draft as HTMLTextAreaElement).value).not.toContain('not found');
    expect(screen.getByText(/this draft is yours to review and edit/i)).toBeInTheDocument();
    await userEvent.clear(draft);
    await userEvent.type(draft, 'My edited fictional response');
    expect(draft).toHaveValue('My edited fictional response');
  });


  it('accepts a confirmed Myra draft proposal only in the editable field', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToReviewedSummary();
    await writeLetter();
    const draft = await screen.findByLabelText(/draft response/i);
    act(() => {
      expect(
        dispatchLiveAction({
          action: { type: 'add-to-draft', text: 'Confirmed fictional draft from Myra.' },
          description: 'Add to draft',
        }),
      ).toBe(true);
    });
    const value = (draft as HTMLTextAreaElement).value;
    expect(value).toContain('Confirmed fictional draft from Myra.');
    // Added to the letter, never put in its place.
    expect(value).toContain('I am writing regarding the notice I received.');
    expect(value).toContain('[Your name]');
    expect(draft).toHaveFocus();
    expect(screen.getByRole('checkbox', { name: /i have reviewed this draft/i })).not.toBeChecked();
    expect(screen.getByRole('button', { name: /copy draft/i })).toBeDisabled();
  });
  it("adds the person's own words before the closing without replacing the draft", async () => {
    const view = render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    expect(isDraftEditorOpen()).toBe(false);
    await goToReviewedSummary();
    await writeLetter();
    const draft = (await screen.findByLabelText(/draft response/i)) as HTMLTextAreaElement;
    const before = draft.value;
    expect(isDraftEditorOpen()).toBe(true);
    await userEvent.click(screen.getByRole('checkbox', { name: /i have reviewed this draft/i }));

    act(() => {
      expect(
        dispatchLiveAction({ action: { type: 'add-to-draft', text: 'I need more time.' }, description: 'Add' }),
      ).toBe(true);
    });

    expect(draft.value).toBe(
      before.replace('Please let me know', 'I need more time.\n\nPlease let me know'),
    );
    expect(screen.getByRole('checkbox', { name: /i have reviewed this draft/i })).not.toBeChecked();
    expect(screen.getByRole('button', { name: /copy draft/i })).toBeDisabled();
    view.unmount();
    expect(isDraftEditorOpen()).toBe(false);
  });

  it('requires approval before copying, copies only on request and never sends', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToReviewedSummary();
    await writeLetter();

    const copy = await screen.findByRole('button', { name: /copy draft/i });
    expect(copy).toBeDisabled();
    expect(writeText).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: /i have reviewed this draft/i }));
    expect(copy).toBeEnabled();
    await userEvent.click(copy);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Example Widgets Co. (fictional)'));
    expect(await screen.findByText(/draft copied\. nothing was sent or filed/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /send|submit|file/i })).not.toBeInTheDocument();
  });

  it('resets the journey when the live document selection changes', async () => {
    const base = createSyntheticExtractionClient();
    const first: ExtractionReviewClient = {
      ...base,
      requestExtraction: async () => base.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID),
    };
    const second: ExtractionReviewClient = {
      ...base,
      requestExtraction: async () => base.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID),
    };
    const { rerender } = render(
      <EmploymentJourney client={first} caseId="case_AAAAAAAAAAAAAAAAAAAAAA" documentId="doc_BBBBBBBBBBBBBBBBBBBBBB" />,
    );
    await goToEvidence();
    expect(screen.getByRole('heading', { name: /step 3 of 5/i })).toBeInTheDocument();
    rerender(
      <EmploymentJourney client={second} caseId="case_CCCCCCCCCCCCCCCCCCCCCC" documentId="doc_DDDDDDDDDDDDDDDDDDDDDD" />,
    );
    expect(await screen.findByRole('heading', { name: /step 1 of 5/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /step 3 of 5/i })).not.toBeInTheDocument();
  });

  it('invalidates draft approval when the draft is edited', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToReviewedSummary();
    await writeLetter();
    const approval = screen.getByRole('checkbox', { name: /i have reviewed this draft/i });
    await userEvent.click(approval);
    expect(approval).toBeChecked();
    expect(screen.getByRole('button', { name: /copy draft/i })).toBeEnabled();
    await userEvent.type(screen.getByLabelText(/draft response/i), ' edited');
    expect(approval).not.toBeChecked();
    expect(screen.getByRole('button', { name: /copy draft/i })).toBeDisabled();
  });

  it('does not offer a copy control when no facts have been confirmed', async () => {
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToEvidence();
    await userEvent.click(screen.getByRole('button', { name: /continue to check and correct/i }));
    await screen.findByRole('group', { name: /organization name/i });
    await userEvent.click(screen.getByRole('button', { name: /continue to summary/i }));

    expect(await screen.findByText(/confirm at least one detail before drafting a response/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/draft response/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /copy draft/i })).not.toBeInTheDocument();
  });
});

describe('EmploymentJourney notice-type safety', () => {
  const notice = syntheticEmploymentNotice();
  const unknown = (key: string) =>
    notice.fields.map((field) =>
      field.key === key ? { ...field, state: 'unknown' as const, originalValue: null, correctedValue: null } : field,
    );

  it('explains only a pre-adverse marker as a possible pre-adverse notice', () => {
    const explanation = explainNotice(notice.fields);
    expect(explanation.kind).toBe('pre-adverse');
    expect(explanation.text).toMatch(/chance to respond before a final decision/i);
    expect(explanation.text).toMatch(/does not decide/i);
  });

  it('does not guess when no notice-type marker is readable', () => {
    const explanation = explainNotice(unknown('pre-adverse-notice-marker'));
    expect(explanation.kind).toBe('unclear');
    expect(explanation.text).toMatch(/do not assume/i);
    expect(explanation.text).not.toMatch(/may give you a chance/i);
  });

  it('treats both markers as unclear rather than choosing one', () => {
    const both = [
      ...notice.fields.map((field) =>
        field.key === 'pre-adverse-notice-marker' ? { ...field, state: 'extracted' as const, originalValue: 'Pre-Adverse Action Notice' } : field,
      ),
      {
        id: 'f-test-adverse',
        key: 'adverse-notice-marker' as const,
        state: 'extracted' as const,
        originalValue: 'Adverse Action Notice',
        correctedValue: null,
        source: { page: 1, start: 0, end: 10, excerpt: 'Adverse Action Notice' },
      },
    ];
    expect(explainNotice(both).kind).toBe('unclear');
  });

  it('returns written dates without converting them to deadlines', () => {
    const dates = statedNoticeDates(notice.fields);
    expect(dates).toEqual([{ value: 'March 3, 2026', page: 1, source: 'document' }]);
  });

  it('excludes a date the user marked unknown', () => {
    const rejected = notice.fields.map((field) =>
      field.key === 'stated-date'
        ? { ...field, state: 'unknown' as const, originalValue: null, correctedValue: null }
        : field,
    );
    expect(statedNoticeDates(rejected)).toEqual([]);
  });

  it('separates a corrected date from the original document attribution', () => {
    const corrected = notice.fields.map((field) =>
      field.key === 'stated-date'
        ? { ...field, state: 'corrected' as const, correctedValue: 'April 9, 2028' }
        : field,
    );
    expect(statedNoticeDates(corrected)).toEqual([{ value: 'April 9, 2028', page: null, source: 'correction' }]);
  });

  it('does not treat an explicitly negated marker as a positive notice type', () => {
    const negated = notice.fields.map((field) =>
      field.key === 'pre-adverse-notice-marker'
        ? { ...field, state: 'corrected' as const, correctedValue: '(No pre-adverse action notice was issued)' }
        : field,
    );
    expect(explainNotice(negated).kind).toBe('unclear');
  });

  it('does not treat an unsupported marker correction as a notice marker', () => {
    const corrected = notice.fields.map((field) =>
      field.key === 'pre-adverse-notice-marker'
        ? { ...field, state: 'corrected' as const, correctedValue: 'This is an invoice, not a notice' }
        : field,
    );
    expect(explainNotice(corrected).kind).toBe('unclear');
  });
});

describe('EmploymentJourney focus on first load', () => {
  it('does not steal focus on the first render, even under StrictMode', () => {
    render(
      <StrictMode>
        <EmploymentJourney client={createSyntheticExtractionClient()} />
      </StrictMode>,
    );
    expect(document.body).toHaveFocus();
  });

  it('keeps exact user-facing punctuation for processing and page summaries', async () => {
    const base = createSyntheticExtractionClient();
    const client: ExtractionReviewClient = {
      ...base,
      requestExtraction: () => new Promise(() => undefined),
    };
    render(<EmploymentJourney client={client} />);
    await userEvent.click(screen.getByRole('button', { name: /use the sample notice/i }));
    expect(screen.getByRole('status')).toHaveTextContent('Myra is reading the sample notice on this device…');

    const { unmount } = render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToEvidence();
    const pages = screen.getByRole('list', { name: /pages in this document/i });
    expect(within(pages).getByText('Page 1 — read')).toBeInTheDocument();
    unmount();
  });
});
