/** Approved requirement: calendar date entry where appropriate. */
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import EmploymentJourney from './EmploymentJourney';
import { createSyntheticExtractionClient } from './extractionClient';

async function openReview(): Promise<void> {
  render(<EmploymentJourney client={createSyntheticExtractionClient()} />);
  await userEvent.click(screen.getByRole('button', { name: /use the fictional sample notice/i }));
  await userEvent.click(await screen.findByRole('button', { name: /continue to check and correct/i }));
}

async function startCorrecting(group: RegExp): Promise<HTMLElement> {
  const field = (await screen.findAllByRole('group', { name: group }))[0]!;
  await userEvent.click(within(field).getByRole('button', { name: /correct this|enter it yourself/i }));
  return field;
}

describe('calendar date entry', () => {
  it('fills a date correction from the calendar, written out in full', async () => {
    await openReview();
    const field = await startCorrecting(/date stated in the document/i);

    fireEvent.change(within(field).getByLabelText(/pick from a calendar/i), { target: { value: '2026-03-09' } });

    expect(within(field).getByRole('textbox')).toHaveValue('March 9, 2026');
    await userEvent.click(within(field).getByRole('button', { name: /save correction/i }));
    expect(await within(field).findByText('March 9, 2026')).toBeInTheDocument();
  });

  it('still lets the date be typed exactly as the document writes it', async () => {
    await openReview();
    const field = await startCorrecting(/date stated in the document/i);

    const text = within(field).getByRole('textbox');
    await userEvent.clear(text);
    await userEvent.type(text, 'the 9th of March');

    expect(text).toHaveValue('the 9th of March');
  });

  it('offers no calendar for details that are not dates', async () => {
    await openReview();
    const field = await startCorrecting(/organization name/i);

    expect(within(field).queryByLabelText(/pick from a calendar/i)).not.toBeInTheDocument();
  });
});
