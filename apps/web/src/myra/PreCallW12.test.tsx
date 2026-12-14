/**
 * W12 (owner directive 2026-12-13, about 7:35 PM): the whole pre-call
 * dashboard experience is one compact card. These tests are behaviour tests
 * against the real companion with a local SDK double; no provider is called.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  client: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
    streamToVideoElement: vi.fn(async (): Promise<void> => undefined),
    stopStreaming: vi.fn(async (): Promise<void> => undefined),
    sendUserMessage: vi.fn(),
    addContext: vi.fn(),
    registerToolCallHandler: vi.fn(() => () => undefined),
    muteInputAudio: vi.fn(() => ({ isMuted: true })),
    unmuteInputAudio: vi.fn(() => ({ isMuted: false })),
  },
  createClient: vi.fn(),
  AnamEvent: { CONNECTION_ESTABLISHED: 'CONNECTION_ESTABLISHED', MESSAGE_HISTORY_UPDATED: 'MESSAGE_HISTORY_UPDATED' },
}));

const anam = vi.hoisted(() => ({
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_w12', csrf: 'csrf_w12' })),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import MyraCompanionHost from './MyraCompanionHost';
import { en } from '../i18n/messages/en';
import { es } from '../i18n/messages/es';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';

function host(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-myra-companion]');
  if (element === null) throw new Error('companion host missing');
  return element;
}

function mountDocked(): void {
  const slot = document.createElement('div');
  slot.className = 'dash-companion-slot';
  document.body.appendChild(slot);
  render(<MyraCompanionHost dockSlot={slot} />);
}

beforeEach(() => {
  sdk.createClient.mockReturnValue(sdk.client);
  sdk.createClient.mockClear();
  anam.requestAnamToken.mockClear();
  resetBrowserSpeechStateForTests();
  const store = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    },
  });
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/dashboard');
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('W12 default pre-call view', () => {
  it('shows only Myra, the welcome, two actions, the microphone line and the link row', () => {
    mountDocked();
    const card = within(host());

    expect(card.getByRole('img', { name: 'Myra, an AI guide' })).toBeInTheDocument();
    expect(card.getByRole('heading', { name: 'Hi, I’m Myra.' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Type instead' })).toBeInTheDocument();
    expect(card.getByText(/Microphone:/)).toBeInTheDocument();
    expect(card.getByRole('button', { name: '🔊 Listen to important information' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'ⓘ Privacy and details' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: /Voice help/i })).toBeInTheDocument();

    // The old duplicates are gone from the default view.
    expect(host().querySelector('.myra-companion-language')).toBeNull();
    expect(host().querySelector('.myra-companion-mode')).toBeNull();
    expect(host().querySelector('fieldset')).toBeNull();
    expect(host().querySelector('.voice-control')).toBeNull();
    expect(host().querySelector('.assistant-chat')).toBeNull();
    expect(host().querySelector('.page-guidance')).toBeNull();
    expect(host().querySelector('.local-guide')).toBeNull();
    expect(card.queryByText(en.companion.note)).not.toBeInTheDocument();
    expect(host()).not.toHaveTextContent(/4:30|ends each session/i);
  });

  it('keeps privacy and details closed, with the replay link and the low-data choice inside it', async () => {
    const user = userEvent.setup();
    mountDocked();
    const details = host().querySelector('details.anam-live-details') as HTMLDetailsElement;
    expect(details).not.toBeNull();
    expect(details.open).toBe(false);
    const replay = host().querySelector('.myra-precall-replay');
    expect(replay?.closest('details')).toBe(details);

    await user.click(within(host()).getByRole('button', { name: 'ⓘ Privacy and details' }));
    expect(details.open).toBe(true);
    expect(within(host()).getByRole('checkbox', { name: /Use less data: no video/i })).toBeInTheDocument();
  });

  it('uses the low-data checkbox as the old text-only mode did', async () => {
    const user = userEvent.setup();
    mountDocked();
    await user.click(within(host()).getByRole('button', { name: 'ⓘ Privacy and details' }));
    const lowData = within(host()).getByRole('checkbox', { name: /Use less data: no video/i });

    await user.click(lowData);
    expect(lowData).toBeChecked();
    expect(window.localStorage.getItem('psc.myra.textOnly')).toBe('1');
    expect(within(host()).queryByRole('button', { name: 'Start conversation' })).not.toBeInTheDocument();
    expect(within(host()).getByText(en.companion.textOnlyNote)).toBeInTheDocument();
    expect(anam.requestAnamToken).not.toHaveBeenCalled();

    await user.click(lowData);
    expect(window.localStorage.getItem('psc.myra.textOnly')).toBe('0');
    expect(within(host()).getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
  });

  it('opens Voice help as a compact popover with every former action', async () => {
    const user = userEvent.setup();
    mountDocked();
    expect(host().querySelector('.voice-control')).toBeNull();

    const opener = within(host()).getByRole('button', { name: /Voice help/i });
    expect(opener).toHaveAttribute('aria-expanded', 'false');
    await user.click(opener);
    expect(opener).toHaveAttribute('aria-expanded', 'true');

    const dialog = within(host()).getByRole('dialog', { name: /Voice help/i });
    expect(within(dialog).getByRole('button', { name: /Start listening/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Read this page with the browser voice/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /What can I say/i })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Pause guidance/i })).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Type a command if you prefer not to use the microphone/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Your browser vendor may process audio/i)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(within(host()).queryByRole('dialog', { name: /Voice help/i })).not.toBeInTheDocument();
    expect(opener).toHaveAttribute('aria-expanded', 'false');
    expect(opener).toHaveFocus();
  });

  it('keeps the local text guide out of the way until Type instead is chosen', async () => {
    const user = userEvent.setup();
    mountDocked();
    expect(host().querySelector('.assistant-chat')).toBeNull();

    await user.click(within(host()).getByRole('button', { name: 'Type instead' }));
    expect(host().querySelector('.assistant-chat input')).not.toBeNull();
    expect(anam.requestAnamToken).not.toHaveBeenCalled();
  });

  it('has no 4:30, "ends each session" or repeated disclosure text in any locale', () => {
    for (const messages of [en, es]) {
      const text = JSON.stringify(messages);
      expect(text).not.toMatch(/4:30|4 minutos y 30|ends each session|termina cada sesión/i);
      expect(text).not.toMatch(/Each live conversation lasts up to 4 minutes 30 seconds/i);
    }
  });
});
