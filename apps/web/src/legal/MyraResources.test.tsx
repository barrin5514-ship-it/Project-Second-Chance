/** Owner refinement 6 (2026-12-07): checked links, shown in the conversation. */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyraResources from './MyraResources';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import { subscribePlanRecorded } from '../saveResume/currentPlan';

let signedIn: boolean;
let saves: unknown[];

const saved = (sourceId: string) => ({
  sourceId,
  authority: 'Legal Services Corporation (federal)',
  title: 'Find LSC-funded civil legal aid',
  officialUrl: 'https://www.lsc.gov/about-lsc/what-legal-aid/i-need-legal-help',
  jurisdiction: 'US',
  origin: 'authoritative',
  synthetic: false,
});
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-PSC-Session-Ref': 'session-a' },
  });

beforeEach(() => {
  resetLanguageForTests();
  signedIn = true;
  saves = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (!signedIn) return reply(401, {});
    if (url === '/api/auth/csrf') return reply(200, { csrfToken: 'token-1' });
    if (init.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { sourceId: string };
      saves.push(body);
      return reply(201, { resource: saved(body.sourceId) });
    }
    return reply(200, { resources: [] });
  });
});
afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
  vi.unstubAllGlobals();
});

const cards = () => screen.getAllByRole('listitem');

describe('resources in Myra’s conversation', () => {
  it('explains each organisation, its limit and gives a safe link', () => {
    render(<MyraResources topic="legal-help" />);

    expect(cards()).toHaveLength(3);
    const first = within(cards()[0]!);
    expect(first.getByRole('heading', { name: 'Find LSC-funded civil legal aid' })).toBeInTheDocument();
    expect(first.getByText(/helps you find a nonprofit civil legal-aid office/i)).toBeInTheDocument();
    expect(first.getByText(/Civil legal problems such as housing/i)).toBeInTheDocument();
    expect(first.getByText(/do not handle most criminal cases/i)).toBeInTheDocument();
    const link = first.getByRole('link', { name: /open the official page/i });
    expect(link).toHaveAttribute('href', 'https://www.lsc.gov/about-lsc/what-legal-aid/i-need-legal-help');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText(/have not contacted anyone for you/i)).toBeInTheDocument();
  });

  it.each([
    ['records', /consumer\.ftc\.gov/],
    ['court', /georgiacourts\.gov/],
  ] as const)('chooses pages that fit %s', (topic, address) => {
    render(<MyraResources topic={topic} />);
    expect(screen.getAllByRole('link').some((link) => address.test(link.getAttribute('href') ?? ''))).toBe(true);
  });

  it('saves one for later and updates progress', async () => {
    const progressed = vi.fn();
    const stop = subscribePlanRecorded(progressed);
    render(<MyraResources topic="legal-help" />);

    await userEvent.click(await screen.findByRole('button', { name: 'Save: Find LSC-funded civil legal aid' }));

    expect(await screen.findByText('Saved to your account')).toBeInTheDocument();
    expect(saves).toEqual([{ sourceId: 'dir-lsc' }]);
    await waitFor(() => expect(progressed).toHaveBeenCalled());
    stop();
  });

  it('keeps the links when signed out and says how to save', async () => {
    signedIn = false;
    render(<MyraResources topic="legal-help" />);

    expect(await screen.findByRole('link', { name: /sign in to save/i })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('button', { name: /^Save:/ })).not.toBeInTheDocument();
    expect(cards()).toHaveLength(3);
  });

  it('reads in Spanish', () => {
    setLanguage('es');
    render(<MyraResources topic="legal-help" />);
    expect(screen.getByText(/no he contactado a nadie por usted/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /abrir la página oficial/i })).toHaveLength(3);
  });
});

/** Package B (owner approved 2026-12-07): the legal topics in conversation. */
describe('topic referrals in the conversation', () => {
  it('gives the honest note, the official pages and legal aid', () => {
    render(<MyraResources topic="child-support" />);

    expect(screen.getByText(/I can’t work out an amount or what you owe/)).toBeInTheDocument();
    // The notes below the cards are a list too; only the cards carry a heading each.
    const names = cards().flatMap((card) => within(card).queryByRole('heading')?.textContent ?? []);
    expect(names).toEqual([
      'Georgia Child Support Services',
      'Nebraska Child Support',
      'Nebraska Courts: families and children',
      'LawHelp.org',
      'Find LSC-funded civil legal aid',
    ]);
  });

  it('sends anything else to legal aid directories', () => {
    render(<MyraResources topic="other" />);

    expect(screen.getByText(/I can’t explain this yet/)).toBeInTheDocument();
    expect(cards()).toHaveLength(3);
  });

  it('saves a topic page to the account by its id', async () => {
    const user = userEvent.setup();
    render(<MyraResources topic="debt" />);

    await user.click(await screen.findByRole('button', { name: 'Save: Wage garnishment: federal limits' }));

    await waitFor(() => expect(saves).toEqual([{ sourceId: 'ref-dol-garnishment' }]));
  });

  it('speaks Spanish', () => {
    setLanguage('es');
    render(<MyraResources topic="court-papers" />);

    expect(screen.getByText(/No puedo calcular su plazo/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tribunales de Georgia: recursos de autoayuda' })).toBeInTheDocument();
  });
});

/** Package C (owner approved 2026-12-07): child support detail beside the referrals. */
describe('child support detail in the conversation', () => {
  it('adds what the official pages say, only for child support', () => {
    const { unmount } = render(<MyraResources topic="child-support" />);
    expect(screen.getByRole('heading', { name: 'What the official pages say' })).toBeInTheDocument();
    expect(screen.getByText(/A review does not change support that is already past due/)).toBeInTheDocument();
    unmount();

    render(<MyraResources topic="custody" />);
    expect(screen.queryByRole('heading', { name: 'What the official pages say' })).not.toBeInTheDocument();
  });
});
