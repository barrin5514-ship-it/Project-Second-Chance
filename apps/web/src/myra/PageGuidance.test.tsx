import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setMyraSpeechActive } from '../voice/browserSpeech';
import { installFakeSpeech, type FakeSpeech } from '../voice/fakeSpeech.testutil';
import PageGuidance from './PageGuidance';

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('PageGuidance', () => {
  it('offers a page-aware local guide and completes without submitting or calling a provider', async () => {
    window.history.replaceState(null, '', '/account');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    render(<PageGuidance />);

    expect(screen.getByText(/page guidance is available if you want it/i)).toBeInTheDocument();
    expect(screen.queryByText(/would you like me to guide you/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(screen.getByRole('heading', { name: /create an account or sign in/i })).toHaveFocus();
    expect(screen.getByText(/step 1 of 5/i)).toBeInTheDocument();
    expect(screen.getAllByText(/choose create account if you are new/i).length).toBeGreaterThan(0);
    for (let i = 0; i < 4; i += 1) {
      await userEvent.click(screen.getByRole('button', { name: /next step/i }));
    }
    await userEvent.click(screen.getByRole('button', { name: /finish page guide/i }));
    expect(screen.getByRole('heading', { name: /you finished this page guide/i })).toBeInTheDocument();
    expect(screen.getByText(/nothing was submitted or sent/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('tells account visitors that deletion is permanent, confirmed manually and never done by Myra or voice', async () => {
    window.history.replaceState(null, '', '/account');
    render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));

    const intro = screen.getByText(/delete this fictional account/i);
    expect(intro).toHaveTextContent(/permanent/i);
    expect(intro).toHaveTextContent(/no recovery/i);
    expect(intro).toHaveTextContent(/typing DELETE/i);
    expect(intro).toHaveTextContent(/Myra and voice commands cannot delete/i);
  });

  it('describes cases controls that exist and links to document review', async () => {
    window.history.replaceState(null, '', '/cases');
    render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(screen.getByText(/upload control only for a synthetic pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/open document review from the dashboard/i)).toBeInTheDocument();
    expect(screen.queryByText(/mark anything uncertain/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open document review/i })).toHaveAttribute(
      'href',
      '/dashboard/review',
    );
  });

  it('responds to an application-wide voice request to start guided mode', () => {
    window.history.replaceState(null, '', '/legal');
    render(<PageGuidance />);
    act(() => {
      window.dispatchEvent(new CustomEvent('psc-guidance-mode', { detail: { mode: 'guided' } }));
    });
    expect(screen.getByText(/step 1 of 5/i)).toBeInTheDocument();
  });

  it('can switch to independent exploration and back without a choice question', async () => {
    window.history.replaceState(null, '', '/legal');
    render(<PageGuidance />);
    expect(screen.getByRole('link', { name: /open the legal support center/i })).toHaveAttribute(
      'href',
      '/dashboard/legal-support',
    );
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(screen.getByRole('heading', { name: /legal information/i })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: /explore on my own/i }));
    expect(screen.getByLabelText(/page guidance available/i)).toHaveFocus();
    expect(screen.getByText(/page guidance is available if you want it/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(screen.getByRole('heading', { name: /legal information/i })).toHaveFocus();
  });
});

describe('PageGuidance browser read-aloud attribution', () => {
  let speech: FakeSpeech;

  beforeEach(() => {
    speech = installFakeSpeech();
  });

  afterEach(() => {
    setMyraSpeechActive('page-guidance-test', false);
    speech.uninstall();
  });

  it.each(['/account', '/cases', '/legal', '/somewhere-else'])(
    'never presents browser speech as Myra on %s',
    async (path) => {
      window.history.replaceState(null, '', path);
      const { container } = render(<PageGuidance />);
      await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
      expect(screen.getByRole('list', { name: /page guidance steps/i })).toBeInTheDocument();
      expect(screen.getByText(/step 1 of/i)).toBeInTheDocument();
      expect(container.textContent).not.toMatch(/myra can (explain the controls and )?read/i);
      expect(container.textContent).not.toMatch(/browser narration/i);
      expect(screen.getByText(/local browser read-aloud, not myra/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /read this step aloud with the browser voice/i })).toBeEnabled();
    },
  );

  it('reads the current step with the browser voice only when asked', async () => {
    window.history.replaceState(null, '', '/account');
    render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    expect(speech.speak).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /read this step aloud with the browser voice/i }));
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(speech.spoken()[0]).toMatch(/choose create account if you are new/i);
    expect(speech.spoken()[0]).not.toMatch(/myra (can|will) read|i[’']m myra|this is myra/i);
  });

  it('stops browser speech when the guide closes or unmounts', async () => {
    window.history.replaceState(null, '', '/legal');
    const { unmount } = render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    await userEvent.click(screen.getByRole('button', { name: /read this step aloud with the browser voice/i }));
    speech.cancel.mockClear();
    await userEvent.click(screen.getByRole('button', { name: /explore on my own/i }));
    expect(speech.cancel).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    await userEvent.click(screen.getByRole('button', { name: /read this step aloud with the browser voice/i }));
    speech.cancel.mockClear();
    unmount();
    expect(speech.cancel).toHaveBeenCalled();
  });

  it('cancels browser speech when Myra starts speaking and refuses to overlap her', async () => {
    window.history.replaceState(null, '', '/cases');
    render(<PageGuidance />);
    await userEvent.click(screen.getByRole('button', { name: /guide me on this page/i }));
    await userEvent.click(screen.getByRole('button', { name: /read this step aloud with the browser voice/i }));
    speech.cancel.mockClear();
    act(() => setMyraSpeechActive('page-guidance-test', true));
    expect(speech.cancel).toHaveBeenCalled();
    const button = screen.getByRole('button', { name: /read this step aloud with the browser voice/i });
    expect(button).toBeDisabled();
    expect(speech.speak).toHaveBeenCalledTimes(1);
  });
});
