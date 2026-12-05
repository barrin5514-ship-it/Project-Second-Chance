import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isMyraSpeechActive,
  resetBrowserSpeechStateForTests,
  setMyraSpeechActive,
  speakInBrowser,
  useBrowserSpeech,
} from './browserSpeech';
import { installFakeSpeech, type FakeSpeech } from './fakeSpeech.testutil';

let speech: FakeSpeech;

beforeEach(() => {
  speech = installFakeSpeech();
});

afterEach(() => {
  setMyraSpeechActive('test-myra', false);
  speech.uninstall();
});

function Reader({ text }: { text: string }): JSX.Element {
  const { supported, speaking, myraSpeaking, speak, stop } = useBrowserSpeech();
  return (
    <div>
      <button type="button" onClick={() => speak(text)} disabled={!supported || myraSpeaking}>
        Read
      </button>
      <span>{speaking ? 'speaking' : 'quiet'}</span>
      <button type="button" onClick={stop}>
        Stop
      </button>
    </div>
  );
}

describe('browser read-aloud helper', () => {
  it('speaks through the browser and reports speaking until the utterance ends', async () => {
    render(<Reader text="Hello" />);
    await userEvent.click(screen.getByRole('button', { name: 'Read' }));
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(speech.spoken()).toEqual(['Hello']);
    expect(screen.getByText('speaking')).toBeInTheDocument();
    act(() => speech.finishCurrent());
    expect(screen.getByText('quiet')).toBeInTheDocument();
  });

  it('cancels its own speech when the component unmounts', async () => {
    const { unmount } = render(<Reader text="Hello" />);
    await userEvent.click(screen.getByRole('button', { name: 'Read' }));
    speech.cancel.mockClear();
    unmount();
    expect(speech.cancel).toHaveBeenCalledTimes(1);
  });

  it('does not cancel speech another control started when it unmounts', async () => {
    const { unmount } = render(<Reader text="Mine" />);
    await userEvent.click(screen.getByRole('button', { name: 'Read' }));
    act(() => {
      speakInBrowser('Someone else');
    });
    speech.cancel.mockClear();
    unmount();
    expect(speech.cancel).not.toHaveBeenCalled();
  });

  it('cancels browser speech when Myra starts speaking and refuses to start while she speaks', async () => {
    render(<Reader text="Hello" />);
    await userEvent.click(screen.getByRole('button', { name: 'Read' }));
    speech.cancel.mockClear();
    act(() => setMyraSpeechActive('test-myra', true));
    expect(speech.cancel).toHaveBeenCalled();
    expect(screen.getByText('quiet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Read' })).toBeDisabled();
    expect(speakInBrowser('Overlap')).toBeNull();
    expect(speech.speak).toHaveBeenCalledTimes(1);

    act(() => setMyraSpeechActive('test-myra', false));
    expect(screen.getByRole('button', { name: 'Read' })).toBeEnabled();
  });

  it('refuses the test-only reset outside a test run, so the Myra gate cannot be cleared', () => {
    act(() => setMyraSpeechActive('test-myra', true));
    vi.stubEnv('VITEST', undefined);
    try {
      expect(() => resetBrowserSpeechStateForTests()).toThrow(/test/i);
    } finally {
      vi.unstubAllEnvs();
    }
    expect(isMyraSpeechActive()).toBe(true);
    expect(speakInBrowser('Overlap')).toBeNull();

    resetBrowserSpeechStateForTests();
    expect(isMyraSpeechActive()).toBe(false);
  });

  it('reports unsupported browsers without speaking', async () => {
    speech.uninstall();
    render(<Reader text="Hello" />);
    expect(screen.getByRole('button', { name: 'Read' })).toBeDisabled();
    expect(speakInBrowser('Hello')).toBeNull();
  });
});
