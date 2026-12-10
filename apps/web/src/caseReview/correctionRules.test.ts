import { describe, expect, it } from 'vitest';
import { checkCorrection, LABEL_MAX, NOTE_MAX } from './correctionRules';

const draft = (over: Partial<{ date: string; label: string; note: string }> = {}) => ({ date: '', label: '', note: '', ...over });
const problems = (value: ReturnType<typeof checkCorrection>) => (value.ok ? null : value.problems);

describe('what a person may write in a correction', () => {
  it('sends only the fields that were filled in', () => {
    expect(checkCorrection(draft({ date: '2026-03-11' }))).toEqual({ ok: true, input: { date: '2026-03-11' } });
    expect(checkCorrection(draft({ label: '  A corrected label  ', note: 'My note' }))).toEqual({
      ok: true,
      input: { label: 'A corrected label', note: 'My note' },
    });
  });

  it('has nothing to save when every field is empty', () => {
    expect(problems(checkCorrection(draft()))).toEqual({ form: 'nothing-to-save' });
    expect(problems(checkCorrection(draft({ label: '   ' })))).toEqual({ form: 'nothing-to-save' });
  });

  it('bounds the label and the note', () => {
    // Short words, so only the total length is under test (single long words have their own rule, CR-10).
    const ofLength = (length: number): string => 'ab '.repeat(Math.ceil(length / 3)).slice(0, length).replace(/ $/, 'x');
    expect(checkCorrection(draft({ label: ofLength(LABEL_MAX) })).ok).toBe(true);
    expect(problems(checkCorrection(draft({ label: ofLength(LABEL_MAX + 1) })))).toEqual({ label: 'too-long' });
    expect(checkCorrection(draft({ note: ofLength(NOTE_MAX) })).ok).toBe(true);
    expect(problems(checkCorrection(draft({ note: ofLength(NOTE_MAX + 1) })))).toEqual({ note: 'too-long' });
  });

  it('rejects control and bidirectional characters, but allows a line break in a note', () => {
    expect(problems(checkCorrection(draft({ label: 'a\u0000b' })))).toEqual({ label: 'unsafe-characters' });
    expect(problems(checkCorrection(draft({ label: 'a\u202eb' })))).toEqual({ label: 'unsafe-characters' });
    expect(problems(checkCorrection(draft({ label: 'two\nlines' })))).toEqual({ label: 'unsafe-characters' });
    expect(problems(checkCorrection(draft({ note: 'a\u2067b' })))).toEqual({ note: 'unsafe-characters' });
    expect(checkCorrection(draft({ note: 'line one\nline two' })).ok).toBe(true);
  });

  it('rejects text that looks like an identity or card number', () => {
    expect(problems(checkCorrection(draft({ note: 'my number is 123-45-6789' })))).toEqual({ note: 'looks-like-id-number' });
    expect(problems(checkCorrection(draft({ label: '123456789' })))).toEqual({ label: 'looks-like-id-number' });
    expect(problems(checkCorrection(draft({ note: 'card 4111 1111 1111 1111' })))).toEqual({ note: 'looks-like-id-number' });
    expect(problems(checkCorrection(draft({ note: 'card 4111-1111-1111-1111' })))).toEqual({ note: 'looks-like-id-number' });
    // A case number and a date are not identity numbers.
    expect(checkCorrection(draft({ note: 'Case 26-CR-0417 on 2026-03-11' })).ok).toBe(true);
  });

  it('accepts only a real calendar date', () => {
    expect(checkCorrection(draft({ date: '2026-02-28' })).ok).toBe(true);
    expect(problems(checkCorrection(draft({ date: '2026-02-30' })))).toEqual({ date: 'bad-date' });
    expect(problems(checkCorrection(draft({ date: '03/11/2026' })))).toEqual({ date: 'bad-date' });
    expect(problems(checkCorrection(draft({ date: '1800-01-01' })))).toEqual({ date: 'bad-date' });
  });

  it('reports every problem at once so the person can fix them together', () => {
    expect(problems(checkCorrection(draft({ date: 'nope', label: 'a\u0000', note: 'x'.repeat(NOTE_MAX + 1) })))).toEqual({
      date: 'bad-date',
      label: 'unsafe-characters',
      note: 'too-long',
    });
  });

  it('treats typographic dashes and quotes as plain ones, and refuses what the report cannot print (CR-05, CR-06)', () => {
    const ok = checkCorrection(draft({ note: 'Moved to 2026‑03‑02 – see “notice”.' }));
    expect(ok).toEqual({ ok: true, input: { note: 'Moved to 2026-03-02 - see "notice".' } });
    expect(problems(checkCorrection(draft({ note: 'mark؜mark' })))).toEqual({ note: 'unsafe-characters' });
    expect(problems(checkCorrection(draft({ note: 'id 123​45​6789' })))).toEqual({ note: 'unsafe-characters' });
    expect(problems(checkCorrection(draft({ label: 'hearing 中文' })))).toEqual({ label: 'unsafe-characters' });
    expect(problems(checkCorrection(draft({ label: 'hearing \u{1F600}' })))).toEqual({ label: 'unsafe-characters' });
    expect(checkCorrection(draft({ label: 'Audiencia aplazada ¿dónde?' }))).toEqual({
      ok: true,
      input: { label: 'Audiencia aplazada ¿dónde?' },
    });
  });

  it('sees ID-like numbers separated by non-breaking spaces (CR-07)', () => {
    expect(problems(checkCorrection(draft({ note: 'id 123 45 6789' })))).toEqual({ note: 'looks-like-id-number' });
    expect(problems(checkCorrection(draft({ note: 'card 4111 1111 1111 1111' })))).toEqual({ note: 'looks-like-id-number' });
    expect(problems(checkCorrection(draft({ label: 'id 123   45  6789' })))).toEqual({ label: 'looks-like-id-number' });
  });

  it('sends one canonical spacing, as the server stores it (CR-08)', () => {
    expect(checkCorrection(draft({ label: 'Marker  A  B', note: 'Room  4 east;   second  floor' }))).toEqual({
      ok: true,
      input: { label: 'Marker A B', note: 'Room 4 east; second floor' },
    });
  });

  it('sees ID-like and card-like numbers with any common separator, and allows dates and case numbers (CR-09)', () => {
    for (const note of [
      'id 123 - 45 - 6789', 'id 123--45--6789', 'id 123.45.6789', 'id 123/45/6789', 'id 123_45_6789',
      'id 123 / 456789', 'card 4111.1111.1111.1111', 'card 4111 - 1111 - 1111 - 1111', 'card 4111/1111/1111/1111',
    ]) {
      expect({ note, problems: problems(checkCorrection(draft({ note }))) }).toEqual({ note, problems: { note: 'looks-like-id-number' } });
    }
    for (const note of [
      'Hearing moved to 2026-03-02.', 'Hearing moved to 2026-03-02 3 times.', 'See FICT-CR-2027-0412 and 2027-0413.',
      'Call the clerk, room 4, floor 2.', 'Phone 555-123-4567.', 'Order dated 03/02/2027 and 2026.03.02.',
    ]) {
      expect({ note, ok: checkCorrection(draft({ note })).ok }).toEqual({ note, ok: true });
    }
  });

  it('refuses a single word longer than the report can print on one line (CR-10)', () => {
    expect(problems(checkCorrection(draft({ label: 'W'.repeat(41) })))).toEqual({ label: 'long-word' });
    expect(problems(checkCorrection(draft({ note: `see ${'W'.repeat(41)} here` })))).toEqual({ note: 'long-word' });
    expect(checkCorrection(draft({ label: 'W'.repeat(40) })).ok).toBe(true);
  });
});
