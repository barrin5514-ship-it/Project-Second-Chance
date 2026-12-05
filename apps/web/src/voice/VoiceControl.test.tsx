import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import VoiceControl from './VoiceControl';

interface FakeRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: unknown) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  abort: ReturnType<typeof vi.fn>;
}

let lastRecognition: FakeRecognitionInstance | null = null;
let speak: ReturnType<typeof vi.fn>;
let cancel: ReturnType<typeof vi.fn>;

class FakeRecognition implements FakeRecognitionInstance {
  continuous = false;
  interimResults = false;
  lang = '';
  onstart: (() => void) | null = null;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn(() => this.onstart?.());
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn();
  constructor() {
    lastRecognition = this;
  }
}

class FakeUtterance {
  text: string;
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function emitFinal(transcript: string): void {
  lastRecognition?.onresult?.({
    resultIndex: 0,
    results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript } } },
  });
}

beforeEach(() => {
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
  lastRecognition = null;
  speak = vi.fn();
  cancel = vi.fn();
  Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FakeRecognition });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: { speak, cancel, pause: vi.fn(), resume: vi.fn() },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
});

describe('local voice control', () => {
  it('does not listen until the visitor explicitly starts', () => {
    render(<VoiceControl pageLabel="Dashboard" />);
    expect(lastRecognition).toBeNull();
    expect(screen.getByText(/you are on: dashboard/i)).toBeInTheDocument();
    expect(screen.getAllByText(/may send this microphone audio to the browser vendor for processing/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/does not send it to Anam or its application server/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/typed commands stay in this browser/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/read-aloud uses the browser’s speech-synthesis service, which may use a remote voice/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/never say passwords, sign-in codes, account numbers, government identifiers or other secrets/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/cannot submit, delete, pay, file or enter passwords/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /start listening/i })).toBeEnabled();
  });

  it('opens and focuses voice help from the landing microphone trigger without starting the microphone', async () => {
    render(<VoiceControl startCollapsed listenForOpenSignal anchorId="voice-test-anchor" />);
    expect(screen.getByRole('button', { name: /start voice help/i })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new CustomEvent('psc-open-voice-help'));
    });
    await waitFor(() => expect(screen.getByRole('button', { name: /start listening/i })).toHaveFocus());
    expect(screen.getByRole('button', { name: /pause guidance/i })).toBeInTheDocument();
    expect(lastRecognition).toBeNull();
  });

  it('focuses the heading when speech recognition is unavailable', async () => {
    delete (window as { SpeechRecognition?: unknown }).SpeechRecognition;
    render(<VoiceControl startCollapsed listenForOpenSignal anchorId="voice-test-anchor" />);
    act(() => {
      window.dispatchEvent(new CustomEvent('psc-open-voice-help'));
    });
    await waitFor(() => expect(screen.getByRole('heading', { name: /voice help/i })).toHaveFocus());
    expect(screen.getByRole('button', { name: /start listening/i })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: /type a command/i })).toBeInTheDocument();
  });

  it('pauses and resumes guidance and remembers the pause preference', async () => {
    render(<VoiceControl />);
    await userEvent.click(screen.getByRole('button', { name: /pause guidance/i }));
    expect(screen.getByRole('button', { name: /resume guidance/i })).toBeInTheDocument();
    expect(localStorage.getItem('psc.voice.paused')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: /resume guidance/i }));
    expect(localStorage.getItem('psc.voice.paused')).toBeNull();
    expect(screen.getByRole('button', { name: /pause guidance/i })).toBeInTheDocument();
  });

  it('uses instant scrolling when reduced motion is requested', async () => {
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scroll });
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => ({ matches: true, media: '(prefers-reduced-motion: reduce)', onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() })),
    });
    render(<VoiceControl startCollapsed listenForOpenSignal anchorId="voice-test-anchor" />);
    act(() => {
      window.dispatchEvent(new CustomEvent('psc-open-voice-help'));
    });
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    expect(scroll.mock.calls[0]?.[0]).toMatchObject({ behavior: 'auto' });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: originalMatchMedia });
  });

  it('starts and stops local recognition with a visible listening state', async () => {
    render(<VoiceControl />);
    await userEvent.click(screen.getByRole('button', { name: /start listening/i }));
    expect(lastRecognition?.start).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/listening\. press stop listening/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /stop listening/i }));
    expect(lastRecognition?.stop).toHaveBeenCalled();
    expect(screen.getByText(/listening stopped/i)).toBeInTheDocument();
  });

  it('reads the page locally and supports a typed command fallback', async () => {
    render(<VoiceControl />);
    const input = screen.getByRole('textbox', { name: /type a command/i });
    await userEvent.type(input, 'read this page');
    await userEvent.click(screen.getByRole('button', { name: /run command/i }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(screen.getByText('read this page')).toBeInTheDocument();
  });

  it('refuses a sensitive command without performing it', async () => {
    render(<VoiceControl />);
    const input = screen.getByRole('textbox', { name: /type a command/i });
    await userEvent.type(input, 'delete my case');
    await userEvent.click(screen.getByRole('button', { name: /run command/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/cannot delete/i));
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('dispatches guided and on-demand mode changes', async () => {
    const onMode = vi.fn();
    window.addEventListener('psc-guidance-mode', onMode as EventListener);
    render(<VoiceControl />);
    const input = screen.getByRole('textbox', { name: /type a command/i });
    await userEvent.type(input, 'guide me');
    await userEvent.click(screen.getByRole('button', { name: /run command/i }));
    expect(onMode).toHaveBeenCalled();
    const event = onMode.mock.calls[0]?.[0] as CustomEvent<{ mode: string }>;
    expect(event.detail.mode).toBe('guided');
  });

  it('handles speech recognition results as local commands', async () => {
    render(<VoiceControl />);
    await userEvent.click(screen.getByRole('button', { name: /start listening/i }));
    await act(async () => {
      emitFinal('read this page');
    });
    await waitFor(() => expect(speak).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('read this page')).toBeInTheDocument());
  });
});
