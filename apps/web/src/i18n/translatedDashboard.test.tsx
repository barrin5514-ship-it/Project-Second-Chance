/**
 * E1-S3 i18n, dashboard gap (Codex finding on 24f4fd7): with Spanish selected,
 * /dashboard must not show English guidance choices or fictional-case controls
 * inside a lang="es" page. Fictional fixture content that stays English is
 * tagged lang="en" so screen readers pronounce it as English.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@anam-ai/js-sdk', () => ({ createClient: vi.fn(), AnamEvent: {} }));
vi.mock('../myra/anamClient', () => ({ requestAnamToken: vi.fn(), reportAnamAttempt: vi.fn(async () => true) }));

import DashboardApp from '../dashboard/DashboardApp';
import { createSyntheticExtractionClient } from '../dashboard/extractionClient';
import { LANGUAGE_STORAGE_KEY, type Language } from './languages';
import { resetLanguageForTests } from './languageStore';
import { installMemoryStorage } from './memoryStorage.testutil';

function useLanguage(language: Language | null): void {
  installMemoryStorage();
  if (language !== null) window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  resetLanguageForTests();
}

/** ~18 characters is the widest unbreakable run that fits a 375px column. */
function longRuns(container: HTMLElement): string[] {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const runs: string[] = [];
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    runs.push(...(node.textContent ?? '').split(/\s+/).filter((word) => word.length > 18));
  }
  return runs;
}

function renderHome() {
  return render(<DashboardApp client={createSyntheticExtractionClient()} initialView="home" />);
}

beforeEach(() => {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('en-US');
  useLanguage(null);
});

afterEach(() => {
  resetLanguageForTests();
  window.history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});

describe('dashboard guidance choice', () => {
  it('asks the onboarding question and offers both choices in Spanish', () => {
    useLanguage('es');
    renderHome();
    const choice = screen.getByRole('region', { name: '¿Quiere que le guíe en esto o prefiere hacerlo por su cuenta?' });
    expect(within(choice).getByText('Usted elige')).toBeInTheDocument();
    expect(within(choice).getByRole('button', { name: 'Guíeme paso a paso' })).toBeEnabled();
    expect(within(choice).getByRole('button', { name: 'Exploraré por mi cuenta' })).toBeEnabled();
    expect(screen.queryByText('Guide me step by step')).not.toBeInTheDocument();
    expect(screen.queryByText(/Would you like me to guide you/)).not.toBeInTheDocument();
  });

  it('walks the guided steps in Spanish, keeping keyboard-operable buttons', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    renderHome();
    await user.click(screen.getByRole('button', { name: 'Guíeme paso a paso' }));
    const panel = screen.getByRole('region', { name: 'Comience con el aviso ficticio' });
    expect(within(panel).getByText('Paso 1 de 5 · Guía de texto')).toBeInTheDocument();
    expect(within(panel).getByText('Ayuda guiada')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Abrir la revisión de documentos' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Explorar por mi cuenta' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Paso anterior' })).toBeDisabled();
    expect(within(panel).getByText('Todavía no está en la página de este paso.')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /página de Myra aparte/ })).toHaveAttribute('href', '/myra');

    screen.getByRole('button', { name: 'Paso siguiente' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: 'Revise lo que encontró la revisión' })).toBeInTheDocument();
    for (let step = 2; step < 5; step += 1) await user.click(screen.getByRole('button', { name: 'Paso siguiente' }));
    await user.click(screen.getByRole('button', { name: 'Terminar el recorrido guiado' }));
    expect(screen.getByRole('heading', { name: 'Completó los pasos guiados.' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Reiniciar el recorrido guiado' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir Myra en vivo' })).toHaveAttribute('href', '/myra');
  });

  it('shows the independent reminder in Spanish', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    renderHome();
    await user.click(screen.getByRole('button', { name: 'Exploraré por mi cuenta' }));
    const reminder = screen.getByRole('complementary', { name: 'Guía disponible' });
    expect(within(reminder).getByText(/La guía está disponible cuando la quiera\./)).toBeInTheDocument();
    expect(within(reminder).getByRole('button', { name: 'Mostrar las opciones de guía' })).toBeInTheDocument();
  });

  it('stays English by default', async () => {
    const user = userEvent.setup();
    renderHome();
    expect(
      screen.getByRole('heading', {
        name: 'Would you like me to guide you through this, or would you prefer to do it yourself?',
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guide me step by step' }));
    expect(screen.getByRole('heading', { name: 'Start with the fictional notice' })).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 5 · Text guide')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next step' })).toBeInTheDocument();
  });
});

describe('dashboard fictional cases', () => {
  it('labels the fictional-case gallery and its controls in Spanish', () => {
    useLanguage('es');
    renderHome();
    const gallery = screen.getByRole('region', { name: 'Seis casos sintéticos para ensayos' });
    expect(within(gallery).getByText('Demostración ficticia')).toBeInTheDocument();
    expect(within(gallery).getByRole('button', { name: 'Restablecer la vista de demostración' })).toBeInTheDocument();
    const list = within(gallery).getByRole('list', { name: 'Casos de demostración ficticios' });
    const cards = within(list).getAllByRole('button');
    expect(cards).toHaveLength(6);
    expect(cards[0]).toHaveAttribute('aria-pressed', 'true');
    expect(within(cards[0]!).getByText('3 documentos ficticios')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('60% de avance en la vista previa')).toBeInTheDocument();
    expect(within(cards[0]!).getByText('En curso')).toBeInTheDocument();
    expect(within(cards[1]!).getByText('Requiere revisión')).toBeInTheDocument();
    expect(within(cards[2]!).getByText('Planificando próximos pasos')).toBeInTheDocument();

    const detail = within(gallery).getByRole('region', { name: 'Detalles de demostración ficticia de Jordan' });
    expect(within(detail).getByText('Registro de demostración ficticio')).toBeInTheDocument();
    expect(within(detail).getByRole('heading', { name: 'Documentos' })).toBeInTheDocument();
    expect(within(detail).getByRole('heading', { name: 'Próximos pasos' })).toBeInTheDocument();
    expect(within(detail).getByRole('heading', { name: 'Recursos ficticios guardados' })).toBeInTheDocument();
    expect(within(detail).getAllByText('Revisado y confirmado').length).toBeGreaterThan(0);
    expect(within(detail).getByText('Aún no revisado')).toBeInTheDocument();
    expect(within(detail).getAllByText('Completado').length).toBeGreaterThan(0);
    expect(within(detail).getAllByText('No completado').length).toBeGreaterThan(0);

    for (const english of ['Reset demo view', 'Fictional demonstration', 'Documents', 'Next steps', 'In progress']) {
      expect(within(gallery).queryByText(english)).not.toBeInTheDocument();
    }
  });

  it('tags English fixture content lang="en" inside the Spanish page', () => {
    useLanguage('es');
    renderHome();
    const gallery = screen.getByRole('region', { name: 'Seis casos sintéticos para ensayos' });
    for (const fixture of [
      'Employment denial review',
      'Employment denial letter',
      'Read the denial letter',
      'State legal-aid intake',
      'Employment denial letter added today.',
      'Review the background report and prepare questions for a consultation.',
    ]) {
      for (const node of within(gallery).getAllByText(fixture)) {
        expect(node.closest('[lang]')).toHaveAttribute('lang', 'en');
      }
    }
    // Translated chrome is not wrapped in an English island.
    expect(within(gallery).getByText('Recursos ficticios guardados').closest('[lang="en"]')).toBeNull();
  });

  it('selects and resets cases with Spanish status text', async () => {
    useLanguage('es');
    const user = userEvent.setup();
    const { container } = renderHome();
    const list = screen.getByRole('list', { name: 'Casos de demostración ficticios' });
    await user.click(within(list).getAllByRole('button')[1]!);
    expect(screen.getByRole('region', { name: 'Detalles de demostración ficticia de Marcus' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Restablecer la vista de demostración' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Se restableció la vista de demostración. No se cambió ningún dato real de la cuenta.',
    );
    expect(screen.getByRole('region', { name: 'Detalles de demostración ficticia de Jordan' })).toBeInTheDocument();
    await waitFor(() => expect(longRuns(container)).toEqual([]));
  });

  it('stays English by default', () => {
    renderHome();
    const gallery = screen.getByRole('region', { name: 'Six synthetic cases for rehearsals' });
    expect(within(gallery).getByRole('button', { name: 'Reset demo view' })).toBeInTheDocument();
    const list = within(gallery).getByRole('list', { name: 'Fictional demo cases' });
    expect(within(list).getAllByText('In progress').length).toBeGreaterThan(0);
    expect(within(gallery).getByRole('region', { name: 'Jordan fictional demo details' })).toBeInTheDocument();
    expect(within(gallery).getByRole('heading', { name: 'Saved fictional resources' })).toBeInTheDocument();
  });
});
