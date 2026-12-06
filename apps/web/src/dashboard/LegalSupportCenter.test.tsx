import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setMyraSpeechActive } from '../voice/browserSpeech';
import { installFakeSpeech, type FakeSpeech } from '../voice/fakeSpeech.testutil';
import LegalSupportCenter from './LegalSupportCenter';

describe('LegalSupportCenter', () => {
  it('lists official legal-support directories with limitations and no guarantees', () => {
    render(<LegalSupportCenter />);
    expect(screen.getByRole('heading', { name: /find qualified human support/i })).toBeInTheDocument();
    for (const name of [
      /find lsc-funded civil legal aid/i,
      /lawhelp.org/i,
      /usagov legal-aid directory/i,
      /aba free legal answers/i,
      /state and local lawyer-referral directory/i,
      /nlada/i,
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getByText(/general legal information, not legal advice/i)).toBeInTheDocument();
    expect(screen.getByText(/does not check eligibility, guarantee representation/i)).toBeInTheDocument();
    expect(screen.getByText(/partnership, referral guarantee, ranking/i)).toBeInTheDocument();
    expect(screen.getByText(/do not share passwords/i)).toBeInTheDocument();
  });

  it('links official directories in a new tab and provides a local read-aloud control', () => {
    render(<LegalSupportCenter />);
    const links = screen.getAllByRole('link', { name: /open the official directory/i });
    expect(links).toHaveLength(6);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    }
    expect(screen.getByRole('button', { name: /read this introduction aloud/i })).toBeInTheDocument();
  });
});

describe('LegalSupportCenter browser read-aloud', () => {
  let speech: FakeSpeech;

  beforeEach(() => {
    speech = installFakeSpeech();
  });

  afterEach(() => {
    setMyraSpeechActive('legal-support-test', false);
    speech.uninstall();
  });

  it('labels the control as local browser speech, speaks the summary and stops on unmount', async () => {
    const { unmount } = render(<LegalSupportCenter />);
    expect(screen.getByRole('heading', { name: /find qualified human support/i })).toBeInTheDocument();
    expect(screen.getByText(/local browser read-aloud, not myra/i)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /read this introduction aloud with the browser voice/i });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(speech.spoken()[0]).toMatch(/does not decide whether you qualify/i);
    await userEvent.click(screen.getByRole('button', { name: /stop reading/i }));
    expect(speech.cancel).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /read this introduction aloud with the browser voice/i }));
    speech.cancel.mockClear();
    unmount();
    expect(speech.cancel).toHaveBeenCalled();
  });

  it('does not speak while Myra is speaking', async () => {
    render(<LegalSupportCenter />);
    act(() => setMyraSpeechActive('legal-support-test', true));
    expect(screen.getByRole('button', { name: /read this introduction aloud with the browser voice/i })).toBeDisabled();
    expect(speech.speak).not.toHaveBeenCalled();
  });
});
