/** Package C (owner approved 2026-12-07): the notes on screen, each tied to its official page. */
import { act, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../i18n/languageStore';
import ChildSupportNotes from './ChildSupportNotes';
import { CHILD_SUPPORT_NOTES, CHILD_SUPPORT_SOURCES } from './childSupportFacts';

beforeEach(() => resetLanguageForTests());

describe('child support notes on screen', () => {
  it('groups them and gives every line its official page', () => {
    render(<ChildSupportNotes />);

    for (const name of ['Changing an order', 'Past-due support', 'If paying is hard']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    const lines = screen.getAllByRole('listitem');
    expect(lines).toHaveLength(CHILD_SUPPORT_NOTES.length);
    for (const line of lines) {
      const link = within(line).getByRole('link');
      expect(Object.values(CHILD_SUPPORT_SOURCES).map((page) => page.url)).toContain(link.getAttribute('href'));
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(line.textContent).toMatch(/^(Georgia|Nebraska): /);
    }
  });

  it('says when they were checked and that they are not advice', () => {
    const { container } = render(<ChildSupportNotes />);

    expect(container).toHaveTextContent('Read on the official pages on 8 December 2026.');
    expect(container).toHaveTextContent('They are not legal advice or advice about your case');
  });

  it('speaks Spanish and says the pages are in English', () => {
    const { container } = render(<ChildSupportNotes />);
    act(() => setLanguage('es'));

    expect(screen.getByRole('heading', { name: 'Manutención atrasada' })).toBeInTheDocument();
    expect(container).toHaveTextContent('La revisión no cambia la manutención que ya está atrasada.');
    expect(container).toHaveTextContent('No es asesoría legal ni un consejo sobre su caso');
    expect(container).toHaveTextContent('Las páginas están en inglés.');
  });
});
