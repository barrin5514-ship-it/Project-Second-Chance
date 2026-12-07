import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VoiceAnswerButton from './VoiceAnswerButton';

type Result = { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> };

let latest: FakeRecognition;

class FakeRecognition {
  continuous = false;
  interimResults = false;
  lang = '';
  onstart: (() => void) | null = null;
  onresult: ((event: Result) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() {
    latest = this;
  }
  start(): void {
    this.onstart?.();
  }
  stop(): void {}
  abort(): void {}
}

const heard = (text: string): Result => ({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: text } }] });

afterEach(() => {
  Reflect.deleteProperty(window, 'SpeechRecognition');
});

describe('dictating one answer', () => {
  it('ignores a result that arrives after Stop listening', () => {
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FakeRecognition });
    const onText = vi.fn();
    render(<VoiceAnswerButton label="Date stated" onText={onText} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speak this answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop listening' }));

    act(() => {
      latest.onresult?.(heard('March third'));
      latest.onerror?.({ error: 'aborted' });
    });

    expect(onText).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Stopped listening.');
  });

  it('still takes the answer while listening', () => {
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FakeRecognition });
    const onText = vi.fn();
    render(<VoiceAnswerButton label="Date stated" onText={onText} />);
    fireEvent.click(screen.getByRole('button', { name: 'Speak this answer' }));

    act(() => latest.onresult?.(heard('March third')));

    expect(onText).toHaveBeenCalledWith('March third');
  });
});
