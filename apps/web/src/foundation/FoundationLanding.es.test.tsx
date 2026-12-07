/** Approved requirement: the landing page microphone button for voice help reads in Spanish. */
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FoundationLanding from './FoundationLanding';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

beforeEach(() => {
  resetLanguageForTests();
  setLanguage('es');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
});

describe('landing page voice help in Spanish', () => {
  it('names the microphone button and explains it in Spanish', () => {
    render(<FoundationLanding />);

    const trigger = screen.getByRole('button', { name: 'Abrir la ayuda de voz: controles de voz del navegador, no es Myra' });
    expect(trigger).toHaveAttribute('title', 'Ayuda de voz');
    expect(document.getElementById('landing-voice-offer')).toHaveTextContent(
      'El micrófono no se enciende hasta que pulse Empezar a escuchar.',
    );
  });
});
