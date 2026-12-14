/**
 * E1-S3 initial multilingual layer: the selected language drives navigation,
 * essential instructions, page guidance, companion and consent labels, the
 * legal disclaimer and the account-deletion confirmation. English stays the
 * default, and the live avatar voice is never claimed to be Spanish.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@anam-ai/js-sdk', () => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('../myra/anamClient', () => ({ requestAnamToken: vi.fn(), reportAnamAttempt: vi.fn(async () => true) }));

import FoundationLanding from '../foundation/FoundationLanding';
import DashboardApp from '../dashboard/DashboardApp';
import { createSyntheticExtractionClient } from '../dashboard/extractionClient';
import PageGuidance from '../myra/PageGuidance';
import AnamMyraPanel from '../myra/AnamMyraPanel';
import MyraCompanionHost from '../myra/MyraCompanionHost';
import AccountDeletionSection from '../account/AccountDeletionSection';
import type { AccountDeletionClient } from '../account/accountDeletionClient';
import LegalPage from '../legal/LegalPage';
import AppShell from '../shell/AppShell';
import { resetBrowserSpeechStateForTests, speakInBrowser } from '../voice/browserSpeech';
import { installFakeSpeech } from '../voice/fakeSpeech.testutil';
import LanguageSelector from './LanguageSelector';
import { LANGUAGE_STORAGE_KEY, type Language } from './languages';
import { resetLanguageForTests } from './languageStore';
import { installMemoryStorage } from './memoryStorage.testutil';
import { en } from './messages/en';
import { es } from './messages/es';
import { useI18n } from './useI18n';

const here = dirname(fileURLToPath(import.meta.url));
const health = vi.fn(async () => ({ status: 'ok', mode: 'fictional-demo' }) as never);

function useLanguage(language: Language | null): void {
  installMemoryStorage();
  if (language !== null) window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  resetLanguageForTests();
}

beforeEach(() => {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
  useLanguage(null);
  resetBrowserSpeechStateForTests();
});

afterEach(() => {
  resetLanguageForTests();
  window.history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('landing page', () => {
  it('stays English by default with no translation notes', () => {
    render(<FoundationLanding loadHealth={health} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Navigate life’s next steps with clarity and support.');
    expect(screen.getByRole('link', { name: /Get Started/ })).toBeInTheDocument();
    expect(screen.getByText(en.landing.fictionalDisclosure)).toBeInTheDocument();
    expect(screen.queryByText(es.landing.introLanguageNote)).not.toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });

  it('renders navigation, essential instructions, the fictional-data disclosure and the disclaimer in Spanish', () => {
    useLanguage('es');
    render(<FoundationLanding loadHealth={health} />);
    const primary = screen.getByRole('navigation', { name: es.nav.primary });
    expect(within(primary).getByRole('link', { name: 'Acerca de' })).toHaveAttribute('href', '/legal');
    expect(within(primary).getByRole('link', { name: 'Privacidad' })).toHaveAttribute('href', '/dashboard/privacy');
    expect(within(primary).getByRole('link', { name: 'Iniciar sesión' })).toHaveAttribute('href', '/account?next=dashboard');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(es.landing.heading);
    expect(screen.getByRole('link', { name: /Comenzar/ })).toHaveAttribute('href', '/account?next=dashboard');
    expect(screen.getByRole('button', { name: es.landing.playIntroAria })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: es.landing.playbackControls })).toBeInTheDocument();
    expect(screen.getByText(es.landing.fictionalDisclosure)).toBeInTheDocument();
    expect(screen.getByText(es.landing.legalDisclaimer)).toBeInTheDocument();
    // The prerecorded English introduction is not passed off as Spanish.
    expect(screen.getByText(es.landing.introLanguageNote)).toBeInTheDocument();
    expect(screen.getByLabelText('Myra introduction transcript')).toHaveAttribute('lang', 'en');
    expect(document.documentElement.lang).toBe('es');
  });

  it('offers the language selector in the header, after the skip link', async () => {
    const user = userEvent.setup();
    render(<FoundationLanding loadHealth={health} />);
    const header = screen.getByRole('banner');
    const group = within(header).getByRole('group', { name: 'Language' });
    await user.click(within(group).getByRole('button', { name: 'Español' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(es.landing.heading);
    expect(screen.getByRole('link', { name: es.nav.skipToMain })).toBeInTheDocument();
  });
});

describe('dashboard navigation', () => {
  it('translates the main navigation and page title and has a selector in the top bar', () => {
    useLanguage('es');
    render(<DashboardApp client={createSyntheticExtractionClient()} initialView="privacy" />);
    const nav = screen.getByRole('navigation', { name: es.dashboard.mainNav });
    expect(within(nav).getByRole('link', { name: 'Asistencia con documentos' })).toHaveAttribute('href', '/dashboard/employment-notice');
    expect(within(nav).getByRole('link', { name: 'Privacidad y seguridad' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 1, name: es.dashboard.titles.privacy })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('group', { name: 'Idioma' })).toBeInTheDocument();
  });
});

describe('Myra page guidance', () => {
  it('shows the compact legal page guide entry, then the title and steps in Spanish', async () => {
    useLanguage('es');
    window.history.replaceState(null, '', '/legal');
    const user = userEvent.setup();
    render(<PageGuidance />);
    expect(screen.getByText(es.guidance.available)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: es.guidance.guides.legal.link })).toHaveAttribute('href', '/dashboard/legal-support');
    await user.click(screen.getByRole('button', { name: es.guidance.guideMe }));
    expect(screen.getByRole('heading', { name: es.guidance.guides.legal.title })).toBeInTheDocument();
    expect(screen.getByText(es.guidance.guides.legal.intro)).toBeInTheDocument();
    expect(screen.getByText('Paso 1 de 5 · Guía de texto local')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.guidance.next })).toBeInTheDocument();
  });

  it('reads the Spanish guide aloud with a Spanish browser voice', async () => {
    useLanguage('es');
    window.history.replaceState(null, '', '/account');
    const speech = installFakeSpeech();
    const spanishVoice = { lang: 'es-MX', name: 'Spanish (Mexico)' };
    Object.assign(window.speechSynthesis, {
      getVoices: () => [{ lang: 'en-US', name: 'English (US)' }, spanishVoice],
    });
    try {
      const user = userEvent.setup();
      render(<PageGuidance />);
      await user.click(screen.getByRole('button', { name: es.guidance.guideMe }));
      await user.click(screen.getByRole('button', { name: es.guidance.readAloud }));
      const utterance = speech.speak.mock.calls.at(-1)?.[0] as { text: string; lang: string; voice: unknown };
      expect(utterance.text).toContain(es.guidance.guides.account.intro);
      expect(utterance.lang).toBe('es-US');
      expect(utterance.voice).toBe(spanishVoice);
    } finally {
      speech.uninstall();
    }
  });
});

describe('browser read-aloud voice', () => {
  it('uses the English voice tag by default and leaves the voice unset when none matches', () => {
    const speech = installFakeSpeech();
    try {
      const utterance = speakInBrowser('Hello') as unknown as { lang: string; voice?: unknown };
      expect(utterance.lang).toBe('en-US');
      expect(utterance.voice ?? null).toBeNull();
    } finally {
      speech.uninstall();
    }
  });
});

describe('live Myra panel', () => {
  it('translates consent and start labels and keeps the consent gate', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    render(<AnamMyraPanel />);
    const start = screen.getByRole('button', { name: es.live.start });
    expect(start).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Acepto una videollamada en vivo/ }));
    expect(start).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent(es.live.statusIdle);
  });

  it('says truthfully that the live avatar voice is English when Spanish is selected', () => {
    useLanguage('es');
    render(<AnamMyraPanel />);
    const note = screen.getByText(es.live.voiceLanguageNote);
    expect(note).toHaveTextContent(/inglés/);
    expect(note.textContent).not.toMatch(/voz en español/i);
  });

  it('shows no voice-language note in English', () => {
    render(<AnamMyraPanel />);
    expect(screen.getByRole('button', { name: 'Start conversation' })).toBeDisabled();
    expect(screen.queryByText(es.live.voiceLanguageNote)).not.toBeInTheDocument();
  });
});

describe('Myra companion', () => {
  it('translates its controls without a duplicate language selector inside the panel', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    render(<MyraCompanionHost />);
    expect(screen.getByRole('heading', { name: es.companion.title })).toBeInTheDocument();
    expect(screen.getByText(es.companion.notConnected)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: es.companion.ask }));
    const companion = screen.getByRole('complementary', { name: es.companion.title });
    // W12(a): the header owns the language choice; the companion does not repeat it.
    expect(within(companion).queryByRole('group', { name: 'Idioma' })).not.toBeInTheDocument();
    expect(within(companion).getByRole('button', { name: es.live.start })).toBeInTheDocument();
    expect(within(companion).getByRole('button', { name: es.live.typeInstead })).toBeInTheDocument();
    expect(
      within(companion).getByRole('button', { name: new RegExp(es.companion.precallVoiceHelp, 'i') }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');
  });
});

describe('account deletion confirmation', () => {
  function client(): AccountDeletionClient {
    return {
      reauthenticate: vi.fn(async () => undefined),
      requestDeletion: vi.fn(async () => {
        throw new Error('not used');
      }),
    } as unknown as AccountDeletionClient;
  }

  it('states the consequences and labels in Spanish and still requires the word DELETE', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    const deletion = client();
    render(<AccountDeletionSection client={deletion} csrfToken="csrf" onRequested={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: es.deletion.start }));
    const dialog = screen.getByRole('dialog', { name: es.deletion.dialogTitle });
    for (const sentence of es.deletion.consequences) expect(within(dialog).getByText(sentence)).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText(es.deletion.passwordLabel), 'pw');
    await user.type(within(dialog).getByLabelText(es.deletion.confirmLabel), 'ELIMINAR');
    await user.click(within(dialog).getByRole('checkbox', { name: es.deletion.acknowledge }));
    await user.click(within(dialog).getByRole('button', { name: es.deletion.confirm }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(es.deletion.errorConfirm);
    expect(deletion.reauthenticate).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: es.deletion.cancel })).toBeInTheDocument();
  });
});

describe('legal information page', () => {
  const HEADERS = { 'Content-Type': 'application/json', 'x-psc-session-ref': 'test-session-reference-user-1' };

  function legalBody(extra: Record<string, unknown> = {}) {
    return {
      status: 'ok',
      reason: null,
      syntheticOnly: true,
      syntheticOrigin: 'synthetic-fixture',
      claimSupport: 'not-evaluated',
      disclaimer: 'Synthetic demonstration only. Legal information, not legal advice.',
      query: 'notice',
      jurisdiction: 'GA',
      asOf: '2026-11-28',
      uncertainty: [],
      matches: [
        {
          citationId: 'cit_syn-v1_0_33',
          sourceId: 'syn',
          sourceVersionId: 'syn-v1',
          authority: 'Synthetic Georgia Authority',
          title: 'Synthetic notice title',
          officialUrl: 'https://example.invalid/synthetic',
          officialUrlTrusted: false,
          jurisdiction: 'GA',
          versionLabel: 'synthetic-v1',
          effectiveFrom: '2026-01-01',
          effectiveTo: null,
          excerpt: 'Synthetic excerpt about a notice.',
          passageStart: 0,
          passageEnd: 33,
          synthetic: true,
        },
      ],
      ...extra,
    };
  }

  function serve(legal: unknown) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return new Response(JSON.stringify({ user: { id: 'user-1' } }), { status: 200, headers: HEADERS });
      }
      if (url.endsWith('/api/auth/csrf')) {
        return new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200, headers: HEADERS });
      }
      if (url.includes('/api/legal/retrieve')) {
        return new Response(JSON.stringify(legal), { status: 200, headers: HEADERS });
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  function retrievalUrl(fetchMock: ReturnType<typeof serve>): string {
    return String(fetchMock.mock.calls.map((call) => String(call[0])).find((url) => url.includes('/api/legal/retrieve')));
  }

  async function search(): Promise<void> {
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox'), 'notice');
    await user.click(screen.getByRole('button', { name: /sample sources|fuentes de ejemplo/i }));
  }

  it('shows the disclaimer in Spanish, sends lang=es and renders the server summary', async () => {
    useLanguage('es');
    const fetchMock = serve(legalBody({ summary: 'Resumen sintético en español.' }));
    render(<LegalPage />);
    expect(screen.getByRole('heading', { level: 1, name: es.legal.heading })).toBeInTheDocument();
    expect(screen.getByText(es.legal.disclaimer)).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('group', { name: 'Idioma' })).toBeInTheDocument();
    await search();
    const summary = await screen.findByText('Resumen sintético en español.');
    expect(summary).toHaveAttribute('lang', 'es');
    expect(screen.getByRole('heading', { name: es.legal.summaryHeading })).toBeInTheDocument();
    expect(new URL(retrievalUrl(fetchMock), 'http://localhost').searchParams.get('lang')).toBe('es');
    // Source passages are not translated or invented; they keep their language.
    expect(screen.getByText('Synthetic excerpt about a notice.').closest('[lang]')).toHaveAttribute('lang', 'en');
  });

  it('falls back truthfully when no Spanish summary is returned', async () => {
    useLanguage('es');
    serve(legalBody());
    render(<LegalPage />);
    await search();
    expect(await screen.findByText(es.legal.summaryUnavailable)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: es.legal.summaryHeading })).not.toBeInTheDocument();
  });

  it('keeps the English request unchanged and shows an English summary when provided', async () => {
    const fetchMock = serve(legalBody({ summary: 'A plain synthetic summary.' }));
    render(<LegalPage />);
    expect(screen.getByText(en.legal.disclaimer)).toBeInTheDocument();
    await search();
    expect(await screen.findByText('A plain synthetic summary.')).toHaveAttribute('lang', 'en');
    expect(retrievalUrl(fetchMock)).toMatch(/\/api\/legal\/retrieve$/);
  });
});

describe('persistence across client-side navigation', () => {
  function Page({ name }: { name: string }): JSX.Element {
    const { t } = useI18n();
    return (
      <main>
        <h1>{name}</h1>
        <LanguageSelector />
        <p data-testid="sign-in">{t.nav.signIn}</p>
        <a href="/legal">next page</a>
      </main>
    );
  }

  it('keeps the selected language after an in-document page change', async () => {
    window.history.replaceState(null, '', '/');
    const user = userEvent.setup();
    render(<AppShell renderPage={(route) => <Page name={route.key} />} />);
    await user.click(screen.getAllByRole('button', { name: 'Español' })[0]!);
    await user.click(screen.getByRole('link', { name: 'next page' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'legal' })).toBeInTheDocument());
    expect(screen.getByTestId('sign-in')).toHaveTextContent('Iniciar sesión');
    expect(document.documentElement.lang).toBe('es');
    // A reload restores the stored choice.
    act(() => resetLanguageForTests());
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
  });
});

describe('Spanish layout at 375x667', () => {
  function strings(value: unknown): string[] {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(strings);
    if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(strings);
    return [];
  }

  it('has a Spanish string for every English key, empty only for English-only notes', () => {
    const keysOf = (value: unknown, prefix = ''): string[] =>
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.entries(value).flatMap(([key, child]) => keysOf(child, `${prefix}${key}.`))
        : [prefix];
    expect(keysOf(es)).toEqual(keysOf(en));
    const emptySpanish = keysOf(es).filter((key) => {
      const leaf = key.slice(0, -1).split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], es);
      return leaf === '';
    });
    expect(emptySpanish).toEqual(['guidance.guides.account.link.', 'guidance.guides.general.link.']);
  });

  it('contains no unbreakable run long enough to force horizontal scrolling', () => {
    // ~18 characters is the widest unbreakable run that fits a 375px column at the
    // approved type scale; every Spanish word must wrap within it.
    const longest = strings(es)
      .flatMap((text) => text.split(/\s+/))
      .filter((word) => word.length > 18);
    expect(longest).toEqual([]);
  });

  it('styles the selector to wrap and stay inside narrow headers', () => {
    const css = readFileSync(resolve(here, 'languageSelector.css'), 'utf8');
    expect(css).toMatch(/\.psc-language\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.psc-language\s*\{[^}]*max-width:\s*100%/);
    expect(css).toMatch(/:lang\(es\)[^{]*\{[^}]*overflow-wrap:\s*break-word/);
  });
});
