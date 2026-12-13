import { describe, expect, it, vi } from 'vitest';
import {
  LIVE_SECTIONS,
  describeLiveAction,
  dispatchLiveAction,
  isAllowedSection,
  liveJourneyTools,
  resolveSection,
  subscribeLiveAction,
} from './liveJourneyActions';

describe('live guided actions', () => {
  it('exposes only allowlisted sections and validates unknown values', () => {
    expect(Object.keys(LIVE_SECTIONS)).toEqual([
      'dashboard',
      'document_review',
      'employment_notice',
      'action_plan',
      'legal_support',
      'court_records',
      'privacy',
      'myra',
      // Case Review (deliberate change to this list): the practice case screen.
      'case_review',
      // Settings (deliberate change, owner live test December 13): opening the page only.
      'settings',
    ]);
    expect(isAllowedSection('document_review')).toBe(true);
    expect(isAllowedSection('external_url')).toBe(false);
    expect(isAllowedSection('')).toBe(false);
  });

  it('publishes client tool definitions with constrained parameters', () => {
    const tools = liveJourneyTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'navigate_to_section',
      'propose_draft_response',
      'propose_review_correction',
    ]);
    const navigate = tools[0] as { parameters: { properties: { section: { enum: string[] } } } };
    expect(navigate.parameters.properties.section.enum).toContain('legal_support');
    const draft = tools[1] as { parameters: { properties: { text: { maxLength: number } } } };
    expect(draft.parameters.properties.text.maxLength).toBe(4000);
  });

  it('dispatches a confirmed action to a subscriber and reports handling', () => {
    const seen: unknown[] = [];
    const unsubscribe = subscribeLiveAction((request) => {
      seen.push(request.action);
      return request.action.type === 'navigate';
    });
    try {
      expect(
        dispatchLiveAction({
          action: { type: 'navigate', section: 'privacy' },
          description: 'Open privacy',
        }),
      ).toBe(true);
      expect(seen).toEqual([{ type: 'navigate', section: 'privacy' }]);
      expect(describeLiveAction({ type: 'navigate', section: 'privacy' })).toBe('Open Privacy and your data');
    } finally {
      unsubscribe();
    }
  });

  it('refuses an action when no page can handle it', () => {
    expect(
      dispatchLiveAction({
        action: { type: 'add-to-draft', text: 'Fictional text' },
        description: 'Add to draft',
      }),
    ).toBe(false);
  });
});

describe('stage 2 card actions', () => {
  it('has a neutral description, because the card brings its own', () => {
    expect(describeLiveAction({ type: 'assist-card', card: { kind: 'workflow-advance' } })).toBe('Confirm an app action');
  });
});

describe('page names as people say them', () => {
  it.each([
    ['Action Plan', 'action_plan'],
    ['my next steps', 'action_plan'],
    ['the court records page', 'court_records'],
    ['Privacy & Security', 'privacy'],
    ['Document Assistance', 'employment_notice'],
    ['upload a document', 'employment_notice'],
    ['Settings', 'settings'],
    ['Plan de acción', 'action_plan'],
    ['Configuración', 'settings'],
    // Codex review of 05349bb: the same names with accents as separate combining marks.
    ['Configuracio\u0301n', 'settings'],
    ['Plan de accio\u0301n', 'action_plan'],
  ])('"%s" is %s', (name, section) => {
    expect(resolveSection(name)).toBe(section);
  });

  // Codex review of 2a6a2fa: punctuation and digits around a page name made it match.
  it.each(['account', 'external_url', 'https://example.test', '', 'delete my data', 'x'.repeat(80), 42, null, '//settings', 'settings://', 'settings123', 'settings/../privacy', '__proto__', 'constructor', 'toString'])(
    '%s is not a page',
    (name) => {
      expect(resolveSection(name)).toBeNull();
    },
  );
});
