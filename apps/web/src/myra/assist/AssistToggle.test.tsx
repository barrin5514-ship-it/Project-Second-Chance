import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetLanguageForTests, setLanguage } from '../../i18n/languageStore';
import { en } from '../../i18n/messages/en';
import { es } from '../../i18n/messages/es';
import { AssistToggle, PointingNotice } from './AssistToggle';

afterEach(() => {
  setLanguage('en');
  resetLanguageForTests();
});

describe('the assistance switch', () => {
  it('is a plainly labelled switch that starts off and explains itself', () => {
    render(<AssistToggle granted={false} onChange={() => undefined} />);
    const toggle = screen.getByRole('switch', { name: 'Let Myra guide me around the site' });
    expect(toggle).not.toBeChecked();
    expect(screen.getByText(/Myra asks you first each time/)).toBeInTheDocument();
    expect(screen.queryByText(en.live.assistOnBadge)).not.toBeInTheDocument();
  });

  it('asks to be turned on only when the person clicks it', async () => {
    const change = vi.fn();
    render(<AssistToggle granted={false} onChange={change} />);
    expect(change).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('switch'));
    expect(change).toHaveBeenCalledWith(true);
  });

  it('shows plainly that it is on and turns off with one click', async () => {
    const change = vi.fn();
    render(<AssistToggle granted onChange={change} />);
    expect(screen.getByRole('switch')).toBeChecked();
    expect(screen.getByText(en.live.assistOnBadge)).toBeVisible();
    expect(screen.getByText(/On for this call only/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch'));
    expect(change).toHaveBeenCalledWith(false);
  });

  it('works from the keyboard', async () => {
    const change = vi.fn();
    render(<AssistToggle granted onChange={change} />);
    await userEvent.tab();
    expect(screen.getByRole('switch')).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(change).toHaveBeenCalledWith(false);
  });

  it('keeps the switch and the on badge in view but tucks the long note away when only her face is showing', () => {
    render(<AssistToggle granted onChange={() => undefined} brief />);
    expect(screen.getByRole('switch')).toBeVisible();
    expect(screen.getByText(en.live.assistOnBadge)).toBeVisible();
    expect(screen.getByText(/On for this call only/)).toHaveClass('visually-hidden');
    expect(screen.getByRole('switch')).toHaveAccessibleDescription(/On for this call only/);
  });

  it('is in Spanish when the screen is in Spanish', () => {
    resetLanguageForTests();
    setLanguage('es');
    render(<AssistToggle granted={false} onChange={() => undefined} />);
    expect(screen.getByRole('switch', { name: es.live.assistLabel })).toBeInTheDocument();
    expect(es.live.assistLabel).toBe('Dejar que Myra me guíe por el sitio');
    expect(screen.getByText(/Desactivado/)).toBeInTheDocument();
  });
});

describe('the pointing notice', () => {
  it('is an empty polite live region when nothing is pointed at', () => {
    render(<PointingNotice pointing={null} />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('');
  });

  it('names the control in the person’s language', () => {
    const { rerender } = render(<PointingNotice pointing={{ id: 'nav.action-plan' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Myra is pointing at: Action plan in the menu');
    resetLanguageForTests();
    setLanguage('es');
    rerender(<PointingNotice pointing={{ id: 'nav.action-plan' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Myra señala: Plan de acción en el menú');
  });

  it('says nothing for an id that is not listed', () => {
    render(<PointingNotice pointing={{ id: 'made.up' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});
