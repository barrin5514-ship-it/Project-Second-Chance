/**
 * Microphone setup before live Myra (owner directive, 2026-12-13): the person
 * enables the microphone themselves, sees which one is used, can choose another,
 * sees that their voice is heard, sees the browser's real error, and can retry,
 * all without any Anam session.
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.unmock('./microphoneCheck');

import MicrophoneSetup from './MicrophoneSetup';
import { useMicrophoneCheck, type MicrophoneCheckDeps } from './microphoneCheck';
import { en } from '../i18n/messages/en';

function fakeTrack(label: string) {
  const listeners: Record<string, (() => void)[]> = {};
  return {
    kind: 'audio',
    label,
    readyState: 'live',
    stop: vi.fn(),
    addEventListener: (name: string, fn: () => void) => {
      (listeners[name] ??= []).push(fn);
    },
    removeEventListener: vi.fn(),
    fire(name: string) {
      for (const fn of listeners[name] ?? []) fn();
    },
  };
}

function fakeStream(label: string) {
  const track = fakeTrack(label);
  return { track, stream: { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream };
}

let level = 0;
let deps: MicrophoneCheckDeps;
let getUserMedia: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  level = 0;
  getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
    const audio = constraints.audio as MediaTrackConstraints;
    const exact = (audio.deviceId as { exact?: string } | undefined)?.exact;
    return fakeStream(exact === 'usb' ? 'USB Headset' : 'Microphone (2.0 Camera)').stream;
  });
  deps = {
    mediaDevices: {
      getUserMedia: getUserMedia as unknown as MediaDevices['getUserMedia'],
      enumerateDevices: vi.fn(async () => [
        { kind: 'audioinput', deviceId: 'cam', label: 'Microphone (2.0 Camera)', groupId: 'a' },
        { kind: 'audioinput', deviceId: 'usb', label: 'USB Headset', groupId: 'b' },
        { kind: 'audiooutput', deviceId: 'spk', label: 'Speakers', groupId: 'c' },
      ] as MediaDeviceInfo[]),
    },
    createMeter: () => ({ read: () => level, close: vi.fn() }),
  };
});

afterEach(() => {
  vi.useRealTimers();
});

function Harness({ onCheck }: { onCheck?: (check: ReturnType<typeof useMicrophoneCheck>) => void }) {
  const check = useMicrophoneCheck(deps);
  onCheck?.(check);
  return <MicrophoneSetup check={check} />;
}

describe('microphone setup', () => {
  it('shows a visible Enable microphone button and opens nothing before it is pressed', () => {
    render(<Harness />);
    expect(screen.getByRole('button', { name: en.live.mic.enable })).toBeVisible();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('asks the browser with echo cancellation, names the microphone in use and lists the others', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: en.live.mic.enable }));
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: expect.objectContaining({ echoCancellation: true, noiseSuppression: true, autoGainControl: true }),
    });
    const select = await screen.findByRole('combobox', { name: en.live.mic.choose });
    expect(select).toHaveDisplayValue('Microphone (2.0 Camera)');
    expect(screen.getByRole('option', { name: 'USB Headset' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Speakers' })).not.toBeInTheDocument();
  });

  it('confirms the voice only after real sound reaches the meter', async () => {
    let latest: ReturnType<typeof useMicrophoneCheck> | null = null;
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<Harness onCheck={(check) => (latest = check)} />);
    await user.click(screen.getByRole('button', { name: en.live.mic.enable }));
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText(en.live.mic.speakPrompt)).toBeInTheDocument();
    expect(latest!.heard).toBe(false);
    level = 0.4;
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByText(en.live.mic.heard)).toBeInTheDocument();
    expect(latest!.heard).toBe(true);
    expect(screen.getByRole('meter', { name: en.live.mic.level })).toHaveAttribute('aria-valuenow');
  });

  it('switches to the chosen microphone and stops the previous one', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: en.live.mic.enable }));
    const first = (await getUserMedia.mock.results[0]!.value) as MediaStream;
    await user.selectOptions(await screen.findByRole('combobox', { name: en.live.mic.choose }), 'usb');
    expect(getUserMedia).toHaveBeenLastCalledWith({ audio: expect.objectContaining({ deviceId: { exact: 'usb' } }) });
    expect(first.getAudioTracks()[0]!.stop).toHaveBeenCalled();
  });

  it("shows the browser's real error with a next step, and can retry without a session", async () => {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('Could not start audio source'), { name: 'NotReadableError' }));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: en.live.mic.enable }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(en.live.mic.errors.busy);
    expect(alert).toHaveTextContent('NotReadableError: Could not start audio source');
    await user.click(screen.getByRole('button', { name: en.live.mic.retry }));
    expect(await screen.findByRole('combobox', { name: en.live.mic.choose })).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('explains a real refusal with how to allow it in the browser', async () => {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: en.live.mic.enable }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.live.mic.errors.denied);
  });

  it('goes back to the Enable button when the microphone is turned off', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: en.live.mic.enable }));
    const stream = (await getUserMedia.mock.results[0]!.value) as MediaStream;
    await user.click(await screen.findByRole('button', { name: en.live.mic.off }));
    expect(stream.getAudioTracks()[0]!.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: en.live.mic.enable })).toBeVisible();
  });
});
