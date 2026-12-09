/**
 * Myra's written guide as a driver for the same assisted actions and tour, with
 * no Anam client, no microphone and no network. This is also the presentation
 * fallback, so every test here runs with the provider SDK and fetch trapped.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({ createClient: vi.fn(() => ({})) }));
vi.mock('@anam-ai/js-sdk', () => ({ createClient: sdk.createClient, AnamEvent: {} }));

import { setAppNavigator } from '../../shell/appNavigation';
import { subscribeUrgentHelp } from '../../safety/urgentSignal';
import { announceSessionChange } from '../../session/sessionSignal';
import { resetBrowserSpeechStateForTests } from '../../voice/browserSpeech';
import { installFakeSpeech, type FakeSpeech } from '../../voice/fakeSpeech.testutil';
import { resetLanguageForTests, setLanguage } from '../../i18n/languageStore';
import { en } from '../../i18n/messages/en';
import { es } from '../../i18n/messages/es';
import { LIVE_SECTIONS } from '../liveJourneyActions';
import LocalGuideDriver from './LocalGuideDriver';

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
let removeNavigator: () => void;
let fetchSpy: ReturnType<typeof vi.fn>;
let getUserMedia: ReturnType<typeof vi.fn>;
let urgentSeen: unknown[];
let stopUrgent: () => void;

function showSection(key: string): void {
  window.history.pushState(null, '', LIVE_SECTIONS[key]!.path);
  page.innerHTML = `<h1>${LIVE_SECTIONS[key]!.label}</h1>${CONTROLS[key]}`;
}

beforeEach(() => {
  sdk.createClient.mockClear();
  resetBrowserSpeechStateForTests();
  fetchSpy = vi.fn(async () => {
    throw new Error('no network is allowed here');
  });
  vi.stubGlobal('fetch', fetchSpy);
  getUserMedia = vi.fn(async () => {
    throw new Error('no microphone is allowed here');
  });
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  urgentSeen = [];
  stopUrgent = subscribeUrgentHelp((concern) => urgentSeen.push(concern));
  page = document.createElement('main');
  document.body.appendChild(page);
  showSection('dashboard');
  removeNavigator = setAppNavigator((path) => {
    const key = Object.keys(LIVE_SECTIONS).find((name) => LIVE_SECTIONS[name]!.path === path)!;
    showSection(key);
    return true;
  });
});

afterEach(() => {
  stopUrgent();
  removeNavigator();
  page.remove();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'mediaDevices');
  act(() => {
    setLanguage('en');
    resetLanguageForTests();
  });
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
});

const allow = () => fireEvent.click(screen.getByRole('switch', { name: en.tour.local.allowLabel }));
const ask = (text: string) => {
  fireEvent.change(screen.getByLabelText(en.tour.local.askLabel), { target: { value: text } });
  fireEvent.submit(screen.getByLabelText(en.tour.local.askLabel).closest('form')!);
};
const guideStatus = () => screen.getByRole('status', { name: en.tour.local.status });
const tourStatus = () => screen.getByRole('group', { name: en.tour.controlsLabel }).closest('section')!.querySelector('.tour-progress')!;
const outlined = () => page.querySelector('[data-myra-pointing]');

describe('the written guide that shows you around', () => {
  it('introduces itself as local, with no video, microphone or provider minutes, and starts with permission off', () => {
    render(<LocalGuideDriver />);
    expect(screen.getByRole('heading', { name: en.tour.local.heading })).toBeInTheDocument();
    expect(screen.getByText(en.tour.local.note)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: en.tour.local.allowLabel })).not.toBeChecked();
    expect(screen.getByText(en.tour.local.allowOffNote)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.tour.local.showAround })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.tour.local.legalHelp })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.tour.demo })).toBeInTheDocument();
  });

  it('will not show you around until you turn on “Let the guide show me around”, and opens nothing', async () => {
    render(<LocalGuideDriver />);
    fireEvent.click(screen.getByRole('button', { name: en.tour.local.showAround }));
    expect(guideStatus()).toHaveTextContent(en.tour.local.allowFirst);
    expect(window.location.pathname).toBe('/dashboard');
    expect(outlined()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en.tour.demo }));
    expect(guideStatus()).toHaveTextContent(en.tour.local.allowFirst);
  });

  it('shows you around once allowed: the page opens, the control is outlined and the stop is written out', async () => {
    render(<LocalGuideDriver />);
    allow();
    expect(screen.getByText(en.tour.local.allowOnNote)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.local.showAround }));
    });
    expect(tourStatus()).toHaveTextContent('Tour stop 1 of 8: Welcome');
    expect(outlined()).toHaveAttribute('data-myra-control', 'home.task-cards');
    expect(screen.getByText(en.dashboardHome.reviewBody)).toBeVisible();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    });
    expect(tourStatus()).toHaveTextContent('Tour stop 2 of 8: Document review');
    expect(window.location.pathname).toBe('/dashboard/review');
  });

  it('understands a typed “show me around” and a typed “stop the tour”', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('Show me around'));
    expect(tourStatus()).toHaveTextContent('Tour stop 1 of 8');
    await act(async () => ask('next'));
    expect(tourStatus()).toHaveTextContent('Tour stop 2 of 8');
    await act(async () => ask('stop the tour'));
    expect(tourStatus()).toHaveTextContent(en.tour.ended.stopped);
    expect(outlined()).toBeNull();
  });

  it('runs the guided demo from the written guide and moves on by itself at its hints', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<LocalGuideDriver />);
    allow();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.demo }));
    });
    expect(tourStatus()).toHaveTextContent('Tour stop 1 of 7');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50_000);
    });
    expect(tourStatus()).toHaveTextContent('Tour stop 3 of 7: Document review');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(190_000);
    });
    expect(tourStatus()).toHaveTextContent(en.tour.ended.completed);
  });
});

describe('opening a page by asking for it', () => {
  it('opens it with no card once allowed, and says so in text', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('Take me to legal help'));
    expect(window.location.pathname).toBe('/dashboard/legal-support');
    expect(guideStatus()).toHaveTextContent('Opened Legal Support Center.');
    expect(screen.queryByRole('group', { name: en.tour.local.confirmHeading })).not.toBeInTheDocument();
  });

  it('asks first when not allowed: nothing opens until the person confirms', async () => {
    render(<LocalGuideDriver />);
    await act(async () => ask('take me to my action plan'));
    expect(window.location.pathname).toBe('/dashboard');
    const card = screen.getByRole('group', { name: en.tour.local.confirmHeading });
    expect(card).toHaveTextContent('Open Your action plan?');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.local.confirm }));
    });
    expect(window.location.pathname).toBe('/dashboard/action-plan');
    expect(screen.queryByRole('group', { name: en.tour.local.confirmHeading })).not.toBeInTheDocument();
    expect(guideStatus()).toHaveTextContent('Opened Your action plan.');
  });

  it('can be cancelled, and then nothing opens', async () => {
    render(<LocalGuideDriver />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.local.legalHelp }));
    });
    fireEvent.click(screen.getByRole('button', { name: en.tour.local.cancel }));
    expect(window.location.pathname).toBe('/dashboard');
    expect(guideStatus()).toHaveTextContent(en.tour.local.declined);
  });

  it('asking for a page while a tour is running ends the tour first, then opens that page', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('show me around'));
    await act(async () => ask('take me to privacy'));
    expect(tourStatus()).toHaveTextContent(en.tour.ended.stopped);
    expect(window.location.pathname).toBe('/dashboard/privacy');
    expect(guideStatus()).toHaveTextContent('Opened Privacy and your data.');
  });

  it('the Take me to Legal Help button opens it directly once allowed', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.local.legalHelp }));
    });
    expect(window.location.pathname).toBe('/dashboard/legal-support');
  });

  it('says plainly what it can do when it does not understand, and opens nothing', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('please book me a flight'));
    expect(guideStatus()).toHaveTextContent(en.tour.local.notUnderstood);
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('says it could not confirm a page that did not open, and changes nothing', async () => {
    removeNavigator();
    removeNavigator = setAppNavigator(() => true); // accepts it, but the page never changes
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<LocalGuideDriver />);
    allow();
    await act(async () => {
      ask('take me to privacy');
      await vi.advanceTimersByTimeAsync(6_000);
    });
    expect(guideStatus()).toHaveTextContent(en.tour.local.failed);
    expect(guideStatus()).not.toHaveTextContent('Opened');
  });
});

describe('it never needs the provider, the microphone or the network', () => {
  it('makes no network request, creates no Anam client and asks for no microphone through a whole session', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<LocalGuideDriver />);
    allow();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.local.showAround }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.next }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.stop }));
    });
    await act(async () => ask('take me to privacy'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.tour.demo }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300_000);
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(sdk.createClient).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});

describe('safety', () => {
  it('urgent words typed here open urgent help, are not acted on, and end the tour and the permission', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('Show me around'));
    await act(async () => ask('I want to kill myself'));
    expect(urgentSeen).toHaveLength(1);
    expect(guideStatus()).toHaveTextContent(en.myraPage.urgent);
    expect(tourStatus()).toHaveTextContent(en.tour.ended.urgent);
    expect(screen.getByRole('switch', { name: en.tour.local.allowLabel })).not.toBeChecked();
    expect(outlined()).toBeNull();
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('an urgent phrase is never treated as a request for a page', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('my husband hits me, take me to legal help'));
    expect(urgentSeen).toHaveLength(1);
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('turning the permission off ends the tour at once', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('show me around'));
    allow();
    expect(tourStatus()).toHaveTextContent(en.tour.ended.guidanceOff);
    expect(outlined()).toBeNull();
  });

  it('a sign-in change ends the tour and turns the permission off', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('show me around'));
    await act(async () => announceSessionChange());
    expect(screen.getByRole('switch', { name: en.tour.local.allowLabel })).not.toBeChecked();
    expect(outlined()).toBeNull();
  });

  it('Escape ends the tour', async () => {
    render(<LocalGuideDriver />);
    allow();
    await act(async () => ask('show me around'));
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'Escape' });
    });
    expect(tourStatus()).toHaveTextContent(en.tour.ended.stopped);
  });

  it('forgets a waiting question when urgent help opens', async () => {
    render(<LocalGuideDriver />);
    await act(async () => ask('take me to privacy'));
    expect(screen.getByRole('group', { name: en.tour.local.confirmHeading })).toBeInTheDocument();
    await act(async () => ask('I want to kill myself'));
    expect(screen.queryByRole('group', { name: en.tour.local.confirmHeading })).not.toBeInTheDocument();
  });

  it('ends a running tour when the guide is minimised out of sight, so nothing carries on unseen', async () => {
    const view = render(<LocalGuideDriver visible />);
    allow();
    await act(async () => ask('show me around'));
    expect(tourStatus()).toHaveTextContent('Tour stop 1 of 8');
    view.rerender(<LocalGuideDriver visible={false} />);
    expect(tourStatus()).toHaveTextContent(en.tour.ended.stopped);
    expect(outlined()).toBeNull();
  });

  it('reports when a tour is running, so the companion can stay open across page changes', async () => {
    const seen: boolean[] = [];
    render(<LocalGuideDriver onRunningChange={(running) => seen.push(running)} />);
    allow();
    await act(async () => ask('show me around'));
    await act(async () => ask('stop the tour'));
    expect(seen).toContain(true);
    expect(seen.at(-1)).toBe(false);
  });
});

describe('language and the browser voice', () => {
  it('speaks Spanish: heading, switch, tour text, and the confirmation', async () => {
    act(() => setLanguage('es'));
    render(<LocalGuideDriver />);
    expect(screen.getByRole('heading', { name: es.tour.local.heading })).toBeInTheDocument();
    await act(async () => {
      fireEvent.change(screen.getByLabelText(es.tour.local.askLabel), { target: { value: 'llévame a ayuda legal' } });
      fireEvent.submit(screen.getByLabelText(es.tour.local.askLabel).closest('form')!);
    });
    expect(screen.getByRole('group', { name: es.tour.local.confirmHeading })).toHaveTextContent('¿Abrir');
    fireEvent.click(screen.getByRole('switch', { name: es.tour.local.allowLabel }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: es.tour.local.showAround }));
    });
    expect(screen.getByText(es.dashboardHome.reviewBody)).toBeVisible();
  });

  describe('read-aloud', () => {
    let speech: FakeSpeech;
    beforeEach(() => {
      resetBrowserSpeechStateForTests();
      speech = installFakeSpeech();
    });
    afterEach(() => speech.uninstall());

    it('is the browser voice, labelled as not Myra, and never starts by itself', async () => {
      render(<LocalGuideDriver />);
      allow();
      await act(async () => ask('show me around'));
      expect(speech.speak).not.toHaveBeenCalled();
      expect(screen.getByText(/Local browser read-aloud, not Myra/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: en.guidance.readAloud }));
      expect(speech.spoken()[0]).toContain(en.dashboardHome.reviewBody);
    });
  });
});
