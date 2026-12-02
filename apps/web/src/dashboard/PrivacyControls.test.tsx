import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import PrivacyControls from './PrivacyControls';

describe('PrivacyControls', () => {
  it('shows cloud AI sharing as off, with turning it on pending an owner decision and no control to do so', () => {
    render(<PrivacyControls />);
    const ai = screen.getByRole('region', { name: 'Sharing with an AI service' });
    expect(within(ai).getByText('Off')).toBeInTheDocument();
    expect(within(ai).getByText('Pending owner decision')).toBeInTheDocument();
    expect(within(ai).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(ai).queryByRole('switch')).not.toBeInTheDocument();
    expect(within(ai).queryByRole('button')).not.toBeInTheDocument();
    expect(within(ai).getByText(/does not send anything to an ai service/i)).toBeInTheDocument();
  });

  it('lists what would be disclosed before any sharing, the refusal path and the revocation limit', () => {
    render(<PrivacyControls />);
    const ai = screen.getByRole('region', { name: 'Sharing with an AI service' });
    const told = within(ai).getByRole('list', { name: /before anything could be shared/i });
    expect(within(told).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/which ai provider/i),
      expect.stringMatching(/why/i),
      expect.stringMatching(/exactly which pages or excerpts/i),
      expect.stringMatching(/how long/i),
    ]);
    expect(within(ai).getByText(/you could say no and keep using/i)).toBeInTheDocument();
    expect(within(ai).getByText(/cannot erase what a provider already received/i)).toBeInTheDocument();
  });

  it('marks deleting stored documents as not connected and does not claim anything was deleted', () => {
    render(<PrivacyControls />);
    const docs = screen.getByRole('region', { name: 'Your documents' });
    expect(within(docs).getByText(/no stored documents/i)).toBeInTheDocument();
    expect(within(docs).getByText('Not connected in this preview')).toBeInTheDocument();
    expect(within(docs).queryByRole('button')).not.toBeInTheDocument();
    expect(docs).not.toHaveTextContent(/permanently deleted|has been deleted|deleted successfully/i);
  });

  it('describes live encrypted documents accurately and points deletion to the cases page', () => {
    render(<PrivacyControls live />);
    const docs = screen.getByRole('region', { name: 'Your documents' });
    expect(within(docs).getByText(/stored encrypted on this device/i)).toBeInTheDocument();
    expect(within(docs).getByRole('link', { name: /go to cases/i })).toHaveAttribute('href', '/cases');
    expect(within(docs).queryByText(/no stored documents/i)).not.toBeInTheDocument();
    expect(within(docs).queryByText(/not connected in this preview/i)).not.toBeInTheDocument();
    expect(docs).not.toHaveTextContent(/permanently deleted|has been deleted|deleted successfully/i);
    const clear = screen.getByRole('region', { name: 'Your cases and documents' });
    expect(clear).toHaveTextContent(/cases page/i);
    expect(within(clear).queryByRole('button')).not.toBeInTheDocument();
  });

  it('does not claim live data stays only in the browser tab', () => {
    render(<PrivacyControls live />);
    const ai = screen.getByRole('region', { name: 'Sharing with an AI service' });
    expect(ai).not.toHaveTextContent(/everything you see here stays in this browser tab/i);
    expect(ai).toHaveTextContent(/encrypted local storage|stored encrypted/i);
  });

  it('clears the fictional review from this page when asked and announces it', async () => {
    const onClearPreview = vi.fn();
    render(<PrivacyControls onClearPreview={onClearPreview} />);
    const clear = screen.getByRole('region', { name: 'Clear this preview' });
    expect(within(clear).getByRole('status')).toBeEmptyDOMElement();
    const button = within(clear).getByRole('button', { name: 'Clear the fictional review' });
    await userEvent.click(button);
    expect(onClearPreview).toHaveBeenCalledTimes(1);
    expect(within(clear).getByRole('status')).toHaveTextContent(/fictional review was cleared from this page/i);
    expect(button).toHaveFocus();
  });

  it('offers no clear button when there is no in-page fictional review to clear', () => {
    render(<PrivacyControls />);
    const clear = screen.getByRole('region', { name: 'Clear this preview' });
    expect(within(clear).queryByRole('button')).not.toBeInTheDocument();
    expect(within(clear).getByText(/not available here/i)).toBeInTheDocument();
  });
});

