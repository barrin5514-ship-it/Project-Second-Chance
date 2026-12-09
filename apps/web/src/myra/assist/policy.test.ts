import { describe, expect, it } from 'vitest';
import { CONTROL_IDS, controlsForAction, lookupControl } from './registry';
import { decide } from './policy';

describe('the tier policy', () => {
  it('runs a section change only inside an authorised session, and otherwise asks first', () => {
    expect(decide({ kind: 'navigate', section: 'action_plan' }, true)).toEqual({ outcome: 'run' });
    expect(decide({ kind: 'navigate', section: 'action_plan' }, false)).toEqual({ outcome: 'confirm' });
  });

  it.each(['external_url', '', 'account', '__proto__', 'constructor', 42, null, undefined, { section: 'privacy' }])(
    'rejects the unlisted section %j whether or not assistance is on',
    (section) => {
      for (const granted of [true, false]) {
        expect(decide({ kind: 'navigate', section }, granted)).toMatchObject({ outcome: 'reject' });
      }
    },
  );

  it('lets Myra point at any listed control, including a save button, but asks first when assistance is off', () => {
    expect(decide({ kind: 'highlight', control: 'nav.home' }, true)).toEqual({ outcome: 'run' });
    expect(decide({ kind: 'highlight', control: 'review.save-correction' }, true)).toEqual({ outcome: 'run' });
    expect(decide({ kind: 'highlight', control: 'nav.home' }, false)).toEqual({ outcome: 'confirm' });
  });

  it('rejects pointing at an unknown id or at a read-back anchor', () => {
    for (const control of ['nope', '#save', 'button', 'privacy.clear-status', 42, undefined]) {
      expect(decide({ kind: 'highlight', control }, true)).toMatchObject({ outcome: 'reject' });
    }
  });

  it('runs a tier 0 press only while authorised', () => {
    expect(decide({ kind: 'press', control: 'legal.topic.housing' }, true)).toEqual({ outcome: 'run' });
    expect(decide({ kind: 'press', control: 'legal.topic.housing' }, false)).toEqual({ outcome: 'confirm' });
  });

  it('never runs a tier 1 press on its own, even when authorised', () => {
    expect(decide({ kind: 'press', control: 'privacy.clear-preview' }, true)).toEqual({ outcome: 'confirm' });
    expect(decide({ kind: 'press', control: 'privacy.clear-preview' }, false)).toEqual({ outcome: 'confirm' });
    for (const control of controlsForAction('press').filter((spec) => spec.tier === 1)) {
      expect(decide({ kind: 'press', control: control.id }, true).outcome).not.toBe('run');
    }
  });

  it('rejects pressing anything not approved for pressing', () => {
    for (const id of CONTROL_IDS.filter((item) => !lookupControl(item)!.actions.includes('press'))) {
      expect(decide({ kind: 'press', control: id }, true)).toMatchObject({ outcome: 'reject' });
    }
    expect(decide({ kind: 'press', control: 'button.delete' }, true)).toMatchObject({ outcome: 'reject' });
  });

  it('reads the page only for an authorised session', () => {
    expect(decide({ kind: 'page-state' }, true)).toEqual({ outcome: 'run' });
    expect(decide({ kind: 'page-state' }, false)).toEqual({ outcome: 'reject', reason: 'assistance_not_authorised' });
  });
});
