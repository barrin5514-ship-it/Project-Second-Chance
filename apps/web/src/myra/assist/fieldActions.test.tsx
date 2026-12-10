/**
 * Phase 2 stage 2: filling and saving a field for the person. Myra proposes;
 * the app shows the exact value and outlines the field; only Confirm writes
 * it into the (unsaved) box; saving is a separate, separately confirmed step
 * read back from the page. Real pages in jsdom, fictional documents.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DashboardApp from '../../dashboard/DashboardApp';
import { createSyntheticExtractionClient, type ExtractionReviewClient } from '../../dashboard/extractionClient';
import { resetLanguageForTests } from '../../i18n/languageStore';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';
import type { AssistRequest } from './policy';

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

const ORG = 'review.organization-name';
const WORDS = 'Example Widgets Company';
const inputOf = (): HTMLInputElement | null =>
  document.querySelector<HTMLInputElement>('[data-myra-control="review.input.organization-name"]');
const fieldOf = (): HTMLElement => document.querySelector<HTMLElement>('[data-myra-control="review.field.organization-name"]')!;
const propose = (text: unknown = WORDS, field: unknown = ORG): AssistRequest => ({ kind: 'propose-field', field, text });
const save = (expect?: string): AssistRequest => ({ kind: 'save-field', field: ORG, ...(expect === undefined ? {} : { expect }) });

function makeClient() {
  const base = createSyntheticExtractionClient();
  const updateField = vi.fn(base.updateField.bind(base));
  return { client: { ...base, updateField } as ExtractionReviewClient, updateField };
}

/** The signed-out sample, at step 4 where the details can be corrected. */
async function atReview(client: ExtractionReviewClient = createSyntheticExtractionClient()) {
  render(<DashboardApp client={client} initialView="employment" loadDemoDocuments={async () => null} />);
  await userEvent.click(await screen.findByRole('button', { name: /use the sample notice/i }));
  await userEvent.click(await screen.findByRole('button', { name: /continue to check and correct/i }));
  await screen.findByRole('heading', { name: /step 4 of 5/i });
}

describe('preparing a field proposal', () => {
  it('returns the exact value for the card and outlines the field, changing nothing', async () => {
    await atReview();
    const prepared = executor.prepare(propose(`  ${WORDS}  `), true);

    expect(prepared).toEqual({ kind: 'card', card: { kind: 'propose-field', field: ORG, text: WORDS, bind: expect.any(String) } });
    expect(fieldOf()).toHaveAttribute('data-myra-pointing');
    expect(inputOf()).toBeNull();
  });

  it('is rejected without authorised assistance', async () => {
    await atReview();
    const prepared = executor.prepare(propose(), false);
    expect(prepared).toMatchObject({ kind: 'result', result: { status: 'rejected', verifiedBy: 'none' } });
    expect(fieldOf()).not.toHaveAttribute('data-myra-pointing');
  });

  it.each([
    ['an unknown field', propose(WORDS, 'review.stated-date')],
    ['empty text', propose('   ')],
    ['over-length text', propose('a'.repeat(201))],
    ['a password', propose('the password is open-sesame')],
    ['an identifier', propose('123-45-6789')],
  ])('rejects %s before any card is shown', async (_label, request) => {
    await atReview();
    expect(executor.prepare(request, true)).toMatchObject({ kind: 'result', result: { status: 'rejected' } });
  });

  it('fails when the page does not show that field', async () => {
    await atReview();
    // The sample notice has no court name to correct.
    const prepared = executor.prepare({ kind: 'propose-field', field: 'review.court-name', text: 'Fictional Court' }, true);
    expect(prepared).toMatchObject({ kind: 'result', result: { status: 'failed' } });
  });

  it('fails when Document review is not open at all', () => {
    window.history.pushState(null, '', '/dashboard/privacy');
    document.body.innerHTML = '<main><h1>Privacy</h1></main>';
    expect(executor.prepare(propose(), true)).toMatchObject({ kind: 'result', result: { status: 'failed' } });
    document.body.innerHTML = '';
  });
});

describe('filling a field after the person confirmed', () => {
  it('writes the value into the open box, reads it back, and saves nothing', async () => {
    const { client, updateField } = makeClient();
    await atReview(client);

    const result = await executor.run(propose(), { granted: true, confirmed: true });

    expect(result).toMatchObject({ status: 'done', action: 'propose_field_value', verifiedBy: 'field-value' });
    expect(result.detail).toMatch(/not (been )?saved/i);
    expect(inputOf()).toHaveValue(WORDS);
    expect(fieldOf()).toHaveAttribute('data-myra-state', 'extracted');
    expect(updateField).not.toHaveBeenCalled();
  });

  it('does nothing until Confirm: a granted but unconfirmed run only asks', async () => {
    await atReview();
    const result = await executor.run(propose(), { granted: true, confirmed: false });
    expect(result.status).toBe('needs_confirmation');
    expect(inputOf()).toBeNull();
  });

  it('does nothing when assistance was turned off before the person confirmed', async () => {
    await atReview();
    const result = await executor.run(propose(), { granted: false, confirmed: true });
    expect(result).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
    expect(inputOf()).toBeNull();
  });

  it('fails, and writes nothing, when the field is gone by the time it is confirmed', async () => {
    await atReview();
    await userEvent.click(screen.getAllByRole('button', { name: /^back$/i }).at(-1)!);
    await screen.findByRole('heading', { name: /step 3 of 5/i });
    const result = await executor.run(propose(), { granted: true, confirmed: true });
    expect(result.status).toBe('failed');
    expect(result.verifiedBy).toBe('none');
  });
});

describe('saving a field', () => {
  it('reads the box for the card, saves only after confirmation, and reads the saved value back', async () => {
    const { client, updateField } = makeClient();
    await atReview(client);
    await executor.run(propose(), { granted: true, confirmed: true });

    const prepared = executor.prepare(save(), true);
    expect(prepared).toEqual({ kind: 'card', card: { kind: 'save-field', field: ORG, text: WORDS, bind: expect.any(String) } });
    expect(updateField).not.toHaveBeenCalled();

    const result = await executor.run(save(WORDS), { granted: true, confirmed: true });

    expect(result).toMatchObject({ status: 'done', action: 'save_field_value', verifiedBy: 'saved-state' });
    expect(updateField).toHaveBeenCalledTimes(1);
    expect(updateField.mock.calls[0]![3]).toEqual({ state: 'corrected', value: WORDS });
    expect(fieldOf()).toHaveAttribute('data-myra-state', 'corrected');
    expect(within(fieldOf()).getByText(WORDS)).toBeInTheDocument();
    expect(inputOf()).toBeNull();
  });

  it('never saves without Confirm, even when authorised', async () => {
    const { client, updateField } = makeClient();
    await atReview(client);
    await executor.run(propose(), { granted: true, confirmed: true });
    const result = await executor.run(save(), { granted: true, confirmed: false });
    expect(result.status).toBe('needs_confirmation');
    expect(updateField).not.toHaveBeenCalled();
    expect(fieldOf()).toHaveAttribute('data-myra-state', 'extracted');
  });

  it('never saves after assistance was turned off', async () => {
    const { client, updateField } = makeClient();
    await atReview(client);
    await executor.run(propose(), { granted: true, confirmed: true });
    expect((await executor.run(save(WORDS), { granted: false, confirmed: true })).status).toBe('rejected');
    expect(updateField).not.toHaveBeenCalled();
  });

  it('will not prepare a save when no box is open for that field', async () => {
    await atReview();
    expect(executor.prepare(save(), true)).toMatchObject({ kind: 'result', result: { status: 'failed' } });
  });

  it('will not prepare a save for an empty box', async () => {
    await atReview();
    await userEvent.click(document.querySelector<HTMLElement>('[data-myra-control="review.edit.organization-name"]')!);
    await userEvent.clear(inputOf()!);
    expect(executor.prepare(save(), true)).toMatchObject({ kind: 'result', result: { status: 'failed' } });
  });

  it('saves nothing if the box changed after the card was shown', async () => {
    const { client, updateField } = makeClient();
    await atReview(client);
    await executor.run(propose(), { granted: true, confirmed: true });
    await userEvent.type(inputOf()!, ' and more');

    const result = await executor.run(save(WORDS), { granted: true, confirmed: true });

    expect(result.status).toBe('failed');
    expect(result.detail).toMatch(/changed/i);
    expect(updateField).not.toHaveBeenCalled();
  });

  it('does not claim a save the page did not confirm', async () => {
    const { client, updateField } = makeClient();
    updateField.mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
    await atReview(client);
    await executor.run(propose(), { granted: true, confirmed: true });

    const result = await executor.run(save(WORDS), { granted: true, confirmed: true });

    expect(result.status).toBe('failed');
    expect(result.verifiedBy).toBe('none');
    expect(result.detail).toMatch(/not (been )?saved|could not confirm/i);
    expect(fieldOf()).toHaveAttribute('data-myra-state', 'extracted');
  });

  it('has no save for the draft box', () => {
    expect(executor.prepare({ kind: 'save-field', field: 'employment.draft-response' }, true)).toMatchObject({
      kind: 'result',
      result: { status: 'rejected' },
    });
  });
});

describe('after saving, the person can still see what was saved', () => {
  it('shows the corrected value in the detail card', async () => {
    await atReview();
    await executor.run(propose(), { granted: true, confirmed: true });
    await executor.run(save(WORDS), { granted: true, confirmed: true });
    await waitFor(() => expect(within(fieldOf()).getByText(WORDS)).toBeInTheDocument());
  });
});
