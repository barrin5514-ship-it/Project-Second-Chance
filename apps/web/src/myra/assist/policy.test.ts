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

describe('stage 2: document types and form edits', () => {
  it('runs a known document type while authorised and asks first otherwise (tier 0)', () => {
    for (const type of ['court_hearing_notice', 'employment_notice', 'reentry_document']) {
      expect(decide({ kind: 'select-document-type', type }, true)).toEqual({ outcome: 'run' });
      expect(decide({ kind: 'select-document-type', type }, false)).toEqual({ outcome: 'confirm' });
    }
  });

  it.each(['housing_notice', 'appointment-notice', '__proto__', '', 4, null, undefined])('rejects the document type %j', (type) => {
    expect(decide({ kind: 'select-document-type', type }, true)).toEqual({ outcome: 'reject', reason: 'unknown_document_type' });
  });

  it('always asks before filling a field, even when authorised (tier 1)', () => {
    for (const field of ['review.court-name', 'review.case-number', 'review.organization-name', 'employment.draft-response']) {
      expect(decide({ kind: 'propose-field', field, text: 'Words the person said' }, true)).toEqual({ outcome: 'confirm' });
    }
  });

  it('does not take a field proposal without authorised assistance', () => {
    expect(decide({ kind: 'propose-field', field: 'review.court-name', text: 'Fictional Court' }, false)).toEqual({
      outcome: 'reject',
      reason: 'assistance_not_authorised',
    });
  });

  it.each(['review.stated-date', 'review.quoted-passage', 'password', '__proto__', '', 5, null])('rejects the field %j', (field) => {
    expect(decide({ kind: 'propose-field', field, text: 'x' }, true)).toEqual({ outcome: 'reject', reason: 'unknown_field' });
  });

  it.each([
    ['', 'text_empty'],
    ['   ', 'text_empty'],
    [7, 'text_not_text'],
    ['a'.repeat(201), 'text_too_long'],
    ['my password is abc', 'text_unsafe'],
  ])('rejects the text %j before any card is shown', (text, reason) => {
    expect(decide({ kind: 'propose-field', field: 'review.court-name', text }, true)).toEqual({ outcome: 'reject', reason });
  });

  it('always asks before saving a field, and never without authorised assistance', () => {
    expect(decide({ kind: 'save-field', field: 'review.court-name' }, true)).toEqual({ outcome: 'confirm' });
    expect(decide({ kind: 'save-field', field: 'review.court-name' }, false)).toEqual({
      outcome: 'reject',
      reason: 'assistance_not_authorised',
    });
    expect(decide({ kind: 'save-field', field: 'review.nope' }, true)).toEqual({ outcome: 'reject', reason: 'unknown_field' });
  });

  it('has no save for the draft box, because the page saves that itself', () => {
    expect(decide({ kind: 'save-field', field: 'employment.draft-response' }, true)).toEqual({ outcome: 'reject', reason: 'field_not_savable' });
  });
});
