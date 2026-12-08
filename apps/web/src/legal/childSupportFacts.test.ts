/**
 * Package C (owner approved 2026-12-07). Short notes taken only from four
 * official Georgia and Nebraska pages read on 2026-12-08.
 */
import { describe, expect, it } from 'vitest';
import { CHILD_SUPPORT_NOTES, CHILD_SUPPORT_SOURCES, NOTE_SUBJECTS } from './childSupportFacts';

const PAGES = {
  'ga-review': 'https://childsupport.georgia.gov/my-case/review-modification-support-order',
  'ga-fatherhood': 'https://childsupport.georgia.gov/programs-services/fatherhood-program',
  'ne-review': 'https://dhhs.ne.gov/Pages/Child-Support-Review-and-Modification.aspx',
  'ne-paying': 'https://dhhs.ne.gov/Pages/Child-Support-Parents-Who-Pay.aspx',
};

/** Every figure a note may use; each appears on its source page. */
const FIGURES: Record<string, readonly string[]> = {
  'ga-review': ['100', '1,000', '36'],
  'ga-fatherhood': ['877-423-4746', '3'],
  'ne-review': ['877-631-9973', '2'],
  'ne-paying': ['19'],
};

describe('child support notes', () => {
  it('cites only the four checked official pages', () => {
    expect(Object.fromEntries(Object.entries(CHILD_SUPPORT_SOURCES).map(([id, page]) => [id, page.url]))).toEqual(PAGES);
    for (const note of CHILD_SUPPORT_NOTES) expect(Object.keys(PAGES)).toContain(note.source);
  });

  it('covers changing an order, past-due support and hardship in both states', () => {
    expect(NOTE_SUBJECTS).toEqual(['change', 'past-due', 'trouble']);
    for (const subject of NOTE_SUBJECTS) {
      for (const state of ['GA', 'NE'] as const) {
        const found = CHILD_SUPPORT_NOTES.filter((note) => note.subject === subject && note.source.startsWith(state.toLowerCase()));
        expect(found.length, `${state} ${subject}`).toBeGreaterThan(0);
      }
    }
  });

  it('uses no figure its source does not give, the same in both languages', () => {
    for (const note of CHILD_SUPPORT_NOTES) {
      const figures = (text: string) => (text.match(/\d[\d,-]*\d|\d/g) ?? []).sort();
      expect(figures(note.es), note.en).toEqual(figures(note.en));
      for (const figure of figures(note.en)) expect(FIGURES[note.source], note.en).toContain(figure);
    }
  });

  it('keeps the two facts people most need to hear exactly', () => {
    const english = CHILD_SUPPORT_NOTES.map((note) => note.en);
    expect(english).toContain('A review does not change support that is already past due.');
    expect(english).toContain(
      'Unpaid support does not go away when the child turns 19, or because of bankruptcy, jail or a move to another state.',
    );
  });

  it('never promises an outcome or works out an amount', () => {
    for (const note of CHILD_SUPPORT_NOTES) {
      expect(note.en).not.toMatch(/\byou (will|qualify|are eligible)\b|\byour (amount|payment) will\b/i);
    }
  });
});
