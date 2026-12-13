import { describe, expect, it } from 'vitest';
import { LIVE_SECTIONS } from '../liveJourneyActions';
import { REFERRAL_TOPICS } from '../../legal/topicReferrals';
import {
  CONTROL_IDS,
  CONTROL_REGISTRY,
  TIER_POLICY,
  controlsForAction,
  currentSection,
  isControlId,
  lookupControl,
} from './registry';

describe('the control registry', () => {
  it('lists every control by a stable id, with no duplicates', () => {
    expect(new Set(CONTROL_IDS).size).toBe(CONTROL_IDS.length);
    expect(CONTROL_IDS.length).toBeGreaterThan(0);
    expect(Object.keys(CONTROL_REGISTRY).sort()).toEqual([...CONTROL_IDS].sort());
  });

  it('gives every control a plain English and Spanish label, a page rule and an explicit tier', () => {
    for (const id of CONTROL_IDS) {
      const control = lookupControl(id)!;
      expect(control.id).toBe(id);
      expect(control.label.en.trim().length).toBeGreaterThan(0);
      expect(control.label.es.trim().length).toBeGreaterThan(0);
      expect([0, 1]).toContain(control.tier);
      expect(id).toMatch(/^[a-z]+(\.[a-z-]+)+$/);
      if (control.pages !== 'any') {
        for (const page of control.pages) expect(Object.keys(LIVE_SECTIONS)).toContain(page);
      }
    }
  });

  it('knows only ids that were written down, never inherited property names', () => {
    for (const bad of ['', 'nope', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'nav.home ', 'NAV.HOME', 42, null, undefined, {}, ['nav.home']]) {
      expect(isControlId(bad)).toBe(false);
      expect(lookupControl(bad)).toBeUndefined();
    }
    expect(isControlId('nav.home')).toBe(true);
  });

  it('approves these controls, and only these, for pressing', () => {
    const pressable = controlsForAction('press').map((control) => control.id);
    expect(pressable.sort()).toEqual(
      [
        'docs.tab.employment',
        'docs.tab.review',
        // Case Review (deliberate change to this list): the new tab beside the other two document tabs.
        'docs.tab.case-review',
        'privacy.clear-preview',
        // Stage 2 (deliberate change to this list): moving through the document journey and opening a field's editor.
        'journey.next',
        'journey.back',
        'review.edit.organization-name',
        'review.edit.case-number',
        'review.edit.court-name',
        ...REFERRAL_TOPICS.map((topic) => `legal.topic.${topic}`),
      ].sort(),
    );
  });

  it('allows pointing at navigation, page regions and save buttons, which Myra never presses', () => {
    const pointable = controlsForAction('highlight').map((control) => control.id);
    expect(pointable).toEqual(expect.arrayContaining(['nav.home', 'nav.action-plan', 'plan.step-list', 'review.save-correction']));
    expect(controlsForAction('press').map((control) => control.id)).not.toContain('review.save-correction');
    expect(controlsForAction('press').map((control) => control.id)).not.toContain('nav.home');
  });

  it('puts the only pressable control that deletes data in tier 1', () => {
    expect(lookupControl('privacy.clear-preview')).toMatchObject({ tier: 1 });
    const tierOnePressable = controlsForAction('press').filter((control) => control.tier === 1);
    expect(tierOnePressable.map((control) => control.id)).toEqual(['privacy.clear-preview']);
  });

  it('requires every pressable control to name how its effect is read back', () => {
    for (const control of controlsForAction('press')) expect(control.verify).toBeDefined();
  });

  it('refuses to approve language, sign-in, account, consent, upload or sending controls', () => {
    for (const id of CONTROL_IDS) {
      expect(id).not.toMatch(/language|sign|account|consent|upload|send|copy|delete|password/);
    }
  });

  it('documents the tier policy in code', () => {
    expect(TIER_POLICY[0].confirmation).toMatch(/not authori[sz]ed/i);
    expect(TIER_POLICY[1].confirmation).toMatch(/always/i);
  });
});

describe('which page the person is on', () => {
  it.each([
    ['/dashboard', 'dashboard'],
    ['/dashboard/', 'dashboard'],
    ['/dashboard/review', 'document_review'],
    ['/dashboard/employment-notice', 'employment_notice'],
    ['/dashboard/action-plan', 'action_plan'],
    ['/dashboard/legal-support', 'legal_support'],
    ['/dashboard/court-records', 'court_records'],
    ['/dashboard/privacy', 'privacy'],
    ['/dashboard/assistant', 'myra'],
    ['/myra', 'myra'],
    // Deliberate change (owner live test December 13): Settings can be opened; nothing on it can be pressed.
    ['/dashboard/settings', 'settings'],
  ])('%s is %s', (path, section) => {
    expect(currentSection(path)).toBe(section);
  });

  it.each(['/', '/account', '/cases', '/legal', '/dashboard/live', '/dashboard/review/x'])(
    '%s is not a page Myra can name',
    (path) => {
      expect(currentSection(path)).toBeNull();
    },
  );
});

describe('stage 2 controls', () => {
  it('registers a point-only control for each sample-document type, tier 0', () => {
    for (const id of ['docs.type.employment-notice', 'docs.type.court-notice', 'docs.type.appointment-notice']) {
      expect(lookupControl(id)).toMatchObject({ tier: 0, pages: ['employment_notice'], actions: ['highlight'] });
    }
  });

  it('reads the journey back from its step, so next and back are verified by a change', () => {
    expect(lookupControl('journey.next')).toMatchObject({ tier: 0, actions: ['highlight', 'press'], verify: { kind: 'changed', anchor: 'journey.step' } });
    expect(lookupControl('journey.back')).toMatchObject({ tier: 0, actions: ['highlight', 'press'], verify: { kind: 'changed', anchor: 'journey.step' } });
    expect(lookupControl('journey.step')).toMatchObject({ actions: [] });
  });

  it('opens a field editor with a tier 0 press that is read back by the input appearing', () => {
    for (const key of ['organization-name', 'case-number', 'court-name']) {
      expect(lookupControl(`review.edit.${key}`)).toMatchObject({
        tier: 0,
        actions: ['highlight', 'press'],
        verify: { kind: 'appears', anchor: `review.input.${key}` },
      });
      expect(lookupControl(`review.input.${key}`)).toMatchObject({ actions: [] });
      expect(lookupControl(`review.field.${key}`)).toMatchObject({ actions: [] });
    }
  });

  it('keeps every save, copy and approval control out of the pressable set', () => {
    const pressable = controlsForAction('press').map((control) => control.id);
    for (const id of pressable) expect(id).not.toMatch(/save|approve|confirm|copy|submit|remove/);
    expect(pressable).not.toContain('review.save-correction');
  });

  it('has no pressable tier 1 control besides clearing demonstration data', () => {
    expect(controlsForAction('press').filter((control) => control.tier === 1).map((control) => control.id)).toEqual(['privacy.clear-preview']);
  });
});
