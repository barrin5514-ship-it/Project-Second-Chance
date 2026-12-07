/** Approved requirement: voice help and dictated answers work in Spanish. */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VoiceAnswerButton from './VoiceAnswerButton';
import VoiceControl from './VoiceControl';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';

let last: FakeRecognition | null = null;

class FakeRecognition {
  continuous = false;
  interimResults = false;
  lang = '';
  onstart: (() => void) | null = null;
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn(() => this.onstart?.());
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn();
  constructor() {
    last = this;
  }
}

beforeEach(() => {
  last = null;
  resetLanguageForTests();
  setLanguage('es');
  Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: FakeRecognition });
});

afterEach(() => {
  Reflect.deleteProperty(window, 'SpeechRecognition');
  setLanguage('en');
  resetLanguageForTests();
});

describe('voice help in Spanish', () => {
  it('shows Spanish controls, listens in Spanish and answers a spoken refusal in Spanish', async () => {
    const user = userEvent.setup();
    render(<VoiceControl />);

    expect(screen.getByRole('heading', { name: 'Ayuda de voz' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Empezar a escuchar' }));
    expect(last?.lang).toBe('es-US');
    expect(screen.getByRole('button', { name: 'Dejar de escuchar' })).toBeInTheDocument();

    act(() => {
      last?.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'borra mi documento' }, length: 1 }] });
    });
    expect(screen.getByText(/no puedo borrar, enviar, presentar, pagar/i)).toBeInTheDocument();
  });

  it('dictates one answer in Spanish', async () => {
    const user = userEvent.setup();
    const onText = vi.fn();
    render(<VoiceAnswerButton label="Fecha indicada" onText={onText} />);

    await user.click(screen.getByRole('button', { name: 'Decir esta respuesta' }));

    expect(last?.lang).toBe('es-US');
    expect(screen.getByRole('button', { name: 'Dejar de escuchar' })).toBeInTheDocument();
    expect(screen.getByText(/No diga contraseñas/)).toBeInTheDocument();
  });
});
