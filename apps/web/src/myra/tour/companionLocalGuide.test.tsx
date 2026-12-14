/** The written guide's tour is offered inside Myra's companion, without contacting the avatar service. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyraCompanionHost from '../MyraCompanionHost';
import { resetLanguageForTests, setLanguage } from '../../i18n/languageStore';
import { en } from '../../i18n/messages/en';

const requests: string[] = [];

beforeEach(() => {
  resetLanguageForTests();
  requests.length = 0;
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
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return new Response('{}', { status: 401 });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

describe('the written guide inside the companion', () => {
  it('offers the guided tour and demo once Myra is opened, off by default, with no avatar request', async () => {
    render(<MyraCompanionHost />);
    await userEvent.click(screen.getByRole('button', { name: 'Ask Myra' }));
    // W12: the written guide opens from Type instead, not as a default stack.
    await userEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    expect(screen.getByRole('heading', { name: en.tour.local.heading })).toBeVisible();
    expect(screen.getByRole('switch', { name: en.tour.local.allowLabel })).not.toBeChecked();
    expect(screen.getByRole('button', { name: en.tour.local.showAround })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.tour.demo })).toBeInTheDocument();
    expect(requests.filter((url) => /\/api\/(anam|avatar)/.test(url))).toEqual([]);
  });
});
