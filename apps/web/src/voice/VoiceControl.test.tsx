import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setMyraSpeechActive, speakInBrowser } from './browserSpeech';
import VoiceControl from './VoiceControl';
import { announceSessionChange } from '../session/sessionSignal';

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

describe('voice control browser read-aloud attribution', () => {
  afterEach(() => {
    setMyraSpeechActive('voice-control-test', false);
  });

  it('labels read-aloud as local browser speech and never attributes voice help to Myra', async () => {
    const { container } = render(<VoiceControl startCollapsed />);
    expect(screen.getByRole('heading', { name: /voice help/i })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/myra can help/i);
    expect(screen.getByText(/not myra/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /start voice help/i }));
    expect(screen.getByText(/local browser read-aloud, not myra/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /read this page with the browser voice/i }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /stop reading/i })).toBeInTheDocument();
  });

  it('does not say Myra is available when on-demand mode is requested', async () => {
    render(<VoiceControl />);
    await userEvent.type(screen.getByRole('textbox', { name: /type a command/i }), 'on demand');
    await userEvent.click(screen.getByRole('button', { name: /run command/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/on-demand mode requested/i));
    expect(screen.getByRole('status')).not.toHaveTextContent(/myra/i);
  });

  it('stops browser speech when voice help closes or unmounts', async () => {
    const { unmount } = render(<VoiceControl startCollapsed />);
    await userEvent.click(screen.getByRole('button', { name: /start voice help/i }));
    await userEvent.click(screen.getByRole('button', { name: /read this page with the browser voice/i }));
    cancel.mockClear();
    await userEvent.click(screen.getByRole('button', { name: /close voice help/i }));
    expect(cancel).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /start voice help/i }));
    await userEvent.click(screen.getByRole('button', { name: /read this page with the browser voice/i }));
    cancel.mockClear();
    unmount();
    expect(cancel).toHaveBeenCalled();
  });

  it('stops read-aloud started by another local control when told to stop reading', async () => {
    render(<VoiceControl />);
    act(() => {
      speakInBrowser('Page guide step read by another control');
    });
    expect(speak).toHaveBeenCalledTimes(1);
    cancel.mockClear();
    await userEvent.type(screen.getByRole('textbox', { name: /type a command/i }), 'stop reading');
    await userEvent.click(screen.getByRole('button', { name: /run command/i }));
    expect(cancel).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/reading stopped/i);
  });

  it('cancels browser speech when Myra starts and refuses spoken commands while she speaks', async () => {
    render(<VoiceControl />);
    await userEvent.click(screen.getByRole('button', { name: /read this page with the browser voice/i }));
    expect(speak).toHaveBeenCalledTimes(1);
    cancel.mockClear();
    act(() => setMyraSpeechActive('voice-control-test', true));
    expect(cancel).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /read this page with the browser voice/i })).toBeDisabled();

    await userEvent.type(screen.getByRole('textbox', { name: /type a command/i }), 'read this page');
    await userEvent.click(screen.getByRole('button', { name: /run command/i }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent(/unavailable while myra is speaking/i);
  });
});

describe('voice control when the sign-in changes', () => {
  it('forgets what was typed and heard and stops listening and reading aloud', async () => {
    const user = userEvent.setup();
    render(<VoiceControl />);
    const box = screen.getByRole('textbox');
    await user.type(box, 'a first fictional command{Enter}');
    await user.type(box, 'half typed fictional words');
    await user.click(screen.getByRole('button', { name: 'Start listening' }));
    const recognition = lastRecognition!;
    cancel.mockClear();
    expect(screen.getByText('a first fictional command')).toBeInTheDocument();

    act(() => announceSessionChange());

    await waitFor(() => expect(box).toHaveValue(''));
    expect(screen.queryByText('a first fictional command')).not.toBeInTheDocument();
    expect(recognition.abort).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start listening' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('has nothing from the earlier sign-in to repeat', async () => {
    const user = userEvent.setup();
    render(<VoiceControl />);
    const box = screen.getByRole('textbox');
    await user.type(box, 'what can i say{Enter}');

    act(() => announceSessionChange());
    await new Promise((resolve) => setTimeout(resolve, 20));
    speak.mockClear();
    await user.type(box, 'repeat that{Enter}');

    expect(speak).not.toHaveBeenCalled();
  });
});

describe('a recognizer left over from an earlier sign-in', () => {
  it('cannot put its words on screen, run them, or change what is shown', async () => {
    const user = userEvent.setup();
    render(<VoiceControl />);
    await user.click(screen.getByRole('button', { name: 'Start listening' }));
    const old = lastRecognition!;
    act(() => announceSessionChange());
    await waitFor(() => expect(old.abort).toHaveBeenCalled());
    speak.mockClear();

    act(() => {
      old.onstart?.();
      old.onresult?.({
        resultIndex: 0,
        results: { length: 1, 0: { isFinal: true, length: 1, 0: { transcript: 'what can i say' } } },
      });
      old.onerror?.({ error: 'network' });
      old.onend?.();
    });

    expect(screen.queryByText('what can i say')).not.toBeInTheDocument();
    expect(speak).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('button', { name: 'Start listening' })).toBeInTheDocument();
  });
});
