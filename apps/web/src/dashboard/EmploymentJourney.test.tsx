import { StrictMode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EmploymentJourney from './EmploymentJourney';
import { SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID } from './extractionClient';
import { createSyntheticExtractionClient, type ExtractionReviewClient } from './extractionClient';

async function goToEvidence() {
  await userEvent.click(screen.getByRole('button', { name: /use the fictional sample notice/i }));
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
    await userEvent.click(screen.getByRole('button', { name: /use the fictional sample notice/i }));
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
    await userEvent.click(screen.getByRole('button', { name: /use the fictional sample notice/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be read right now/i);
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /step 3 of 5/i })).not.toBeInTheDocument();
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

    const draft = await screen.findByLabelText(/draft response/i);
    expect((draft as HTMLTextAreaElement).value).toContain('Example Widgets Co. (fictional)');
    expect((draft as HTMLTextAreaElement).value).not.toContain('not found');
    expect(screen.getByText(/this draft is yours to review and edit/i)).toBeInTheDocument();
    await userEvent.clear(draft);
    await userEvent.type(draft, 'My edited fictional response');
    expect(draft).toHaveValue('My edited fictional response');
  });

  it('requires approval before copying, copies only on request and never sends', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
    await goToReviewedSummary();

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

describe('EmploymentJourney focus on first load', () => {
  it('does not steal focus on the first render, even under StrictMode', () => {
    render(
      <StrictMode>
        <EmploymentJourney client={createSyntheticExtractionClient()} />
      </StrictMode>,
    );
    expect(document.body).toHaveFocus();
  });
});



