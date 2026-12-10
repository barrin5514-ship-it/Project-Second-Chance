/**
 * Phase 2 stage 2: Myra pressing the non-sensitive controls that move through
 * the document walkthrough (Continue, Back, open a field's editor). Real
 * pages in jsdom, fictional documents, no provider.
 */
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DashboardApp from '../../dashboard/DashboardApp';
import { createSyntheticExtractionClient } from '../../dashboard/extractionClient';
import { resetLanguageForTests } from '../../i18n/languageStore';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';

let highlight: HighlightController;
let executor: AssistExecutor;

beforeEach(() => {
  resetLanguageForTests();
  highlight = createHighlightController({ reducedMotion: () => true });
  executor = createAssistExecutor({
    doc: document,
    pathname: () => window.location.pathname,
    navigate: () => false,
    language: () => 'en',
    highlight,
    timeoutMs: 1500,
    pollMs: 10,
  });
  window.history.pushState(null, '', '/dashboard/employment-notice');
});
afterEach(() => {
  highlight.dispose();
  window.history.replaceState(null, '', '/');
});

const GRANTED = { granted: true, confirmed: false } as const;
const press = (control: string, grant: { granted: boolean; confirmed: boolean } = GRANTED) =>
  executor.run({ kind: 'press', control }, grant);
const stepOf = (): string | null => document.querySelector('[data-myra-control="journey.step"]')?.getAttribute('data-myra-state') ?? null;

/** The signed-out sample: one click and the walkthrough is at step 3. */
async function atStepThree() {
  render(<DashboardApp client={createSyntheticExtractionClient()} initialView="employment" loadDemoDocuments={async () => null} />);
  await (await screen.findByRole('button', { name: /use the sample notice/i })).click();
  await screen.findByRole('heading', { name: /step 3 of 5/i });
}

describe('moving through the document walkthrough', () => {
  it('marks the step so the app can read it back', async () => {
    render(<DashboardApp initialView="employment" loadDemoDocuments={async () => null} />);
    await screen.findByRole('button', { name: /use the sample notice/i });
    expect(stepOf()).toBe('step-1');
  });

  it('presses Continue and reports done only once the step changed', async () => {
    await atStepThree();
    expect(stepOf()).toBe('step-3');
    const first = await press('journey.next');
    expect(first).toMatchObject({ status: 'done', action: 'press_control', verifiedBy: 'control-state' });
    expect(stepOf()).toBe('step-4');
    expect(screen.getByRole('heading', { name: /step 4 of 5/i })).toBeInTheDocument();

    expect((await press('journey.next')).status).toBe('done');
    expect(stepOf()).toBe('step-5');
  });

  it('presses Back and reads the earlier step back', async () => {
    await atStepThree();
    await press('journey.next');
    const result = await press('journey.back');
    expect(result).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    expect(stepOf()).toBe('step-3');
  });

  it('asks first, and moves nothing, when assistance is off', async () => {
    await atStepThree();
    expect(await press('journey.next', { granted: false, confirmed: false })).toMatchObject({ status: 'needs_confirmation' });
    expect(stepOf()).toBe('step-3');
  });

  it('fails, and moves nothing, when there is no Continue button on the page', async () => {
    render(<DashboardApp initialView="employment" loadDemoDocuments={async () => null} />);
    await screen.findByRole('button', { name: /use the sample notice/i });
    const result = await press('journey.next');
    expect(result.status).toBe('failed');
    expect(result.verifiedBy).toBe('none');
    expect(stepOf()).toBe('step-1');
  });

  it('refuses to claim a press worked when the page did not change', async () => {
    document.body.innerHTML =
      '<main><h1>Document assistance</h1><section data-myra-control="journey.step" data-myra-state="step-3"><button data-myra-control="journey.next">Continue</button></section></main>';
    const result = await press('journey.next');
    expect(result.status).toBe('failed');
    expect(result.detail).toMatch(/could not confirm/i);
    document.body.innerHTML = '';
  });

  it('refuses a press on the wrong page', async () => {
    window.history.pushState(null, '', '/dashboard/privacy');
    document.body.innerHTML = '<main><h1>Privacy</h1></main>';
    expect((await press('journey.next')).status).toBe('failed');
    document.body.innerHTML = '';
  });
});

describe('opening a field editor', () => {
  it('opens the editor for a review field and reads back that its box appeared', async () => {
    await atStepThree();
    await press('journey.next');
    expect(document.querySelector('[data-myra-control="review.input.organization-name"]')).toBeNull();

    const result = await press('review.edit.organization-name');

    expect(result).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    const input = document.querySelector('[data-myra-control="review.input.organization-name"]');
    expect(input).toBeInstanceOf(HTMLInputElement);
    expect(document.querySelector('[data-myra-control="review.field.organization-name"]')).toHaveAttribute('data-myra-state');
  });

  it('cannot press it twice, because the button is gone once the editor is open', async () => {
    await atStepThree();
    await press('journey.next');
    await press('review.edit.organization-name');
    expect((await press('review.edit.organization-name')).status).toBe('failed');
  });
});
