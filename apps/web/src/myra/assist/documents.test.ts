import { describe, expect, it } from 'vitest';
import { DOCUMENT_TYPE_IDS, lookupDocumentType } from './documents';
import { lookupControl } from './registry';

describe('the document types Myra may select', () => {
  it('are the three the owner named, in this order', () => {
    expect([...DOCUMENT_TYPE_IDS]).toEqual(['court_hearing_notice', 'employment_notice', 'reentry_document']);
  });

  it('map onto the three sample-document kinds the app already offers', () => {
    expect(lookupDocumentType('court_hearing_notice')!.kind).toBe('court-notice');
    expect(lookupDocumentType('employment_notice')!.kind).toBe('employment-notice');
    expect(lookupDocumentType('reentry_document')!.kind).toBe('appointment-notice');
  });

  it('point at a registered control on the Document assistance page, tier 0', () => {
    for (const id of DOCUMENT_TYPE_IDS) {
      const control = lookupControl(lookupDocumentType(id)!.control)!;
      expect(control.tier).toBe(0);
      expect(control.pages).toEqual(['employment_notice']);
      expect(control.actions).toEqual(['highlight']);
    }
  });

  it('carry English and Spanish labels from the existing sample-document titles', () => {
    expect(lookupDocumentType('court_hearing_notice')!.label).toEqual({
      en: 'Court Hearing Notice (Fictional)',
      es: 'Aviso de audiencia judicial (ficticio)',
    });
    expect(lookupDocumentType('reentry_document')!.label.en).toBe('Reentry Appointment Notice (Fictional)');
    expect(lookupDocumentType('employment_notice')!.label.es).toMatch(/ficticio/);
  });

  it.each(['__proto__', 'constructor', 'appointment-notice', 'housing_notice', '', 3, null, undefined])('does not know %j', (value) => {
    expect(lookupDocumentType(value)).toBeUndefined();
  });
});
