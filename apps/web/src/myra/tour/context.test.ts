import { describe, expect, it } from 'vitest';
import type { TourEvent } from './controller';
import { tourContext } from './context';

const verified: TourEvent = {
  type: 'verified',
  tour: 'site_tour',
  index: 1,
  total: 8,
  stopId: 'document_review',
  title: 'Document review',
  narration: 'Check what the review found. Each detail shows the page it came from.',
  language: 'en',
};

describe('what Myra is told about the tour', () => {
  it('names the verified stop and tells her to narrate only that stop, in her own words', () => {
    const text = tourContext(verified)!;
    expect(text).toContain('Tour stop 2 of 8');
    expect(text).toContain('"Document review"');
    expect(text).toContain('the app verified');
    expect(text).toContain(verified.type === 'verified' ? verified.narration : '');
    expect(text).toMatch(/narrate only this stop/i);
    expect(text).toMatch(/do not (describe|read)/i);
  });

  it('says in which language the narration is written', () => {
    expect(tourContext({ ...verified, language: 'es' } as TourEvent)).toMatch(/Spanish/);
    expect(tourContext(verified)).toMatch(/English/);
  });

  it('says a finished tour changed nothing', () => {
    const text = tourContext({ type: 'ended', tour: 'site_tour', reason: 'completed', atStop: 8, detail: null })!;
    expect(text).toMatch(/finished/i);
    expect(text).toMatch(/nothing was changed/i);
  });

  it('says who stopped it, and that no later stop happened', () => {
    expect(tourContext({ type: 'ended', tour: 'site_tour', reason: 'stopped', atStop: 3, detail: null })).toMatch(/person stopped the tour/i);
    expect(tourContext({ type: 'ended', tour: 'site_tour', reason: 'guidance-off', atStop: 3, detail: null })).toMatch(/turned guidance off/i);
    for (const reason of ['stopped', 'guidance-off'] as const) {
      expect(tourContext({ type: 'ended', tour: 'site_tour', reason, atStop: 3, detail: null })).toMatch(/do not (describe|say)/i);
    }
  });

  it('says a failed stop was not shown, and what the app could not confirm', () => {
    const text = tourContext({ type: 'ended', tour: 'site_tour', reason: 'failed', atStop: 2, detail: 'The app could not confirm that Document review opened.' })!;
    expect(text).toContain('stop 2');
    expect(text).toContain('could not confirm that Document review opened');
    expect(text).toMatch(/do not say/i);
  });

  it('says nothing about a tour that ended because the session ended, urgent help opened or another tour started', () => {
    for (const reason of ['session-ended', 'urgent', 'replaced'] as const) {
      expect(tourContext({ type: 'ended', tour: 'site_tour', reason, atStop: 1, detail: null })).toBeNull();
    }
  });
});
