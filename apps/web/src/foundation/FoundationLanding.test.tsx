import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isMyraSpeechActive, speakInBrowser } from '../voice/browserSpeech';
import { installFakeSpeech } from '../voice/fakeSpeech.testutil';
import FoundationLanding from './FoundationLanding';
import type { HealthResponse } from '../api/health';

const HEALTHY: HealthResponse = { status: 'ok', mode: 'fictional-demo' };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (e: Error) => void } {
  let resolve!: (value: T) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('foundation landing', () => {
  it('presents the approved public landing, fictional boundary and no active form', () => {
    const loadHealth = vi.fn(() => new Promise<HealthResponse>(() => {}));
    const { container } = render(<FoundationLanding loadHealth={loadHealth} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/navigate life/i);
    // The brand link's accessible name is its visible text (brand + subtitle), not an override.
    const brand = screen.getByRole('link', { name: /project second chance/i });
    expect(brand).toHaveAttribute('href', '/');
    expect(brand).toHaveTextContent(/project second chance/i);
    expect(screen.getByRole('link', { name: /skip to main content/i })).toHaveAttribute('href', '#landing-content');
    expect(screen.getByRole('main')).toHaveTextContent(/fictional classroom demonstration/i);
    expect(screen.getByRole('main')).toHaveTextContent(/legal information, not legal advice/i);
    expect(screen.getByRole('main')).toHaveTextContent(/no false hope/i);
    expect(screen.getByRole('main')).toHaveTextContent(/does not decide eligibility, deadlines or outcomes/i);
    // The landing stays form-free; account forms live on /account.
    expect(container.querySelector('form, input:not([type="range"]), textarea, select')).toBeNull();
    expect(screen.getByRole('link', { name: /get started/i })).toHaveAttribute('href', '/account?next=dashboard');
    expect(screen.getByRole('link', { name: /open live myra/i })).toHaveAttribute('href', '/myra');
    expect(screen.getByRole('main')).toHaveTextContent(/Anam AI/i);
    expect(screen.getByRole('main')).not.toHaveTextContent(/Nuance/i);
  });

  it('shows the four principal capabilities and their preview destinations', () => {
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    render(<FoundationLanding loadHealth={loadHealth} />);
    expect(screen.getByRole('link', { name: /understand documents/i })).toHaveAttribute('href', '/dashboard/review');
    expect(screen.getByRole('link', { name: /find employment/i })).toHaveAttribute('href', '/dashboard/employment-notice');
    expect(screen.getByRole('link', { name: /access legal support/i })).toHaveAttribute('href', '/dashboard/legal-support');
    expect(screen.getByRole('link', { name: /create an action plan/i })).toHaveAttribute('href', '/dashboard/action-plan');
  });

  it('serves the prerecorded Myra introduction locally with transcript and no autoplay', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    const { container } = render(<FoundationLanding loadHealth={loadHealth} />);
    const video = container.querySelector('video');
    expect(video).not.toBeNull();
    expect(video).toHaveAttribute('poster', '/myra-intro-poster.jpg');
    expect(video?.querySelector('source')).toHaveAttribute('src', '/myra-intro.mp4');
    expect(video?.querySelector('track')).toHaveAttribute('src', '/myra-intro.vtt');
    expect(play).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText(/read introduction transcript/i));
    const transcript = screen.getByLabelText(/myra introduction transcript/i);
    expect(transcript).toHaveTextContent(/hello, i'm myra/i);
    expect(transcript).toHaveTextContent(/not an attorney/i);
    const voiceHelp = screen.getByRole('button', { name: /open voice help: local browser voice controls, not myra/i });
    expect(voiceHelp).toBeVisible();
    expect(voiceHelp).toHaveAttribute('aria-describedby', 'landing-voice-offer');
    expect(screen.getAllByText(/you can simply talk to me, and we can work through things together/i).length).toBeGreaterThan(0);
    const playButton = screen.getByRole('button', { name: /play myra introduction/i });
    expect(playButton).toBeEnabled();
    await userEvent.click(playButton);
    expect(play).toHaveBeenCalledTimes(1);
    expect(pause).not.toHaveBeenCalled();
    expect(screen.getByRole('main')).not.toHaveTextContent(/microphone is on/i);
    play.mockRestore();
    pause.mockRestore();
  });

  it('stops and blocks browser read-aloud while Myra’s introduction video is playing', () => {
    const speech = installFakeSpeech();
    try {
      const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
      const { container, unmount } = render(<FoundationLanding loadHealth={loadHealth} />);
      const video = container.querySelector('video') as HTMLVideoElement;
      expect(video).not.toBeNull();
      act(() => {
        speakInBrowser('Browser reading in progress');
      });
      speech.cancel.mockClear();

      fireEvent.play(video);
      expect(speech.cancel).toHaveBeenCalled();
      expect(isMyraSpeechActive()).toBe(true);
      expect(speakInBrowser('Overlap')).toBeNull();

      fireEvent.pause(video);
      expect(isMyraSpeechActive()).toBe(false);
      fireEvent.play(video);
      fireEvent.ended(video);
      expect(isMyraSpeechActive()).toBe(false);

      fireEvent.play(video);
      unmount();
      expect(isMyraSpeechActive()).toBe(false);
      expect(speech.speak).toHaveBeenCalledTimes(1);
    } finally {
      speech.uninstall();
    }
  });

  it('does not auto-resume after an explicit pause, on hover, or on focus', async () => {
    const originalPaused = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'paused');
    let paused = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get: () => paused,
    });
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      paused = false;
      return Promise.resolve();
    });
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
      paused = true;
    });
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    const { container } = render(<FoundationLanding loadHealth={loadHealth} />);
    const frame = container.querySelector('.landing-video-frame');
    const video = container.querySelector('video');
    expect(frame).not.toBeNull();
    expect(video).not.toBeNull();
    const introButton = screen.getByRole('button', { name: /play myra introduction/i });
    await userEvent.click(introButton);
    fireEvent.play(video as HTMLVideoElement);
    expect(play).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(pause).toHaveBeenCalledTimes(1);
    await userEvent.hover(frame as Element);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.focus(frame as Element);
    expect(play).toHaveBeenCalledTimes(1);
    await userEvent.click(introButton);
    expect(play).toHaveBeenCalledTimes(2);
    play.mockRestore();
    pause.mockRestore();
    if (originalPaused) Object.defineProperty(HTMLMediaElement.prototype, 'paused', originalPaused);
  });

  it('supports hover playback after an interaction, never before', async () => {
    const originalPaused = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'paused');
    let paused = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get: () => paused,
    });
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      paused = false;
      return Promise.resolve();
    });
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    const { container } = render(<FoundationLanding loadHealth={loadHealth} />);
    const frame = container.querySelector('.landing-video-frame') as Element;
    await userEvent.hover(frame);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(play).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    await userEvent.unhover(frame);
    await userEvent.hover(frame);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(play).toHaveBeenCalledTimes(1);
    play.mockRestore();
    if (originalPaused) Object.defineProperty(HTMLMediaElement.prototype, 'paused', originalPaused);
  });

  it('never starts playback from keyboard focus on the in-frame control', async () => {
    const originalPaused = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'paused');
    let paused = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get: () => paused,
    });
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      paused = false;
      return Promise.resolve();
    });
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    render(<FoundationLanding loadHealth={loadHealth} />);
    const introButton = screen.getByRole('button', { name: /play myra introduction/i });
    fireEvent.focus(introButton);
    expect(play).not.toHaveBeenCalled();
    play.mockRestore();
    if (originalPaused) Object.defineProperty(HTMLMediaElement.prototype, 'paused', originalPaused);
  });

  it('cancels a pending hover start when the pointer moves onto the play control', async () => {
    const originalPaused = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'paused');
    let paused = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get: () => paused,
    });
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      paused = false;
      return Promise.resolve();
    });
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    const { container } = render(<FoundationLanding loadHealth={loadHealth} />);
    const frame = container.querySelector('.landing-video-frame') as Element;
    const introButton = screen.getByRole('button', { name: /play myra introduction/i });
    fireEvent.pointerDown(document.body);
    await userEvent.hover(frame);
    await userEvent.hover(introButton);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(play).not.toHaveBeenCalled();
    await userEvent.click(introButton);
    expect(play).toHaveBeenCalledTimes(1);
    play.mockRestore();
    if (originalPaused) Object.defineProperty(HTMLMediaElement.prototype, 'paused', originalPaused);
  });

  it('does not restart hover playback after the introduction ends', async () => {
    const originalPaused = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'paused');
    let paused = true;
    Object.defineProperty(HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get: () => paused,
    });
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      paused = false;
      return Promise.resolve();
    });
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    const { container } = render(<FoundationLanding loadHealth={loadHealth} />);
    const video = container.querySelector('video') as HTMLVideoElement;
    const frame = container.querySelector('.landing-video-frame') as Element;
    fireEvent.ended(video);
    fireEvent.pointerDown(document.body);
    await userEvent.hover(frame);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    expect(play).not.toHaveBeenCalled();
    play.mockRestore();
    if (originalPaused) Object.defineProperty(HTMLMediaElement.prototype, 'paused', originalPaused);
  });

  it('reports that the local API check is in progress', () => {
    const loadHealth = vi.fn(() => deferred<HealthResponse>().promise);
    render(<FoundationLanding loadHealth={loadHealth} />);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(/checking the local demo service/i);
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
  });

  it('reports the API available only after the health contract resolves', async () => {
    render(<FoundationLanding loadHealth={async () => HEALTHY} />);

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/local demo service available/i),
    );
    expect(screen.getByRole('status')).toHaveTextContent(/fictional-data/i);
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
  });

  it('reports unavailable and offers an actionable retry when health fails', async () => {
    render(
      <FoundationLanding loadHealth={async () => Promise.reject(new Error('503'))} />,
    );

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/local demo service is unavailable/i),
    );
    expect(screen.getByRole('button', { name: /retry/i })).toBeEnabled();
    // Failure must not imply the app is ready.
    expect(screen.getByRole('status')).not.toHaveTextContent(/available in fictional-demo/i);
  });

  it('retries with a fresh request and clears the failure when health then succeeds', async () => {
    const user = userEvent.setup();
    const loadHealth = vi
      .fn<() => Promise<HealthResponse>>()
      .mockRejectedValueOnce(new Error('503'))
      .mockResolvedValueOnce(HEALTHY);
    render(<FoundationLanding loadHealth={loadHealth} />);

    const retry = await screen.findByRole('button', { name: /retry/i });
    await user.click(retry);

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/local demo service available/i),
    );
    expect(loadHealth).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
  });

  it('keeps the retry control keyboard operable', async () => {
    const user = userEvent.setup();
    const loadHealth = vi
      .fn<() => Promise<HealthResponse>>()
      .mockRejectedValueOnce(new Error('403'))
      .mockResolvedValueOnce(HEALTHY);
    render(<FoundationLanding loadHealth={loadHealth} />);

    const retry = await screen.findByRole('button', { name: /retry/i });
    retry.focus();
    expect(retry).toHaveFocus();
    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/local demo service available/i),
    );
  });

  it('offers Retry when the production health request never settles', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(Object.assign(new Error('synthetic abort'), { name: 'AbortError' })),
            { once: true },
          );
        });
      }),
    );

    render(<FoundationLanding />);
    expect(screen.getByRole('status')).toHaveTextContent(/checking the local demo service/i);

    // No injected loader: this exercises the production fetchHealth timeout.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(screen.getByRole('status')).toHaveTextContent(/local demo service is unavailable/i);
    expect(screen.getByRole('button', { name: /retry/i })).toBeEnabled();
  });
});
