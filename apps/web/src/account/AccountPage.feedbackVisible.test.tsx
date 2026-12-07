/**
 * Observed 2026-12-07: on a 900px-high window the "Too many attempts" message
 * appeared below the fold, so pressing Create account seemed to do nothing.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AccountPage from './AccountPage';
import { AccountRequestError, type AccountClient } from './accountClient';

const original = Element.prototype.scrollIntoView;
afterEach(() => {
  Element.prototype.scrollIntoView = original;
});

describe('account feedback', () => {
  it('is brought into view when a request is refused', async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    const client: AccountClient = {
      csrf: vi.fn(async () => 'csrf-1'),
      me: vi.fn(async () => null),
      register: vi.fn(async () => {
        throw new AccountRequestError(429, 'rate-limited');
      }),
      login: vi.fn(),
      logout: vi.fn(),
    };
    const user = userEvent.setup();
    render(<AccountPage client={client} />);
    await user.type(await screen.findByLabelText('Email', { selector: '#create-email' }), 'denise@example.test');
    await user.type(screen.getByLabelText('Password', { selector: '#create-password' }), 'correct horse battery staple');
    await user.click(screen.getByRole('button', { name: /^create account$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/too many attempts/i);
    expect(scrolled).toContain(alert);
  });
});
