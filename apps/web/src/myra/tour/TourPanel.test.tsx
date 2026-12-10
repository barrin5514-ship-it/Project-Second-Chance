/**
 * The tour's visible controls and the hook that wires it to the page, with a
 * real executor over a fictional jsdom page. No provider, no network.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAssistAuthorization } from '../assist/authorization';
import { createAssistExecutor } from '../assist/executor';
import { createHighlightController } from '../assist/highlight';
import type { MyraAssist } from '../assist/useMyraAssist';
import { createWorkflowEngine } from '../assist/workflows';
import { LIVE_SECTIONS } from '../liveJourneyActions';
import { showUrgentHelp, reportWrittenConcern } from '../../safety/urgentSignal';
import { announceSessionChange } from '../../session/sessionSignal';
import { resetBrowserSpeechStateForTests } from '../../voice/browserSpeech';
import { resetLanguageForTests, setLanguage } from '../../i18n/languageStore';
import { en } from '../../i18n/messages/en';
import { es } from '../../i18n/messages/es';
import { installFakeSpeech, type FakeSpeech } from '../../voice/fakeSpeech.testutil';
import TourPanel from './TourPanel';
import { useTour } from './useTour';

// Every control a tour may point at, on the page it belongs to.
const CONTROLS: Record<string, string> = {
  dashboard: '<div data-myra-control="home.task-cards">Cards</div>',
  document_review: '<a href="#" data-myra-control="docs.tab.review" aria-current="page">Document review</a>',
  employment_notice: '<a href="#" data-myra-control="docs.tab.employment" aria-current="page">Employment notice</a>',
  action_plan: '<ol data-myra-control="plan.step-list"><li>One</li></ol>',
  legal_support: '<nav><a href="#" data-myra-control="nav.legal-support">Legal support</a></nav>',
  court_records: '<nav><a href="#" data-myra-control="nav.court-records">Court records</a></nav>',
  privacy: '<nav><a href="#" data-myra-control="nav.privacy">Privacy</a></nav>',
  myra: '<section data-myra-control="myra.written-guide">Guide</section>',
};

let page: HTMLElement;
let assist: MyraAssist;
let navigations: string[];
let failSection: string | null;

function showSection(path: string): void {
  const entry = Object.entries(LIVE_SECTIONS).find(([, section]) => section.path === path)!;
  window.history.pushState(null, '', path);
  page.innerHTML = `<h1>${entry[1].label}</h1>${CONTROLS[entry[0]]}`;
}

function Host({ readAloud = false, brief = false }: { readAloud?: boolean; brief?: boolean }): JSX.Element {
  const { tour, state } = useTour(assist);
  return <TourPanel tour={tour} state={state} readAloud={readAloud} brief={brief} />;
}

beforeEach(() => {
  page = document.createElement('main');
  document.body.appendChild(page);
  navigations = [];
  failSection = null;
  window.history.pushState(null, '', '/dashboard');
  page.innerHTML = `<h1>Dashboard</h1>${CONTROLS['dashboard']}`;
  const auth = createAssistAuthorization(() => true);
  const highlight = createHighlightController({ reducedMotion: () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false });
  const executor = createAssistExecutor({
    doc: document,
    pathname: () => window.location.pathname,
    navigate: (section) => {
      navigations.push(section);
      if (section === failSection) return false;
      showSection(LIVE_SECTIONS[section]!.path);
      return true;
    },
    language: () => 'en',
    highlight,
    timeoutMs: 400,
    pollMs: 10,
  });
  assist = { auth, highlight, executor, workflows: createWorkflowEngine({ executor, auth }) };
  auth.grant();
});

afterEach(() => {
  assist.highlight.dispose();
  page.remove();
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
  window.history.replaceState(null, '', '/');
  vi.useRealTimers();
});

const start = async () => {
  fireEvent.click(screen.getByRole('button', { name: en.tour.start }));
  await screen.findByText(/Tour stop 1 of 8/);
};
const status = () => screen.getByRole('status');

describe('the tour controls', () => {
  it('offers Start tour and Guided demo, labelled, before anything runs, and nothing else', () => {
    render(<Host />);
    expect(screen.getByRole('button', { name: en.tour.start })).toBeEnabled();
    expect(screen.getByRole('button', { name: en.tour.demo })).toBeEnabled();
    expect(screen.queryByRole('button', { name: en.tour.next })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.tour.stop })).not.toBeInTheDocument();
    expect(screen.getByText(/fictional data only, about 4 minutes/i)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: en.tour.controlsLabel })).toBeInTheDocument();
  });

  it('describes the guided demo to assistive technology', () => {
    render(<Host />);
    const demo = screen.getByRole('button', { name: en.tour.demo });
    expect(demo).toHaveAccessibleDescription(/fictional data only/i);
  });

  it('starts the tour, shows Next, Back, Pause and Stop, and announces the stop in a polite live region', async () => {
    render(<Host />);
    await start();
    expect(window.location.pathname).toBe('/dashboard');
    expect(status()).toHaveAttribute('aria-live', 'polite');
    expect(status()).toHaveTextContent('Tour stop 1 of 8: Welcome');
    for (const name of [en.tour.back, en.tour.pause, en.tour.next, en.tour.stop]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: en.tour.restart })).toBeInTheDocument();
    expect(page.querySelector('[data-myra-control="home.task-cards"]')).toHaveAttribute('data-myra-pointing');
  });

  it('shows the verified stop’s narration on screen, from the app’s own copy', async () => {
    render(<Host />);
    await start();
    expect(screen.getByText(en.dashboardHome.reviewBody)).toBeVisible();
  });

  it('Next opens and points at the next stop, and the progress follows', async () => {
    render(<Host />);
    await start();
    fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    await screen.findByText('Tour stop 2 of 8: Document review');
    expect(window.location.pathname).toBe('/dashboard/review');
    expect(page.querySelector('[data-myra-control="docs.tab.review"]')).toHaveAttribute('data-myra-pointing');
    expect(screen.getByText(en.dashboardGuidance.steps[1]!.body)).toBeVisible();
  });

  it('Back returns to the earlier stop and its section', async () => {
    render(<Host />);
    await start();
    fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    await screen.findByText(/Tour stop 2 of 8/);
    fireEvent.click(screen.getByRole('button', { name: en.tour.back }));
    await screen.findByText('Tour stop 1 of 8: Welcome');
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('keeps Back inactive on the first stop without removing it from the tab order', async () => {
    render(<Host />);
    await start();
    const back = screen.getByRole('button', { name: en.tour.back });
    expect(back).toHaveAttribute('aria-disabled', 'true');
    expect(back).not.toBeDisabled();
    fireEvent.click(back);
    expect(status()).toHaveTextContent('Tour stop 1 of 8');
    expect(navigations).toEqual([]);
  });

  it('labels Next as Finish tour on the last stop, then ends cleanly with a polite message', async () => {
    render(<Host />);
    await start();
    for (let stop = 2; stop <= 8; stop += 1) {
      fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
      await screen.findByText(new RegExp(`Tour stop ${stop} of 8`));
    }
    expect(screen.queryByRole('button', { name: en.tour.next })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.tour.finish }));
    await screen.findByText(en.tour.ended.completed);
    expect(screen.queryByRole('button', { name: en.tour.stop })).not.toBeInTheDocument();
    expect(status()).toHaveTextContent(en.tour.ended.completed);
    expect(page.querySelector('[data-myra-pointing]')).toBeNull();
  });

  it('Pause becomes Resume and holds the tour', async () => {
    render(<Host />);
    await start();
    fireEvent.click(screen.getByRole('button', { name: en.tour.pause }));
    expect(screen.getByRole('button', { name: en.tour.resume })).toBeInTheDocument();
    expect(status()).toHaveTextContent(/^Paused\. Tour stop 1 of 8/);
    fireEvent.click(screen.getByRole('button', { name: en.tour.resume }));
    expect(screen.getByRole('button', { name: en.tour.pause })).toBeInTheDocument();
  });

  it('Stop ends it, clears the outline, says nothing changed, and hands focus to Start tour', async () => {
    render(<Host />);
    await start();
    const stop = screen.getByRole('button', { name: en.tour.stop });
    stop.focus();
    fireEvent.click(stop);
    expect(status()).toHaveTextContent(en.tour.ended.stopped);
    expect(page.querySelector('[data-myra-pointing]')).toBeNull();
    expect(screen.queryByRole('button', { name: en.tour.next })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.tour.start })).toHaveFocus();
  });

  it('Escape stops it, wherever the focus is', async () => {
    render(<Host />);
    await start();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(status()).toHaveTextContent(en.tour.ended.stopped);
    expect(screen.queryByRole('button', { name: en.tour.stop })).not.toBeInTheDocument();
  });

  it('Escape inside the tour panel stops only the tour and is not passed on to the companion', async () => {
    const onKey = vi.fn();
    render(
      <div onKeyDown={onKey}>
        <Host />
      </div>,
    );
    await start();
    fireEvent.keyDown(screen.getByRole('button', { name: en.tour.next }), { key: 'Escape' });
    expect(status()).toHaveTextContent(en.tour.ended.stopped);
    expect(onKey).not.toHaveBeenCalled();
  });

  it('does nothing about Escape when no tour is running', () => {
    const onKey = vi.fn();
    render(
      <div onKeyDown={onKey}>
        <Host />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole('button', { name: en.tour.start }), { key: 'Escape' });
    expect(onKey).toHaveBeenCalled();
    expect(status()).toHaveTextContent('');
  });

  it('never moves the keyboard focus on its own: opening, pointing and advancing leave it where it was', async () => {
    render(
      <>
        <button type="button">elsewhere</button>
        <Host />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: en.tour.start }));
    const startButton = screen.getByRole('button', { name: en.tour.restart });
    startButton.focus();
    await screen.findByText(/Tour stop 1 of 8/);
    expect(document.activeElement).toBe(startButton);
    fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    await screen.findByText(/Tour stop 2 of 8/);
    expect(document.activeElement).toBe(startButton);
    expect(page.contains(document.activeElement)).toBe(false);
  });

  it('stops and says what happened when a page cannot be verified, and shows no later stop', async () => {
    failSection = 'document_review';
    render(<Host />);
    await start();
    fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    await screen.findByText(en.tour.ended.failed.replace('{stop}', '2'));
    expect(screen.queryByRole('button', { name: en.tour.next })).not.toBeInTheDocument();
    expect(page.querySelector('[data-myra-pointing]')).toBeNull();
    expect(navigations).toEqual(['document_review']);
  });
});

describe('everything that ends assistance ends the tour', () => {
  it('turning guidance off ends it and clears its screen state', async () => {
    render(<Host />);
    await start();
    act(() => assist.auth.revoke('user'));
    expect(status()).toHaveTextContent(en.tour.ended.guidanceOff);
    expect(screen.queryByRole('button', { name: en.tour.stop })).not.toBeInTheDocument();
    expect(page.querySelector('[data-myra-pointing]')).toBeNull();
  });

  it('urgent help opening anywhere stops it and turns assistance off', async () => {
    render(<Host />);
    await start();
    act(() => showUrgentHelp(null));
    expect(status()).toHaveTextContent(en.tour.ended.urgent);
    expect(assist.auth.isGranted()).toBe(false);
  });

  it('urgent words written in a guide stop it and turn assistance off', async () => {
    render(<Host />);
    await start();
    act(() => reportWrittenConcern('danger'));
    expect(status()).toHaveTextContent(en.tour.ended.urgent);
    expect(assist.auth.isGranted()).toBe(false);
  });

  it('a sign-in change in this browser stops it and turns assistance off', async () => {
    const posted: string[] = [];
    class Channel {
      static listeners: Array<(event: { data: unknown }) => void> = [];
      onmessage: ((event: { data: unknown }) => void) | null = null;
      constructor() {
        Channel.listeners.push((event) => this.onmessage?.(event));
      }
      postMessage(data: string) {
        posted.push(data);
        for (const listener of Channel.listeners) listener({ data });
      }
      close() {
        Channel.listeners = Channel.listeners.filter((listener) => listener !== undefined);
      }
    }
    vi.stubGlobal('BroadcastChannel', Channel);
    render(<Host />);
    await start();
    act(() => announceSessionChange());
    expect(status()).toHaveTextContent(en.tour.ended.sessionEnded);
    expect(assist.auth.isGranted()).toBe(false);
    vi.unstubAllGlobals();
  });

  it('unmounting ends it and clears the outline', async () => {
    const view = render(<Host />);
    await start();
    view.unmount();
    expect(page.querySelector('[data-myra-pointing]')).toBeNull();
    expect(assist.auth.isGranted()).toBe(true); // the panel, not the tour, owns the authorization
  });
});

describe('motion and language', () => {
  it('uses the still outline, with no pulse, when the person prefers reduced motion', async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
    render(<Host />);
    await start();
    expect(page.querySelector('[data-myra-control="home.task-cards"]')).toHaveAttribute('data-myra-pointing', 'still');
    window.matchMedia = original;
  });

  it('has no animation of its own', () => {
    const { container } = render(<Host />);
    expect(container.querySelector('[class*="pulse"], [class*="animate"]')).toBeNull();
  });

  it('shows the controls, progress and narration in Spanish, with a Spanish label for each button', async () => {
    act(() => setLanguage('es'));
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: es.tour.start }));
    await screen.findByText(`Parada 1 de 8 del recorrido: ${es.dashboard.titles.home}`);
    expect(screen.getByRole('button', { name: es.tour.next })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.tour.stop })).toBeInTheDocument();
    expect(screen.getByText(es.dashboardHome.reviewBody)).toBeVisible();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(status()).toHaveTextContent(es.tour.ended.stopped);
  });

  it('follows a language change on screen while the tour runs', async () => {
    render(<Host />);
    await start();
    act(() => setLanguage('es'));
    expect(screen.getByRole('button', { name: es.tour.stop })).toBeInTheDocument();
    expect(status()).toHaveTextContent(/Parada 1 de 8/);
  });
});

describe('the guided demo from the panel', () => {
  it('runs with Guided demo and moves on by itself, with a visible Next, at its hints', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: en.tour.demo }));
    await screen.findByText(/Tour stop 1 of 7: Myra/);
    expect(screen.getByRole('button', { name: en.tour.next })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    await screen.findByText(/Tour stop 2 of 7: Welcome/);
  });
});

describe('browser read-aloud on the written guide', () => {
  let speech: FakeSpeech;
  beforeEach(() => {
    resetBrowserSpeechStateForTests();
    speech = installFakeSpeech();
  });
  afterEach(() => speech.uninstall());

  it('is offered only when asked for, is labelled as the browser voice and never as Myra, and reads the verified narration', async () => {
    render(<Host readAloud />);
    await start();
    const read = screen.getByRole('button', { name: en.guidance.readAloud });
    expect(screen.getByText(/Local browser read-aloud, not Myra/)).toBeInTheDocument();
    fireEvent.click(read);
    expect(speech.spoken()[0]).toContain(en.dashboardHome.reviewBody);
    expect(screen.getByRole('button', { name: en.guidance.stopReading })).toBeInTheDocument();
  });

  it('is not offered in the live panel’s tour', async () => {
    render(<Host />);
    await start();
    expect(screen.queryByRole('button', { name: en.guidance.readAloud })).not.toBeInTheDocument();
  });

  it('stops reading when the tour moves on or stops', async () => {
    render(<Host readAloud />);
    await start();
    fireEvent.click(screen.getByRole('button', { name: en.guidance.readAloud }));
    const before = speech.cancel.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    await screen.findByText(/Tour stop 2 of 8/);
    expect(speech.cancel.mock.calls.length).toBeGreaterThan(before);
  });
});
