import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import GuidanceAssistant from './GuidanceAssistant';

describe('universal guidance choice', () => {
  it('offers guided or independent navigation without requiring personal disclosure', () => {
    render(<GuidanceAssistant currentView="home" navigate={vi.fn()} />);
    expect(
      screen.getByRole('heading', { name: /would you like me to guide you through this/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /guide me step by step/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /explore on my own/i })).toBeEnabled();
  });

  it('honors a guided starting preference from onboarding without another choice', () => {
    render(<GuidanceAssistant currentView="home" navigate={vi.fn()} initialMode="guided" />);
    expect(screen.getByRole('heading', { name: /start with the fictional notice/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /would you like me to guide you through this/i })).not.toBeInTheDocument();
  });

  it('honors an independent starting preference while keeping guidance available', () => {
    render(<GuidanceAssistant currentView="home" navigate={vi.fn()} initialMode="independent" />);
    expect(screen.getByText(/guidance is available whenever you want it/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /show guidance choices/i })).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole('button', { name: /show guidance choices/i }));
    expect(screen.getByRole('button', { name: /guide me step by step/i })).toBeInTheDocument();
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

  it('keeps local narration with a stop control and does not start a live session', async () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    class FakeUtterance {
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(readonly text: string) {}
    }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak, cancel } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance });
    render(<GuidanceAssistant currentView="review" navigate={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /guide me step by step/i }));
    const read = screen.getByRole('button', { name: /read this step aloud/i });
    expect(read).toBeInTheDocument();
    await userEvent.click(read);
    expect(speak).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: /stop reading/i }));
    expect(cancel).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /read this step aloud/i })).toBeInTheDocument();
    expect(screen.getByText(/does not start the live avatar/i)).toBeInTheDocument();
  });
});
