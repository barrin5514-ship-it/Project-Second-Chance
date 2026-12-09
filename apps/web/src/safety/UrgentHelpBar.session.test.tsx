/**
 * Review finding A-SAFETY-02: the Urgent help panel must not keep one person's
 * concern, or stay open, for the next person who signs in. The button stays.
 */
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import UrgentHelpBar from './UrgentHelpBar';
import { showUrgentHelp } from './urgentSignal';
import { announceSessionChange } from '../session/sessionSignal';

afterEach(() => {
  act(() => showUrgentHelp(null));
});

const panel = () => document.querySelector('.urgent-panel');
const firstResource = () => panel()?.querySelector('li h3')?.textContent;

async function delivered(post: () => void): Promise<void> {
  const witness = new BroadcastChannel('psc-session-lifecycle');
  const arrived = new Promise<void>((resolve) => {
    witness.onmessage = () => setTimeout(resolve, 20);
  });
  await act(async () => {
    post();
    await arrived;
  });
  witness.close();
}

describe('the Urgent help panel when the sign-in changes', () => {
  it('closes and forgets what it was opened for, keeping its button', async () => {
    render(<UrgentHelpBar />);
    act(() => showUrgentHelp('partner-abuse'));
    expect(panel()).not.toBeNull();
    const first = firstResource();

    await delivered(announceSessionChange);

    expect(panel()).toBeNull();
    const button = screen.getByRole('button', { name: 'Urgent help' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    act(() => button.click());
    expect(panel()).not.toBeNull();
    expect(firstResource()).not.toBe(first);
  });

  it('does the same when another tab changes who is signed in', async () => {
    render(<UrgentHelpBar />);
    act(() => showUrgentHelp('self-harm'));

    await delivered(() => {
      const channel = new BroadcastChannel('psc-session-lifecycle');
      channel.postMessage('session-changed:another-tab');
      channel.close();
    });

    expect(panel()).toBeNull();
  });

  it('stays open when nothing about the sign-in changed', () => {
    render(<UrgentHelpBar />);
    act(() => showUrgentHelp('danger'));

    expect(panel()).not.toBeNull();
  });
});
