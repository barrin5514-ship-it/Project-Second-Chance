import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ActionPlan from './ActionPlan';
import { createSyntheticExtractionClient, SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID } from './extractionClient';

function renderPlan(client = createSyntheticExtractionClient()) {
  // Like the real shell, the handler takes over the click so jsdom does not
  // attempt a page navigation.
  const onNavigate = vi.fn((_to: unknown, event: { preventDefault: () => void }) => event.preventDefault());
  render(<ActionPlan client={client} hrefFor={(to) => `/dashboard/${to}`} onNavigate={onNavigate} />);
  return { onNavigate };
}

async function reviewedClient() {
  const client = createSyntheticExtractionClient();
  await client.requestExtraction(SYNTHETIC_CASE_ID, SYNTHETIC_DOCUMENT_ID);
  return client;
}

describe('ActionPlan', () => {
  it('states that the steps are possibilities, not legal advice or deadlines', async () => {
    renderPlan();
    await screen.findByRole('list', { name: 'Your action plan' });
    expect(screen.getByText(/possible steps, not legal advice/i)).toBeInTheDocument();
    expect(screen.getByText(/does not decide eligibility or work out deadlines/i)).toBeInTheDocument();
  });

  it('reads the action plan aloud locally with an explicit limits boundary', async () => {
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
    renderPlan(await reviewedClient());
    await screen.findByRole('list', { name: 'Your action plan' });
    await userEvent.click(screen.getByRole('button', { name: /read this action plan aloud/i }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0]?.[0]?.text).toMatch(/check the 3 details/i);
    expect(speak.mock.calls[0]?.[0]?.text).toMatch(/not legal advice/i);
  });

  it('personalizes the plan from the reviewed fictional notice and labels where each step came from', async () => {
    renderPlan(await reviewedClient());
    const list = await screen.findByRole('list', { name: 'Your action plan' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(7);
    expect(within(items[0]!).getByRole('heading', { name: 'Check the 3 details Myra found' })).toBeInTheDocument();
    expect(within(items[0]!).getByText('From your review')).toBeInTheDocument();
    expect(within(items[6]!).getByText('General step')).toBeInTheDocument();
  });

  it('asks for the review first when nothing has been reviewed yet', async () => {
    renderPlan();
    const list = await screen.findByRole('list', { name: 'Your action plan' });
    expect(within(list).getByRole('heading', { name: /review the fictional sample notice/i })).toBeInTheDocument();
  });

  it('lets the user tick steps on this screen only and announces progress', async () => {
    renderPlan(await reviewedClient());
    await screen.findByRole('list', { name: 'Your action plan' });
    expect(screen.getByRole('status')).toHaveTextContent('0 of 7 steps marked done');
    const box = screen.getByRole('checkbox', { name: 'Mark done: Check the 3 details Myra found' });
    await userEvent.click(box);
    expect(box).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('1 of 7 steps marked done');
    expect(screen.getByText(/ticks stay on this screen only and are not saved/i)).toBeInTheDocument();
  });

  it('offers manual entry as a step linking to document review for a document with no readable text', async () => {
    renderPlan();
    await screen.findByRole('list', { name: 'Your action plan' });
    await userEvent.click(screen.getByRole('radio', { name: /no readable text/i }));
    const heading = await screen.findByRole('heading', { name: 'Type the details yourself' });
    const item = heading.closest('li')!;
    expect(within(item).queryByText('Pending owner decision')).not.toBeInTheDocument();
    expect(within(item).getByText(/not independently verified/i)).toBeInTheDocument();
    expect(within(item).getByRole('link', { name: /open document review/i })).toHaveAttribute('href', '/dashboard/review');
    // The plan itself never holds a typed value.
    expect(within(item).queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 of 5 steps marked done');
  });

  it('navigates in-app from a step link', async () => {
    const { onNavigate } = renderPlan(await reviewedClient());
    const link = await screen.findByRole('link', { name: 'Open the official lookup guide' });
    expect(link).toHaveAttribute('href', '/dashboard/court-records');
    await userEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith('court-records', expect.anything());
  });

  it('falls back to general steps when the review cannot be loaded', async () => {
    const client = createSyntheticExtractionClient();
    client.loadLatest = () => Promise.reject(new Error('offline'));
    renderPlan(client);
    expect(await screen.findByRole('heading', { name: /open document review/i })).toBeInTheDocument();
    expect(screen.getByText(/only general steps/i)).toBeInTheDocument();
  });
});
