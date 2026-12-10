/**
 * The response letter (owner report, 2026-12-10): it only listed the corrected
 * values. It must explain a discrepancy only when the person says the notice is
 * wrong, ask for what they want, and invent nothing. All values are made up.
 */
import { describe, expect, it } from 'vitest';
import type { FieldView } from './extractionTypes';
import { composeLetter, type LetterChoices } from './responseLetter';

const field = (id: string, key: FieldView['key'], originalValue: string | null, correctedValue: string | null, state?: FieldView['state']): FieldView =>
  ({
    id,
    key,
    state: state ?? (correctedValue === null ? 'confirmed' : 'corrected'),
    originalValue,
    correctedValue,
    source: null,
  }) as FieldView;

const org = field('f1', 'organization-name', 'Example Widgets Co.', 'Placeholder Paper Co.');
const date = field('f2', 'stated-date', 'March 3, 2026', 'June 1, 2020');
const both: LetterChoices = { reasons: { f1: 'notice-wrong', f2: 'notice-wrong' }, outcome: 'correct-records' };

describe('composing the response letter', () => {
  it('writes nothing until every correction has a reason and an outcome is chosen', () => {
    expect(composeLetter([org, date], { reasons: {}, outcome: undefined }, 'en')).toBeNull();
    expect(composeLetter([org, date], { reasons: { f1: 'notice-wrong' }, outcome: 'correct-records' }, 'en')).toBeNull();
    expect(composeLetter([org, date], { ...both, outcome: undefined }, 'en')).toBeNull();
    expect(composeLetter([], both, 'en')).toBeNull();
  });

  it('explains two discrepancies with the original and corrected values and asks for the fix', () => {
    const letter = composeLetter([org, date], both, 'en')!;
    expect(letter).toMatch(/^Subject: Request to correct inaccurate information\n\nDear Sir or Madam,/);
    expect(letter).toContain('I identified 2 inaccuracies that I would like to bring to your attention.');
    expect(letter).toContain('Organization name\n- Originally listed: Example Widgets Co.\n- Corrected information: Placeholder Paper Co.');
    expect(letter).toContain('Date stated in the document\n- Originally listed: March 3, 2026\n- Corrected information: June 1, 2020');
    expect(letter).toContain('update your records accordingly, and send me written confirmation once the corrections have been made.');
    expect(letter).toMatch(/Sincerely,\n\[Your name\]$/);
  });

  it('claims no mistake in the notice when it was only read wrongly on screen', () => {
    const letter = composeLetter([org], { reasons: { f1: 'read-wrong' }, outcome: 'send-copy' }, 'en')!;
    expect(letter).toContain('Organization name: Placeholder Paper Co.');
    expect(letter).not.toContain('Example Widgets');
    expect(letter).not.toMatch(/inaccura|discrepanc|Originally listed/i);
    expect(letter).toContain('Please send me a copy of the information you relied on');
  });

  it('never invents an original value for a detail the person supplied', () => {
    const added = field('f3', 'court-name', null, 'Sample County Court', 'corrected');
    const letter = composeLetter([added], { reasons: {}, outcome: 'more-time' }, 'en')!;
    expect(letter).toContain('I am also providing:\n- Court name: Sample County Court');
    expect(letter).not.toMatch(/Originally listed|inaccura/i);
    expect(letter).toContain('additional time to review this matter');
  });

  it('leaves unconfirmed details out and states no legal claim or deadline', () => {
    const unread = field('f4', 'case-number', 'FAKE-1', null, 'extracted' as FieldView['state']);
    const letter = composeLetter([org, date, unread], both, 'en')!;
    expect(letter).not.toContain('FAKE-1');
    expect(letter).not.toMatch(/\b(law|FCRA|rights?|deadline|within \d+|days|verified|proof|attached)\b/i);
  });

  it('writes the same letter in Spanish, leaving the person’s values as they are', () => {
    const letter = composeLetter([org, date], both, 'es')!;
    expect(letter).toMatch(/^Asunto: Solicitud para corregir información inexacta\n\nA quien corresponda:/);
    expect(letter).toContain('encontré 2 errores que deseo señalar a su atención.');
    expect(letter).toContain('Nombre de la organización\n- Como aparecía originalmente: Example Widgets Co.\n- Información correcta: Placeholder Paper Co.');
    expect(letter).toContain('- Información correcta: June 1, 2020');
    expect(letter).toContain('actualicen sus registros y me envíen confirmación por escrito');
    expect(letter).toMatch(/Atentamente,\n\[Su nombre\]$/);
  });

  it('follows a repeated edit: the latest correction replaces the earlier one', () => {
    const again = field('f2', 'stated-date', 'March 3, 2026', 'June 2, 2020');
    const letter = composeLetter([org, again], both, 'en')!;
    expect(letter).toContain('Corrected information: June 2, 2020');
    expect(letter).not.toContain('June 1, 2020');
    expect(letter).toContain('Originally listed: March 3, 2026');
  });

  it('treats a correction back to the original as no discrepancy', () => {
    const back = field('f1', 'organization-name', 'Example Widgets Co.', 'Example Widgets Co.');
    const letter = composeLetter([back], { reasons: {}, outcome: 'let-know' }, 'en')!;
    expect(letter).toContain('Organization name: Example Widgets Co.');
    expect(letter).not.toMatch(/inaccura|Originally listed/i);
  });
});
