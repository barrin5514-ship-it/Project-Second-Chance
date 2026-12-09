/**
 * Phase 3 / owner requirement 1: the first-visit Myra introduction. It
 * presents the existing Anam disclosure and offers two choices. It is not the
 * live-avatar consent: it has no checkbox, never pre-ticks anything and never
 * starts a session or a microphone.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyraIntroduction from './MyraIntroduction';
import { ANAM_DPA_URL, ANAM_PRIVACY_URL, ANAM_TERMS_URL } from '../myra/anamDisclosure';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

const sdk = vi.hoisted(() => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));

let getUserMedia: ReturnType<typeof vi.fn>;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  resetLanguageForTests();
  setLanguage('en');
  getUserMedia = vi.fn();
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  fetchSpy = vi.fn(async () => new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

function renderIntro(handlers: { onMeet?: () => void; onSkip?: () => void } = {}) {
  const onMeet = handlers.onMeet ?? vi.fn();
  const onSkip = handlers.onSkip ?? vi.fn();
  render(<MyraIntroduction onMeet={onMeet} onSkip={onSkip} />);
  return { onMeet, onSkip };
}

describe('Myra introduction content', () => {
  it('introduces Myra warmly as an AI, and says the live avatar is optional', () => {
    renderIntro();
    expect(screen.getByRole('heading', { level: 1, name: 'Meet Myra' })).toBeInTheDocument();
    expect(screen.getByText(/I’m an AI, not a person/)).toBeInTheDocument();
    expect(screen.getByText(/entirely optional/i)).toBeInTheDocument();
    expect(screen.getByText('AI guide · Legal information, not legal advice.')).toBeInTheDocument();
  });

  it('presents the existing Anam disclosure with the official policy links', () => {
    renderIntro();
    expect(screen.getByText(/Anam receives your microphone audio and any typed messages/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', ANAM_PRIVACY_URL);
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', ANAM_TERMS_URL);
    expect(screen.getByRole('link', { name: 'Data Processing Addendum' })).toHaveAttribute('href', ANAM_DPA_URL);
  });

  it('is not the live consent: it has no checkbox and says consent and Start are still needed each time', () => {
    renderIntro();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText(/tick a consent box and press Start each time/i)).toBeInTheDocument();
    expect(screen.getByText(/does not turn on your microphone or start a conversation/i)).toBeInTheDocument();
  });

  it('is plain page content, not a modal: no dialog role and no focus trap', () => {
    renderIntro();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('[aria-modal]')).toBeNull();
  });

  it('is available in Spanish', () => {
    setLanguage('es');
    renderIntro();
    expect(screen.getByRole('heading', { level: 1, name: 'Conozca a Myra' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conocer a Myra' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Omitir por ahora/ })).toBeInTheDocument();
  });
});

describe('Myra introduction choices', () => {
  it('Meet Myra and Skip each call only their own handler', async () => {
    const user = userEvent.setup();
    const { onMeet, onSkip } = renderIntro();
    await user.click(screen.getByRole('button', { name: 'Meet Myra' }));
    expect(onMeet).toHaveBeenCalledTimes(1);
    expect(onSkip).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Skip for now/ }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('works from the keyboard: both choices are in the tab order and Escape means skip for now', async () => {
    const user = userEvent.setup();
    const { onMeet, onSkip } = renderIntro();
    const reachable = new Set<Element | null>();
    for (let step = 0; step < 12; step += 1) {
      await user.tab();
      reachable.add(document.activeElement);
    }
    expect(reachable.has(screen.getByRole('button', { name: 'Meet Myra' }))).toBe(true);
    expect(reachable.has(screen.getByRole('button', { name: /Skip for now/ }))).toBe(true);
    await user.keyboard('{Escape}');
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onMeet).not.toHaveBeenCalled();
  });

  it('describes each choice to assistive technology and gives the buttons a plain accessible name', () => {
    renderIntro();
    const meet = screen.getByRole('button', { name: 'Meet Myra' });
    expect(meet).toHaveAccessibleDescription(/Nothing starts until you tick consent and press Start/);
    const skip = screen.getByRole('button', { name: /Skip for now/ });
    expect(skip).toHaveAccessibleDescription(/Goes straight to your dashboard/);
  });
});

describe('Myra introduction never starts anything', () => {
  it('makes no network request, no token request, no SDK call and no microphone request on render or on either choice', async () => {
    const user = userEvent.setup();
    renderIntro();
    await user.click(screen.getByRole('button', { name: 'Meet Myra' }));
    await user.click(screen.getByRole('button', { name: /Skip for now/ }));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(sdk.createClient).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
