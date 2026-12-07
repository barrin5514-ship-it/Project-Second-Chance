import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import PrivacyControls from './PrivacyControls';

describe('PrivacyControls', () => {
  it('identifies Anam as the live avatar provider and links its official policies', () => {
    render(<PrivacyControls />);
    const live = screen.getByRole('region', { name: 'Live Myra avatar and Anam' });
    expect(within(live).getByText('Off unless you start it')).toBeInTheDocument();
    expect(live).toHaveTextContent(/Anam AI Ltd/i);
    expect(live).toHaveTextContent(/microphone audio/i);
    expect(live).toHaveTextContent(/camera stays off/i);
    expect(within(live).getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      'https://anam.ai/privacy-policy',
    );
    expect(within(live).getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      'https://anam.ai/terms-of-service',
    );
    expect(within(live).getByRole('link', { name: 'Data Processing Addendum' })).toHaveAttribute(
      'href',
      'https://anam.ai/data-processing',
    );
  });

  it('is accurate about recording, transcripts and retention without claiming Zero Data Retention', () => {
    render(<PrivacyControls />);
    const live = screen.getByRole('region', { name: 'Live Myra avatar and Anam' });
    expect(live).toHaveTextContent(/asks Anam to turn off session recording and transcripts/i);
    expect(live).toHaveTextContent(/not the same as its Zero Data Retention feature/i);
    expect(live).toHaveTextContent(/may still keep the rest of the session report/i);
    expect(live).toHaveTextContent(/cannot erase information Anam already received/i);
    expect(live).not.toHaveTextContent(/no data is stored|nothing is retained|zero data retention is enabled/i);
  });

  it('describes the local text guide as separate, local and microphone-free', () => {
    render(<PrivacyControls />);
    const text = screen.getByRole('region', { name: 'Local text guide' });
    expect(within(text).getByText('Local only')).toBeInTheDocument();
    expect(text).toHaveTextContent(/does not use your microphone/i);
    expect(text).toHaveTextContent(/does not contact Anam/i);
    expect(text).toHaveTextContent(/live avatar does not automatically read/i);
  });

  it('lists what would be disclosed before any future sharing change', () => {
    render(<PrivacyControls />);
    const text = screen.getByRole('region', { name: 'Local text guide' });
    const told = within(text).getByRole('list', { name: /if live anam sharing ever changes/i });
    expect(within(told).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/which provider/i),
      expect.stringMatching(/why.*exactly/i),
      expect.stringMatching(/how long/i),
    ]);
    expect(text).toHaveTextContent(/say no and keep using the local text guide/i);
  });

  it('does not claim live Anam data stays only in the browser tab', () => {
    render(<PrivacyControls live />);
    const live = screen.getByRole('region', { name: 'Live Myra avatar and Anam' });
    expect(live).not.toHaveTextContent(/everything you see here stays in this browser tab/i);
    expect(live).not.toHaveTextContent(/stays on this device/i);
    expect(live).toHaveTextContent(/Anam's Privacy Policy/i);
  });

  it('marks deleting stored documents as not connected and does not claim anything was deleted', () => {
    render(<PrivacyControls />);
    const docs = screen.getByRole('region', { name: 'Your documents' });
    expect(within(docs).getByText(/no documents are stored/i)).toBeInTheDocument();
    expect(within(docs).getByText('Not connected in this preview')).toBeInTheDocument();
    expect(within(docs).queryByRole('button')).not.toBeInTheDocument();
    expect(docs).not.toHaveTextContent(/permanently deleted|has been deleted|deleted successfully/i);
  });

  it('describes live encrypted documents accurately and points deletion to the cases page', () => {
    render(<PrivacyControls live />);
    const docs = screen.getByRole('region', { name: 'Your documents' });
    expect(within(docs).getByText(/stored encrypted on this device/i)).toBeInTheDocument();
    expect(within(docs).getByRole('link', { name: /go to cases/i })).toHaveAttribute('href', '/cases');
    expect(within(docs).queryByText(/no documents are stored/i)).not.toBeInTheDocument();
    expect(within(docs).queryByText(/not connected in this preview/i)).not.toBeInTheDocument();
    expect(docs).not.toHaveTextContent(/permanently deleted|has been deleted|deleted successfully/i);
    const clear = screen.getByRole('region', { name: 'Your cases and documents' });
    expect(clear).toHaveTextContent(/cases page/i);
    expect(within(clear).queryByRole('button')).not.toBeInTheDocument();
  });

  it('clears the fictional review from this page when asked and announces it', async () => {
    const onClearPreview = vi.fn();
    render(<PrivacyControls onClearPreview={onClearPreview} />);
    const clear = screen.getByRole('region', { name: 'Clear this preview' });
    expect(within(clear).getByRole('status')).toBeEmptyDOMElement();
    const button = within(clear).getByRole('button', { name: 'Clear the sample review' });
    await userEvent.click(button);
    expect(onClearPreview).toHaveBeenCalledTimes(1);
    expect(within(clear).getByRole('status')).toHaveTextContent(/sample review was cleared from this page/i);
    expect(button).toHaveFocus();
  });

  it('offers no clear button when there is no in-page fictional review to clear', () => {
    render(<PrivacyControls />);
    const clear = screen.getByRole('region', { name: 'Clear this preview' });
    expect(within(clear).queryByRole('button')).not.toBeInTheDocument();
    expect(within(clear).getByText(/not available here/i)).toBeInTheDocument();
  });
});
