/** Words Myra adds must not move the person's cursor or scroll the page (owner report, 2026-12-10). */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchLiveAction } from '../myra/liveJourneyActions';
import { ResponseDraft } from './EmploymentJourney';
import type { FieldView } from './extractionTypes';

const FIELDS: FieldView[] = [
  {
    id: 'field-1',
    key: 'organization-name',
    state: 'confirmed',
    originalValue: 'Example Widgets Co. (fictional)',
    correctedValue: null,
    source: { page: 1, excerpt: 'Example Widgets Co.' },
  } as FieldView,
];

const WORDS = 'I need more time.';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openDraft(): Promise<HTMLTextAreaElement> {
  const user = userEvent.setup();
  render(<ResponseDraft fields={FIELDS} />);
  await user.click(screen.getByRole('radio', { name: 'Just let them know' }));
  await user.click(screen.getByRole('button', { name: 'Write my draft' }));
  return screen.getByRole('textbox', { name: /draft response/i }) as HTMLTextAreaElement;
}

function myraAdds(): void {
  act(() => {
    expect(dispatchLiveAction({ action: { type: 'add-to-draft', text: WORDS }, description: 'Add' })).toBe(true);
  });
}

describe('the draft box while Myra adds words', () => {
  it('leaves the cursor where the person had it, before the added words', async () => {
    const box = await openDraft();
    box.setSelectionRange(3, 5);
    myraAdds();
    expect(box.value).toContain(WORDS);
    expect([box.selectionStart, box.selectionEnd]).toEqual([3, 5]);
  });

  it('keeps a cursor placed after the added words next to the same text', async () => {
    const box = await openDraft();
    const mine = box.value.indexOf('[Your name]');
    box.setSelectionRange(mine, mine);
    myraAdds();
    expect(box.value.slice(box.selectionStart, box.selectionStart + 11)).toBe('[Your name]');
  });

  it('keeps the box scrolled where it was and does not scroll the page to it', async () => {
    const box = await openDraft();
    box.scrollTop = 40;
    const focus = vi.spyOn(box, 'focus');
    myraAdds();
    expect(box.scrollTop).toBe(40);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });
});
