/**
 * The tour script is data. These tests keep every stop inside the allow-list:
 * a section Myra may open, a control she may point at on that very page, and
 * narration made only of the app's own approved English and Spanish copy.
 */
import { describe, expect, it } from 'vitest';
import { en } from '../../i18n/messages/en';
import { es } from '../../i18n/messages/es';
import { LIVE_SECTIONS, isAllowedSection } from '../liveJourneyActions';
import { lookupControl } from '../assist/registry';
import { TOURS, TOUR_IDS, demoSeconds, isTourId, narrationFor, titleFor } from './script';

const allStops = Object.values(TOURS).flatMap((tour) => tour.stops);

describe('the tour script', () => {
  it('has the two tours: the website tour and the guided demo', () => {
    expect(TOUR_IDS).toEqual(['site_tour', 'guided_demo']);
    expect(Object.keys(TOURS)).toEqual(['site_tour', 'guided_demo']);
    expect(TOURS.site_tour.autoAdvance).toBe(false);
    expect(TOURS.guided_demo.autoAdvance).toBe(true);
    expect(isTourId('site_tour')).toBe(true);
    for (const bad of ['', 'demo', '__proto__', 'constructor', 'toString', 42, null, undefined, {}]) expect(isTourId(bad)).toBe(false);
  });

  it('walks the eight authorised sections in a sensible order', () => {
    expect(TOURS.site_tour.stops.map((stop) => stop.id)).toEqual([
      'dashboard',
      'document_review',
      'employment_notice',
      'action_plan',
      'legal_support',
      'court_records',
      'privacy',
      'myra',
    ]);
    // The sections Myra may open, each visited once. Case Review is deliberately not a tour stop (a deliberate change to this test):
    // it needs a stored practice case, so the tour never opens it.
    // Settings (deliberate change, December 13) is opened only when asked for, never as a tour stop.
    expect(TOURS.site_tour.stops.map((stop) => stop.section)).toEqual(
      Object.keys(LIVE_SECTIONS).filter((name) => name !== 'case_review' && name !== 'settings'),
    );
  });

  it('gives every stop a unique id, in every tour', () => {
    for (const tour of Object.values(TOURS)) {
      expect(new Set(tour.stops.map((stop) => stop.id)).size).toBe(tour.stops.length);
    }
  });

  it('opens only allow-listed sections and points only at registered, pointable controls on that page', () => {
    expect(allStops.length).toBeGreaterThan(10);
    for (const stop of allStops) {
      if (stop.section !== null) expect(isAllowedSection(stop.section)).toBe(true);
      if (stop.control !== null) {
        const control = lookupControl(stop.control);
        expect(control, `${stop.id}: ${stop.control}`).toBeDefined();
        expect(control!.actions).toContain('highlight');
        // A control may only be pointed at on a page where it exists.
        expect(stop.section, `${stop.id} points at a control without a page`).not.toBeNull();
        if (control!.pages !== 'any') expect(control!.pages).toContain(stop.section);
      }
    }
  });

  it('never points at a control that saves, edits or deletes during a tour', () => {
    for (const stop of allStops) {
      if (stop.control !== null) expect(lookupControl(stop.control)!.tier).toBe(0);
    }
  });

  it('has narration in both languages for every stop, built from approved app copy and short enough to say', () => {
    const leaves = (value: unknown, found: Set<string> = new Set()): Set<string> => {
      if (typeof value === 'string') found.add(value);
      else if (Array.isArray(value)) for (const item of value) leaves(item, found);
      else if (value !== null && typeof value === 'object') for (const item of Object.values(value)) leaves(item, found);
      return found;
    };
    const approved = { en: leaves(en), es: leaves(es) };
    for (const stop of allStops) {
      for (const [lang, catalog] of [['en', en], ['es', es]] as const) {
        const parts = stop.narration(catalog);
        expect(parts.length, `${stop.id} ${lang}`).toBeGreaterThan(0);
        for (const part of parts) {
          expect(part.trim().length).toBeGreaterThan(0);
          // Every part is one whole string from this language's catalog (a heading may carry one added full stop).
          expect(approved[lang].has(part) || approved[lang].has(part.replace(/.$/, '')), `${stop.id} ${lang}: ${part}`).toBe(true);
        }
        const text = narrationFor(stop, lang);
        expect(text.length).toBeGreaterThan(20);
        expect(text.length).toBeLessThan(700);
        expect(titleFor(stop, lang).trim().length).toBeGreaterThan(0);
      }
      expect(narrationFor(stop, 'es')).not.toBe(narrationFor(stop, 'en'));
    }
  });

  it('never narrates a promise, a legal conclusion or a claim that the live avatar did not start', () => {
    for (const stop of allStops) {
      for (const lang of ['en', 'es'] as const) {
        const text = narrationFor(stop, lang).toLowerCase();
        expect(text).not.toMatch(/you (will|are) eligible|you qualify|guarantee|your deadline is/);
        expect(text).not.toMatch(/no live avatar session (was )?started|no live avatar session started/);
      }
    }
  });
});

describe('the guided demo sequence', () => {
  it('runs introduction, dashboard, document assistance, action plan, legal help, then a wrap-up', () => {
    expect(TOURS.guided_demo.stops.map((stop) => stop.group)).toEqual([
      'intro',
      'dashboard',
      'documents',
      'documents',
      'plan',
      'legal',
      'wrap',
    ]);
    expect(TOURS.guided_demo.stops[0]!.section).toBeNull();
    expect(TOURS.guided_demo.stops.at(-1)!.section).toBeNull();
  });

  it('carries the timing hints: about 30 s dashboard, 90 s documents, 45 s plan, 30 s legal, 4 minutes in all', () => {
    const { total, byGroup } = demoSeconds();
    expect(byGroup.dashboard).toBe(30);
    expect(byGroup.documents).toBe(90);
    expect(byGroup.plan).toBe(45);
    expect(byGroup.legal).toBe(30);
    expect(total).toBe(240);
    expect(total).toBe(Object.values(byGroup).reduce((sum, seconds) => sum + seconds, 0));
  });
});
