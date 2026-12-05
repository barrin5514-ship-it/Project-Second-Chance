import { vi, type Mock } from 'vitest';

/** Test double for window.speechSynthesis and SpeechSynthesisUtterance. */
export interface FakeSpeech {
  readonly speak: Mock;
  readonly cancel: Mock;
  readonly pause: Mock;
  readonly resume: Mock;
  /** Texts passed to speak(), in order. */
  spoken(): string[];
  /** Fire onend on the most recently spoken utterance. */
  finishCurrent(): void;
  uninstall(): void;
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

export function installFakeSpeech(): FakeSpeech {
  const speak = vi.fn();
  const cancel = vi.fn();
  const pause = vi.fn();
  const resume = vi.fn();
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak, cancel, pause, resume } });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
  return {
    speak,
    cancel,
    pause,
    resume,
    spoken: () => speak.mock.calls.map((call) => (call[0] as FakeUtterance).text),
    finishCurrent: () => {
      const last = speak.mock.calls.at(-1)?.[0] as FakeUtterance | undefined;
      last?.onend?.();
    },
    uninstall: () => {
      Reflect.deleteProperty(window, 'speechSynthesis');
      Reflect.deleteProperty(window, 'SpeechSynthesisUtterance');
    },
  };
}
