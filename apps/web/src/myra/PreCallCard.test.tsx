/**
 * FW-1 W11 (owner approval 2026-12-13): the dashboard's pre-call Myra hero is
 * the pre-call experience. These tests render the real companion against a
 * dock slot (the dashboard's position) with a local SDK double.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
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
  requestAnamToken: vi.fn(async () => ({ token: 'st_' + 'a'.repeat(40), attemptId: 'att_pre', csrf: 'csrf_pre' })),
  reportAnamAttempt: vi.fn(async () => true),
}));

vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: sdk.AnamEvent }));
vi.mock('./anamClient', () => anam);

import MyraCompanionHost from './MyraCompanionHost';
import { en } from '../i18n/messages/en';
import { resetBrowserSpeechStateForTests } from '../voice/browserSpeech';
import { installFakeSpeech } from '../voice/fakeSpeech.testutil';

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
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/dashboard');
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('W11 pre-call dashboard card', () => {
  it('keeps the approved hero structure: a portrait image and a panel, never a video stage', () => {
    mountDocked();
    const card = host();
    const portrait = card.querySelector('img.myra-precall-portrait');
    expect(portrait).not.toBeNull();
    expect(portrait?.closest('.myra-precall-panel')).toBeNull();

    const panel = card.querySelector('.myra-precall-panel');
    expect(panel).not.toBeNull();
    const inside = within(panel as HTMLElement);
    expect(inside.getByRole('heading', { name: 'Hi, I’m Myra.' })).toBeInTheDocument();
    expect(inside.getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
    expect(inside.getByRole('button', { name: 'Type instead' })).toBeInTheDocument();

    // Part 1: before a call the approved portrait is used, not a stacked video stage.
    expect(card.querySelector('.anam-live-stage.myra-precall-portrait')).toBeNull();
    const videoStage = card.querySelector('.myra-precall .anam-live-stage');
    expect(videoStage).not.toBeNull();
    expect(videoStage).not.toBeVisible();
    expect((videoStage as HTMLElement).style.display).toBe('none');
  });

  it('contains the portrait, the heading, one welcome line, two large actions and the links', () => {
    mountDocked();
    const card = within(host());

    expect(card.getByRole('img', { name: 'Myra, an AI guide' })).toBeInTheDocument();
    expect(card.getByRole('heading', { name: 'Hi, I’m Myra.' })).toBeInTheDocument();
    expect(
      card.getByText('I’m here to help you understand your options and plan your next steps.'),
    ).toBeInTheDocument();
    expect(card.getByText('AI guide · Legal information, not legal advice.')).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Start conversation' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'Type instead' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: '🔊 Listen to important information' })).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'ⓘ Privacy and details' })).toBeInTheDocument();
    expect(card.getByText(/Microphone:/)).toBeInTheDocument();
  });

  it('does not repeat the long companion note, disclosure paragraphs or the how-Myra-helps block', () => {
    mountDocked();
    const card = within(host());
    expect(card.queryByText(en.companion.note)).not.toBeInTheDocument();
    expect(card.queryByText(en.companion.modeLegend)).not.toBeInTheDocument();
    const details = host().querySelector('details.anam-live-details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.closest('.myra-precall-copy')).not.toBeNull();
    expect(card.queryByRole('checkbox', { name: /I agree to a live video call/i })).not.toBeInTheDocument();
  });

  it('reveals consent in place after Start conversation, and asks for no token yet', async () => {
    const user = userEvent.setup();
    mountDocked();
    await user.click(within(host()).getByRole('button', { name: 'Start conversation' }));

    expect(host()).toHaveAttribute('data-state', 'minimised');
    const consent = within(host()).getByRole('checkbox', { name: /I agree to a live video call/i });
    expect(consent).not.toBeChecked();
    expect(within(host()).getByRole('button', { name: 'Start conversation' })).toBeDisabled();
    expect(within(host()).getByText(en.live.urgentBefore)).toBeInTheDocument();
    expect(anam.requestAnamToken).not.toHaveBeenCalled();
  });

  it('opens the local text guide from Type instead without a token or microphone', async () => {
    const user = userEvent.setup();
    mountDocked();
    await user.click(within(host()).getByRole('button', { name: 'Type instead' }));

    expect(anam.requestAnamToken).not.toHaveBeenCalled();
    expect(host().querySelector('.assistant-chat input')).not.toBeNull();
    await waitFor(() => expect(host().querySelector('.assistant-chat input')).toHaveFocus());
  });

  it('reads the short pre-call text with the browser voice only', async () => {
    const speech = installFakeSpeech();
    try {
      const user = userEvent.setup();
      mountDocked();
      await user.click(within(host()).getByRole('button', { name: '🔊 Listen to important information' }));

      expect(speech.speak).toHaveBeenCalledTimes(1);
      expect(speech.spoken()[0]).toContain(en.live.panelIntro);
      expect(speech.spoken()[0]).toContain(en.live.consent);
      expect(anam.requestAnamToken).not.toHaveBeenCalled();
    } finally {
      speech.uninstall();
    }
  });

  it('keeps privacy and details closed until the link is pressed', async () => {
    const user = userEvent.setup();
    mountDocked();
    expect(host().querySelector('details.anam-live-details')).not.toBeNull();
    expect((host().querySelector('details.anam-live-details') as HTMLDetailsElement).open).toBe(false);

    await user.click(within(host()).getByRole('button', { name: 'ⓘ Privacy and details' }));
    expect((host().querySelector('details.anam-live-details') as HTMLDetailsElement).open).toBe(true);
    expect(within(host()).getByText(/Anam receives your microphone audio/i)).toBeInTheDocument();
  });
});
