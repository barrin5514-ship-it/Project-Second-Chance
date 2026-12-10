import { describe, expect, it } from 'vitest';
import { FIELD_IDS, lookupField, validateFieldText } from './forms';
import { MAX_CORRECTION_CHARS } from '../../dashboard/extractionTypes';

describe('the field registry', () => {
  it('names exactly the fields Myra may fill, no more', () => {
    expect([...FIELD_IDS]).toEqual([
      'review.organization-name',
      'review.case-number',
      'review.court-name',
      'employment.draft-response',
    ]);
  });

  it('gives each field an English and a Spanish label and a limit', () => {
    for (const id of FIELD_IDS) {
      const spec = lookupField(id)!;
      expect(spec.label.en.length).toBeGreaterThan(2);
      expect(spec.label.es.length).toBeGreaterThan(2);
      expect(spec.maxLength).toBeGreaterThan(0);
    }
  });

  it('keeps a review correction as long as the page itself allows', () => {
    expect(lookupField('review.court-name')!.maxLength).toBe(MAX_CORRECTION_CHARS);
    expect(lookupField('employment.draft-response')!.maxLength).toBe(4000);
  });

  it.each(['__proto__', 'constructor', 'review.stated-date', 'review.quoted-passage', 'password', '', 7, null, undefined, {}])(
    'does not know the field %j',
    (id) => {
      expect(lookupField(id)).toBeUndefined();
    },
  );
});

describe('checking text Myra proposes', () => {
  const court = () => lookupField('review.court-name')!;
  const draft = () => lookupField('employment.draft-response')!;

  it('keeps the words as given, trimmed', () => {
    expect(validateFieldText(court(), '  Fictional County Court  ')).toEqual({ ok: true, value: 'Fictional County Court' });
  });

  it.each([undefined, null, 42, {}, ['x']])('rejects a non-text value %j', (text) => {
    expect(validateFieldText(court(), text)).toEqual({ ok: false, reason: 'not_text' });
  });

  it.each(['', '   ', '\n\t'])('rejects empty text %j', (text) => {
    expect(validateFieldText(court(), text)).toEqual({ ok: false, reason: 'empty' });
  });

  it('rejects text over the field limit, and accepts text at the limit', () => {
    expect(validateFieldText(court(), 'a'.repeat(MAX_CORRECTION_CHARS + 1))).toEqual({ ok: false, reason: 'too_long' });
    expect(validateFieldText(court(), 'a'.repeat(MAX_CORRECTION_CHARS))).toMatchObject({ ok: true });
    expect(validateFieldText(draft(), 'a'.repeat(4001))).toEqual({ ok: false, reason: 'too_long' });
  });

  it('keeps a single-line field to one line, and lets the draft have several', () => {
    expect(validateFieldText(court(), 'one\ntwo')).toEqual({ ok: false, reason: 'unsafe' });
    expect(validateFieldText(draft(), 'one\n\ntwo')).toMatchObject({ ok: true });
  });

  it.each([
    ['a Social Security number', 'My number is 123-45-6789'],
    ['nine digits in a row', 'ref 123456789'],
    ['a card number', '4111 1111 1111 1111'],
    ['a password', 'my password is hunter2'],
    ['a passcode', 'Passcode 1234'],
    ['a control character', 'Court\u0007Name'],
    ['a text-direction override', 'Court \u202Ename'],
  ])('rejects %s', (_label, text) => {
    expect(validateFieldText(draft(), text)).toEqual({ ok: false, reason: 'unsafe' });
  });

  it('accepts an ordinary case number with letters and dashes', () => {
    expect(validateFieldText(lookupField('review.case-number')!, '2026-CR-001234')).toEqual({ ok: true, value: '2026-CR-001234' });
  });
});

describe('line endings', () => {
  it('turns Windows line endings into plain ones in a draft addition', () => {
    expect(validateFieldText(lookupField('employment.draft-response')!, 'one\r\ntwo')).toEqual({ ok: true, value: 'one\ntwo' });
  });
});
