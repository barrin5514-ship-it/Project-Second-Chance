import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LanguageSelector from './LanguageSelector';
import { LANGUAGE_STORAGE_KEY } from './languages';
import { resetLanguageForTests } from './languageStore';
import { installMemoryStorage } from './memoryStorage.testutil';
import { useI18n } from './useI18n';

function Probe(): JSX.Element {
  const { t } = useI18n();
  return <p data-testid="probe">{t.nav.signIn}</p>;
}

beforeEach(() => {
  installMemoryStorage();
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
  resetLanguageForTests();
  document.documentElement.lang = 'en';
});

afterEach(() => {
  resetLanguageForTests();
});

describe('LanguageSelector', () => {
  it('is a labelled group with visible language names and exposes the current language', () => {
    render(<LanguageSelector />);
    const group = screen.getByRole('group', { name: /language/i });
    const english = within(group).getByRole('button', { name: 'English' });
    const spanish = within(group).getByRole('button', { name: 'Español' });
    expect(english).toHaveTextContent('English');
    expect(spanish).toHaveTextContent('Español');
    expect(english).toHaveAttribute('aria-pressed', 'true');
    expect(spanish).toHaveAttribute('aria-pressed', 'false');
    // Each name is marked with its own language for correct pronunciation.
    expect(spanish).toHaveAttribute('lang', 'es');
    expect(english).toHaveAttribute('lang', 'en');
  });

  it('selects Spanish on an English browser, translates, persists and updates document lang', async () => {
    const user = userEvent.setup();
    render(
      <>
        <LanguageSelector />
        <Probe />
      </>,
    );
    expect(screen.getByTestId('probe')).toHaveTextContent('Sign In');
    await user.click(screen.getByRole('button', { name: 'Español' }));
    expect(screen.getByTestId('probe')).toHaveTextContent('Iniciar sesión');
    expect(screen.getByRole('button', { name: 'Español' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.lang).toBe('es');
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
    // The group label follows the language too.
    expect(screen.getByRole('group', { name: /idioma/i })).toBeInTheDocument();
  });

  it('is keyboard operable and keeps a stable focus order', async () => {
    const user = userEvent.setup();
    render(<LanguageSelector />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'English' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Español' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(document.documentElement.lang).toBe('es');
    // Focus stays on the control that was activated.
    expect(screen.getByRole('button', { name: 'Español' })).toHaveFocus();
    await user.tab({ shift: true });
    await user.keyboard(' ');
    expect(document.documentElement.lang).toBe('en');
  });

  it('keeps every selector instance in sync', async () => {
    const user = userEvent.setup();
    render(
      <>
        <LanguageSelector />
        <LanguageSelector />
      </>,
    );
    const [first, second] = screen.getAllByRole('group');
    await user.click(within(first!).getByRole('button', { name: 'Español' }));
    expect(within(second!).getByRole('button', { name: 'Español' })).toHaveAttribute('aria-pressed', 'true');
  });
});
