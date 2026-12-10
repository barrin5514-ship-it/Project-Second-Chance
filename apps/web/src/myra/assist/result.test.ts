import { describe, expect, it } from 'vitest';
import { doneResult, evidence, guardResult, notDone, serializeResult } from './result';
import type { ActionResult } from './types';

describe('verified results', () => {
  it('builds a done result only from evidence of what the app checked', () => {
    const result = doneResult('navigate_to_section', 'Opened Action plan.', evidence('route-and-page'));
    expect(result).toEqual({
      status: 'done',
      action: 'navigate_to_section',
      detail: 'Opened Action plan.',
      verifiedBy: 'route-and-page',
    });
  });

  it('builds every other status with no verification claimed', () => {
    for (const status of ['failed', 'rejected', 'needs_confirmation', 'declined'] as const) {
      expect(notDone(status, 'press_control', 'Nothing changed.')).toEqual({
        status,
        action: 'press_control',
        detail: 'Nothing changed.',
        verifiedBy: 'none',
      });
    }
  });
});

describe('the done guard', () => {
  const forged = (overrides: Partial<ActionResult>): ActionResult =>
    ({ status: 'done', action: 'press_control', detail: 'Pressed it.', verifiedBy: 'none', ...overrides }) as ActionResult;

  it('never lets an unverified result claim done', () => {
    const guarded = guardResult(forged({}));
    expect(guarded.status).toBe('failed');
    expect(guarded.verifiedBy).toBe('none');
    expect(guarded.detail).toMatch(/not verified|nothing is confirmed/i);
    expect(guarded.action).toBe('press_control');
  });

  it('downgrades a done result whose verification label is not one the app produces', () => {
    const guarded = guardResult(forged({ verifiedBy: 'trust-me' as never }));
    expect(guarded.status).toBe('failed');
  });

  it('downgrades a result whose status is not one of the five', () => {
    const guarded = guardResult(forged({ status: 'success' as never }));
    expect(guarded.status).toBe('failed');
  });

  it('leaves a verified done result and every honest non-done result alone', () => {
    const done = doneResult('highlight_control', 'Pointed at it.', evidence('element-highlighted'));
    expect(guardResult(done)).toEqual(done);
    const failed = notDone('failed', 'highlight_control', 'That control is not on this page.');
    expect(guardResult(failed)).toEqual(failed);
  });

  it('serializes what Anam receives through the guard', () => {
    expect(JSON.parse(serializeResult(forged({ verifiedBy: 'none' })))).toMatchObject({ status: 'failed' });
    const done = doneResult('get_page_state', 'Read the page.', evidence('page-read'), { section: 'dashboard' });
    expect(JSON.parse(serializeResult(done))).toEqual({
      status: 'done',
      action: 'get_page_state',
      detail: 'Read the page.',
      verifiedBy: 'page-read',
      data: { section: 'dashboard' },
    });
  });
});

describe('the tour-state verification label (stage 3)', () => {
  it('lets a tour result say done only when the app read its own tour state back', () => {
    const done = doneResult('tour_status', 'The tour is on stop 2 of 8.', evidence('tour-state'));
    expect(guardResult(done)).toEqual(done);
    expect(guardResult({ ...done, verifiedBy: 'none' }).status).toBe('failed');
  });
});

describe('stage 2 verification labels', () => {
  it.each(['field-value', 'saved-state', 'workflow-state', 'document-type'] as const)(
    'accepts %s as something the app itself checked',
    (kind) => {
      const result = doneResult('propose_field_value', 'Checked.', evidence(kind));
      expect(guardResult(result)).toEqual(result);
      expect(JSON.parse(serializeResult(result)).status).toBe('done');
    },
  );

  it('still downgrades a done result that carries an invented label', () => {
    const forged = { status: 'done', action: 'save_field_value', detail: 'Saved.', verifiedBy: 'field-saved-maybe' } as unknown as ActionResult;
    expect(guardResult(forged).status).toBe('failed');
  });
});
