/**
 * Package B (owner approved 2026-12-07). Referrals for the eight requested legal
 * topics and the gaps. Every address was opened and read on 2026-12-08.
 */
import { describe, expect, it } from 'vitest';
import { REFERRAL_PAGES, REFERRAL_TOPICS, TOPIC_COPY, referralPagesFor } from './topicReferrals';

/** The only sites a referral may point at: courts, agencies and the national hotline. */
const CHECKED_HOSTS = [
  'childsupport.georgia.gov',
  'dhhs.ne.gov',
  'gcfv.georgia.gov',
  'georgiacourts.gov',
  'nebraskajudicial.gov',
  'www.gapubdef.org',
  'gaprobate.gov',
  'www.thehotline.org',
  'espanol.thehotline.org',
  'www.dol.gov',
  'www.consumerfinance.gov',
  'www.ada.gov',
  'www.usa.gov',
  'www.justice.gov',
  'www.uscis.gov',
];

const REQUESTED = [
  'child-support',
  'custody',
  'juvenile',
  'protective-orders',
  'guardianship',
  'divorce',
  'debt',
  'disability',
] as const;

const jurisdictions = (topic: (typeof REFERRAL_TOPICS)[number]) =>
  referralPagesFor(topic).map((page) => page.jurisdiction);

describe('legal topic referrals', () => {
  it('covers the eight requested topics, the gaps and a catch-all', () => {
    expect(REFERRAL_TOPICS).toEqual([
      ...REQUESTED,
      'housing',
      'court-papers',
      'criminal',
      'immigration',
      'other',
    ]);
  });

  it('has an official page for every topic but the catch-all', () => {
    for (const topic of REFERRAL_TOPICS.filter((item) => item !== 'other')) {
      expect(referralPagesFor(topic).length, topic).toBeGreaterThan(0);
    }
    expect(referralPagesFor('other')).toEqual([]);
  });

  it('serves both Georgia and Nebraska, or the whole country, for each requested topic', () => {
    for (const topic of REQUESTED) {
      const found = jurisdictions(topic);
      expect(found.includes('US') || (found.includes('GA') && found.includes('NE')), topic).toBe(true);
    }
  });

  it('links only to the checked official sites over https, with one id each', () => {
    for (const page of REFERRAL_PAGES) {
      for (const resource of [page.en, page.es]) {
        const url = new URL(resource.url);
        expect(url.protocol, page.sourceId).toBe('https:');
        expect(CHECKED_HOSTS, page.sourceId).toContain(url.host);
      }
      expect(page.sourceId).toMatch(/^ref-[a-z0-9-]+$/);
    }
    const ids = REFERRAL_PAGES.map((page) => page.sourceId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('says what each page does and does not do, in both languages', () => {
    for (const page of REFERRAL_PAGES) {
      for (const resource of [page.en, page.es]) {
        for (const text of [resource.title, resource.official, resource.description, resource.bestFor, resource.limitation]) {
          expect(text.trim().length, page.sourceId).toBeGreaterThan(3);
        }
      }
      // A Spanish card that opens an English page says so.
      if (page.es.url === page.en.url) expect(page.es.pageNote, page.sourceId).toBe('Página en inglés.');
    }
  });

  it('names every topic and says honestly what the app cannot do', () => {
    for (const lang of ['en', 'es'] as const) {
      for (const topic of REFERRAL_TOPICS) {
        expect(TOPIC_COPY[lang][topic].label.length, topic).toBeGreaterThan(2);
        expect(TOPIC_COPY[lang][topic].note.length, topic).toBeGreaterThan(20);
      }
    }
    expect(TOPIC_COPY.en.other.note).toContain('I can’t explain this yet.');
    expect(TOPIC_COPY.en['court-papers'].note).toContain('cannot work out your deadline');
    expect(TOPIC_COPY.en.juvenile.note).toContain('Juvenile records are not searched.');
    expect(TOPIC_COPY.en['protective-orders'].note).toContain('call 911');
    // Shown for any custody wording, so it has to say what the pages are not about.
    expect(TOPIC_COPY.en.custody.note.startsWith(
      'These pages are about custody of children. If someone is being held by police or immigration, ask a lawyer or legal aid.',
    )).toBe(true);
    expect(TOPIC_COPY.es.custody.note.startsWith(
      'Estas páginas tratan sobre la custodia de los hijos. Si la policía o inmigración tiene detenida a una persona, consulte a un abogado o a la ayuda legal.',
    )).toBe(true);
  });
});
