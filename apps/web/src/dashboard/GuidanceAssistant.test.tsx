import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { installFakeSpeech } from '../voice/fakeSpeech.testutil';
import GuidanceAssistant from './GuidanceAssistant';

describe('dashboard guidance entry', () => {
  it('defaults to independent work with one compact guidance entry and no repeated choice question', () => {
    render(<GuidanceAssistant currentView="home" navigate={vi.fn()} />);
    expect(screen.getByRole('complementary', { name: /guidance available/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /guide me step by step/i })).toBeEnabled();
    expect(screen.queryByText(/would you like me to guide you/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Your choice')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /explore on my own/i })).not.toBeInTheDocument();
  });

  it('honors a guided starting preference from onboarding without another choice', () => {
    render(<GuidanceAssistant currentView="home" navigate={vi.fn()} initialMode="guided" />);
    expect(screen.getByRole('heading', { name: /start with the fictional notice/i })).toBeInTheDocument();
    expect(screen.queryByText(/would you like me to guide you/i)).not.toBeInTheDocument();
  });

  it('honors an independent starting preference while keeping guidance available', () => {
    render(<GuidanceAssistant currentView="home" navigate={vi.fn()} initialMode="independent" />);
    expect(screen.getByText(/guidance is available whenever you want it/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /guide me step by step/i })).toBeInTheDocument();
  });

  it('starts the guided walkthrough and navigates to the supported step', async () => {
    const navigate = vi.fn();
    render(<GuidanceAssistant currentView="home" navigate={navigate} />);
    await userEvent.click(screen.getByRole('button', { name: /guide me step by step/i }));
    expect(screen.getByRole('heading', { name: /start with the fictional notice/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /open document review/i }));
    expect(navigate).toHaveBeenCalledWith('review');
  });

  it('responds to an application-wide voice request to start or leave guided mode', () => {
    render(<GuidanceAssistant currentView="home" navigate={vi.fn()} initialMode="independent" />);
    act(() => {
      window.dispatchEvent(new CustomEvent('psc-guidance-mode', { detail: { mode: 'guided' } }));
    });
    expect(screen.getByRole('heading', { name: /start with the fictional notice/i })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new CustomEvent('psc-guidance-mode', { detail: { mode: 'independent' } }));
    });
    expect(screen.getByText(/guidance is available whenever you want it/i)).toBeInTheDocument();
  });

  it('moves forward and back through steps and can switch back to independent exploration', async () => {
    render(<GuidanceAssistant currentView="review" navigate={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /guide me step by step/i }));
    await userEvent.click(screen.getByRole('button', { name: /next step/i }));
    expect(screen.getByRole('heading', { name: /check what the review found/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /previous step/i }));
    expect(screen.getByRole('heading', { name: /start with the fictional notice/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /explore on my own/i }));
    expect(screen.getByText(/guidance is available whenever you want it/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /guide me step by step/i }));
    expect(screen.getByRole('heading', { name: /start with the fictional notice/i })).toBeInTheDocument();
  });

  it('finishes a complete guided tour without submitting or starting a live session', async () => {
    render(<GuidanceAssistant currentView="review" navigate={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /guide me step by step/i }));
    for (let i = 0; i < 4; i += 1) {
      await userEvent.click(screen.getByRole('button', { name: /next step/i }));
    }
    await userEvent.click(screen.getByRole('button', { name: /finish guided tour/i }));
    const completion = screen.getByRole('heading', { name: /you worked through the guided steps/i });
    expect(completion).toBeInTheDocument();
    expect(completion).toHaveFocus();
    expect(screen.getByText(/nothing was submitted, filed or sent/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /restart guided tour/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open live myra/i })).toHaveAttribute('href', '/myra');
  });

  it('opens the actual Legal Support Center from the human-support step', async () => {
    const navigate = vi.fn();
    render(<GuidanceAssistant currentView="action-plan" navigate={navigate} />);
    await userEvent.click(screen.getByRole('button', { name: /guide me step by step/i }));
    for (let i = 0; i < 3; i += 1) {
      await userEvent.click(screen.getByRole('button', { name: /next step/i }));
    }
    expect(screen.getByRole('heading', { name: /find qualified human support/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /open legal support/i }));
    expect(navigate).toHaveBeenCalledWith('legal-support');
  });

  it('does not narrate steps in the browser and does not start a live session', async () => {
    const speech = installFakeSpeech();
    try {
      render(<GuidanceAssistant currentView="review" navigate={vi.fn()} />);
      await userEvent.click(screen.getByRole('button', { name: /guide me step by step/i }));
      expect(screen.getByRole('heading', { name: /start with the fictional notice/i })).toBeInTheDocument();
      expect(screen.getByText(/step 1 of 5 · text guide/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /read this step aloud/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /stop reading/i })).not.toBeInTheDocument();
      expect(screen.getByText(/does not start the live avatar/i)).toBeInTheDocument();
      expect(screen.getByText(/this guide does not read its steps aloud/i)).toBeInTheDocument();
      expect(screen.getByText(/browser read-aloud controls elsewhere on the page are labelled and are not myra/i)).toBeInTheDocument();

      for (let step = 0; step < 4; step += 1) {
        await userEvent.click(screen.getByRole('button', { name: /next step/i }));
      }
      await userEvent.click(screen.getByRole('button', { name: /finish guided tour/i }));
      expect(screen.getByRole('heading', { name: /you worked through the guided steps/i })).toHaveFocus();
      expect(speech.speak).not.toHaveBeenCalled();
    } finally {
      speech.uninstall();
    }
  });
});
