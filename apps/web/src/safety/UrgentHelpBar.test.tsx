/**
 * Package A (owner approved 2026-12-07). Urgent help is on every screen without
 * starting a call; leaving quickly never claims to erase anything.
 * Numbers checked on the official pages on 2026-12-07.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import UrgentHelpBar from './UrgentHelpBar';
import { showUrgentHelp } from './urgentSignal';

let left: string[];
let signedOut: number;

const show = (signOut: () => Promise<void> = async () => void (signedOut += 1)) =>
  render(<UrgentHelpBar leave={(url) => left.push(url)} signOut={signOut} />);

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Urgent help' }));
const panel = () => screen.getByRole('region', { name: 'Urgent help' });
const links = () => within(panel()).getAllByRole('link').map((link) => link.getAttribute('href'));

beforeEach(() => {
  resetLanguageForTests();
  left = [];
  signedOut = 0;
});

afterEach(() => {
  vi.useRealTimers();
  document.body.removeAttribute('data-session-suspended');
});

describe('urgent help', () => {
  it('is one press away and starts closed', () => {
    show();

    expect(screen.getByRole('button', { name: 'Urgent help' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Leave quickly' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Urgent help' })).not.toBeInTheDocument();
  });

  it('gives the checked emergency, crisis, abuse and child-protection numbers with official pages', () => {
    show();
    open();

    expect(links()).toEqual(
      expect.arrayContaining([
        'tel:911',
        'tel:988',
        'sms:988',
        'tel:18007997233',
        'sms:88788',
        'tel:18004224453',
        'tel:18554224453',
        'tel:18006521999',
        'https://988lifeline.org/',
        'https://www.thehotline.org/',
        'https://childhelphotline.org/',
        'https://dfcs.georgia.gov/services/child-abuse-neglect',
        'https://dhhs.ne.gov/Pages/Child-Abuse.aspx',
      ]),
    );
    expect(panel()).toHaveTextContent('If someone is in danger now, call 911.');
  });

  it('is for adults, and says what leaving quickly does not do', () => {
    show();
    open();

    expect(panel()).toHaveTextContent('This service is for adults.');
    expect(panel()).toHaveTextContent(
      'It does not erase your browser history, anything saved in your account, or anything already sent.',
    );
    expect(panel()).toHaveTextContent('Calls, texts and visited pages may be visible to someone who can see your phone');
  });

  it('says the same in Spanish, with the same numbers', () => {
    show();
    act(() => setLanguage('es'));
    fireEvent.click(screen.getByRole('button', { name: 'Ayuda urgente' }));

    const region = screen.getByRole('region', { name: 'Ayuda urgente' });
    expect(region).toHaveTextContent('Si alguien corre peligro ahora, llame al 911.');
    expect(region).toHaveTextContent('No borra el historial del navegador');
    expect(region).toHaveTextContent('AYUDA');
    const hrefs = within(region).getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual(expect.arrayContaining(['tel:911', 'tel:988', 'tel:18007997233', 'tel:18006521999']));
    expect(screen.getByRole('button', { name: 'Salir rápido' })).toBeInTheDocument();
  });

  it('opens by itself when asked, with the matching help first', () => {
    show();

    act(() => showUrgentHelp('partner-abuse'));

    const headings = within(panel()).getAllByRole('heading', { level: 3 });
    expect(headings[0]).toHaveTextContent('National Domestic Violence Hotline');
  });

  it('closes with Escape and gives focus back to its button', () => {
    show();
    open();

    fireEvent.keyDown(panel(), { key: 'Escape' });

    expect(screen.queryByRole('region', { name: 'Urgent help' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Urgent help' })).toHaveFocus();
  });
});

describe('leaving quickly', () => {
  it('hides the page at once, signs out and goes to an unrelated page', async () => {
    show();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Leave quickly' }));
    });

    expect(document.body).toHaveAttribute('data-session-suspended', 'true');
    expect(signedOut).toBe(1);
    expect(left).toEqual(['https://www.weather.gov/']);
  });

  it('still leaves when signing out gets no answer', async () => {
    vi.useFakeTimers();
    show(() => new Promise<void>(() => undefined));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Leave quickly' }));
      await vi.advanceTimersByTimeAsync(1500);
    });

    expect(left).toEqual(['https://www.weather.gov/']);
  });

  it('still leaves when signing out fails', async () => {
    show(async () => {
      throw new Error('offline');
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Leave quickly' }));
    });

    expect(left).toEqual(['https://www.weather.gov/']);
  });
});
