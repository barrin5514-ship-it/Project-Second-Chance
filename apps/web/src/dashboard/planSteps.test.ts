import { describe, expect, it } from 'vitest';
import { buildActionPlan } from './planSteps';
import { syntheticEmploymentNotice, syntheticUnsupportedNotice, syntheticUpgradeNotice } from './extractionClient';
import type { ExtractionLoad, ReadyExtraction } from './extractionTypes';

const GENERAL = ['keep-original', 'court-records', 'qualified-help', 'prepare-reply', 'send-reply', 'save-resource'];

function ids(load: ExtractionLoad): string[] {
  return buildActionPlan(load).map((step) => step.id);
}

function loaded(extraction: ReadyExtraction): ExtractionLoad {
  return { kind: 'loaded', extraction };
}

describe('buildActionPlan', () => {
  it('has no steps while the review is still loading', () => {
    expect(buildActionPlan({ kind: 'loading' })).toEqual([]);
  });

  it('asks for the review first when nothing has been reviewed, then the general steps', () => {
    expect(ids({ kind: 'none' })).toEqual(['start-review', ...GENERAL]);
  });

  it('builds personal steps from the reviewed sample notice', () => {
    const steps = buildActionPlan(loaded(syntheticEmploymentNotice()));
    expect(steps.map((s) => s.id)).toEqual([
      'check-details',
      'find-case-number',
      'read-pages',
      'compare-dates',
      ...GENERAL,
    ]);
    const byId = Object.fromEntries(steps.map((s) => [s.id, s]));
    expect(byId['check-details']!.title).toBe('Check the 3 details Myra found');
    expect(byId['find-case-number']!.title).toBe('Look for the case or reference number yourself');
    expect(byId['read-pages']!.title).toBe('Read pages 2 and 3 yourself');
    for (const id of ['check-details', 'find-case-number', 'read-pages', 'compare-dates']) {
      expect(byId[id]!.origin).toBe('your-review');
    }
    for (const id of GENERAL) expect(byId[id]!.origin).toBe('general');
  });

  it('keeps the checking step after every found detail is checked, so it can show as done', () => {
    const notice = syntheticEmploymentNotice();
    notice.fields = notice.fields.map((f) =>
      f.state === 'extracted' ? { ...f, state: 'confirmed' as const } : f,
    );
    const check = buildActionPlan(loaded(notice)).find((s) => s.id === 'check-details');
    expect(check?.title).toBe('Check the details Myra found');
  });

  it('offers a reply and its sending as separate steps for an employment notice', () => {
    const steps = buildActionPlan({ kind: 'none' }, 'en', 'employment-notice');
    const byId = Object.fromEntries(steps.map((s) => [s.id, s]));
    expect(byId['prepare-reply']?.detail).toMatch(/does not send it/i);
    expect(byId['send-reply']?.detail).toMatch(/cannot send anything/i);
    expect(byId['attend-court']).toBeUndefined();
  });

  it('offers court attendance, not a reply, for a court notice', () => {
    const found = buildActionPlan({ kind: 'none' }, 'en', 'court-notice').map((s) => s.id);
    expect(found).toContain('attend-court');
    expect(found).not.toContain('prepare-reply');
    expect(found).not.toContain('send-reply');
  });

  it('offers neither a reply nor court attendance for an appointment notice', () => {
    const found = buildActionPlan({ kind: 'none' }, 'en', 'appointment-notice').map((s) => s.id);
    expect(found).not.toContain('attend-court');
    expect(found).not.toContain('send-reply');
    expect(found).toContain('save-resource');
  });

  it('uses singular wording for one detail and one page', () => {
    const notice = syntheticEmploymentNotice();
    notice.fields = notice.fields.filter((f) => f.key === 'organization-name');
    notice.pages = [
      { page: 1, state: 'text' },
      { page: 2, state: 'image-only' },
    ];
    const steps = buildActionPlan(loaded(notice));
    expect(steps.find((s) => s.id === 'check-details')?.title).toBe('Check the 1 detail Myra found');
    expect(steps.find((s) => s.id === 'read-pages')?.title).toBe('Read page 2 yourself');
  });

  it('never states a deadline, eligibility or outcome in any step', () => {
    const loads: ExtractionLoad[] = [
      { kind: 'none' },
      loaded(syntheticEmploymentNotice()),
      { kind: 'loaded', extraction: syntheticUnsupportedNotice() },
    ];
    for (const load of loads) {
      for (const step of buildActionPlan(load)) {
        const text = `${step.title} ${step.detail}`;
        expect(text).not.toMatch(/\b(you are eligible|you qualify|you will|guarantee|due by|deadline is|days to respond)\b/i);
      }
    }
    const compare = buildActionPlan(loaded(syntheticEmploymentNotice())).find((s) => s.id === 'compare-dates')!;
    expect(compare.detail).toMatch(/does not work out deadlines/i);
  });

  it('offers typing details by hand, labelled as not independently verified, for a document with no readable text', () => {
    const steps = buildActionPlan({ kind: 'loaded', extraction: syntheticUnsupportedNotice() });
    expect(steps.map((s) => s.id)).toEqual(['read-yourself', 'manual-entry', ...GENERAL]);
    const manual = steps.find((s) => s.id === 'manual-entry')!;
    expect(manual.status).toBe('to-do');
    expect(manual.link).toBe('review');
    expect(manual.detail).toMatch(/not independently verified/i);
    expect(manual.detail).not.toMatch(/not available/i);
    expect(steps.filter((s) => s.status === 'pending-owner-decision')).toHaveLength(0);
  });

  it('points back to the review after a reader update and never reuses old results', () => {
    const steps = buildActionPlan({ kind: 'upgrade-invalidated', notice: syntheticUpgradeNotice() });
    expect(steps.map((s) => s.id)).toEqual(['rerun-review', ...GENERAL]);
    expect(steps[0]!.title).toMatch(/earlier review/i);
  });

  it.each(['stale', 'deleted', 'unavailable'] as const)('falls back to general steps when the review is %s', (kind) => {
    const steps = buildActionPlan({ kind });
    expect(steps.map((s) => s.id)).toEqual(['review-unavailable', ...GENERAL]);
    expect(steps[0]!.detail).toMatch(/only general steps/i);
  });

  it('links steps only to in-app pages', () => {
    const steps = buildActionPlan(loaded(syntheticEmploymentNotice()));
    expect(steps.find((s) => s.id === 'check-details')?.link).toBe('review');
    expect(steps.find((s) => s.id === 'court-records')?.link).toBe('court-records');
    expect(steps.find((s) => s.id === 'qualified-help')?.link).toBeUndefined();
  });
});
