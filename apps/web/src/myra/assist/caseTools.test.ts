/** The Case Review tools: their definitions, the tier policy that governs them, their card wording and their control ids. */
import { describe, expect, it } from 'vitest';
import { describeAssistCard } from './describe';
import { decide, type AssistRequest } from './policy';
import { controlLabel, controlsForAction, lookupControl } from './registry';
import { allLiveTools, caseTools } from './tools';

type Tool = {
  type: string;
  name: string;
  description: string;
  parameters: { type: string; properties: Record<string, { type?: string; maxLength?: number; pattern?: string }>; required?: string[] };
};
const tools = () => caseTools() as unknown as Tool[];
const named = (name: string) => tools().find((tool) => tool.name === name)!;

describe('the Case Review client tool definitions', () => {
  it('adds exactly these five client tools, after every earlier tool', () => {
    expect(tools().map((tool) => tool.name)).toEqual([
      'case_review_open',
      'case_review_status',
      'case_go_to_event',
      'case_highlight_evidence',
      'case_explain_event',
    ]);
    for (const tool of tools()) {
      expect(tool.type).toBe('client');
      expect(tool.parameters.type).toBe('object');
    }
    expect(allLiveTools().slice(-5).map((tool) => tool['name'])).toEqual(tools().map((tool) => tool.name));
  });

  it('takes no arguments to open or to read the status, and one bounded id for the others', () => {
    expect(named('case_review_open').parameters.properties).toEqual({});
    expect(named('case_review_status').parameters.properties).toEqual({});
    for (const [name, key] of [['case_go_to_event', 'event'], ['case_highlight_evidence', 'item'], ['case_explain_event', 'event']] as const) {
      expect(Object.keys(named(name).parameters.properties)).toEqual([key]);
      expect(named(name).parameters.properties[key]).toMatchObject({ type: 'string', maxLength: 64 });
      expect(named(name).parameters.required).toEqual([key]);
    }
  });

  it('tells Myra to rely on the result status, and spells out each limit', () => {
    for (const tool of tools()) {
      expect(tool.description).toMatch(/status/i);
      expect(tool.description).toMatch(/done/);
    }
    expect(named('case_review_open').description).toMatch(/Confirm/);
    expect(named('case_review_open').description).toMatch(/stored|saves|keeps/i);
    expect(named('case_review_status').description).toMatch(/no (page )?text/i);
    expect(named('case_review_status').description).toMatch(/event ids/i);
    expect(named('case_explain_event').description).toMatch(/on (the person's )?screen/i);
    for (const tool of tools()) expect(tool.description).toMatch(/Let Myra guide me around the site/);
  });

  it('never invites Myra to give legal advice, predict an outcome or read a document aloud', () => {
    for (const tool of tools()) {
      expect(tool.description).not.toMatch(/\b(advice|outcome|win|guilty|illegal|violation|entitled|guarantee)\b/i);
    }
    expect(named('case_explain_event').description).toMatch(/does not give you|never gives you|you do not receive/i);
  });
});

describe('the tier policy for Case Review requests', () => {
  const unauthorised: AssistRequest[] = [
    { kind: 'case-open' },
    { kind: 'case-status' },
    { kind: 'case-go-to-event', event: 'ev-charging' },
    { kind: 'case-highlight-evidence', item: 'ev-charging' },
    { kind: 'case-explain-event', event: 'ev-charging' },
  ];

  it('rejects every Case Review request unless the person turned assistance on', () => {
    for (const request of unauthorised) {
      expect(decide(request, false), request.kind).toEqual({ outcome: 'reject', reason: 'assistance_not_authorised' });
    }
  });

  it('always asks before opening the case, because that stores a record', () => {
    expect(decide({ kind: 'case-open' }, true)).toEqual({ outcome: 'confirm' });
  });

  it('runs reading and pointing without a card once assistance is on', () => {
    for (const request of unauthorised.slice(1)) expect(decide(request, true), request.kind).toEqual({ outcome: 'run' });
  });

  it('rejects an id that is not plain text of a sensible size', () => {
    for (const bad of ['', 'a b', '../x', 'x'.repeat(65), 'a"]', 5, null, undefined, { id: 'x' }]) {
      expect(decide({ kind: 'case-go-to-event', event: bad }, true), String(bad)).toEqual({ outcome: 'reject', reason: 'unknown_case_item' });
      expect(decide({ kind: 'case-highlight-evidence', item: bad }, true)).toEqual({ outcome: 'reject', reason: 'unknown_case_item' });
      expect(decide({ kind: 'case-explain-event', event: bad }, true)).toEqual({ outcome: 'reject', reason: 'unknown_case_item' });
    }
  });
});

describe('the Case Review card and control ids', () => {
  it('describes the open card plainly in both languages, and says it stores a practice case', () => {
    const en = describeAssistCard({ kind: 'case-review-open' }, 'en');
    const es = describeAssistCard({ kind: 'case-review-open' }, 'es');
    expect(en).toMatch(/practice case/i);
    expect(en).toMatch(/save|keep|store/i);
    expect(es).toMatch(/caso de práctica/i);
    expect(es).not.toBe(en);
  });

  it('lists the report and timeline controls for pointing only, and never for pressing', () => {
    for (const id of ['case.timeline', 'case.report.preview', 'case.report.approve']) {
      const spec = lookupControl(id)!;
      expect(spec, id).toBeDefined();
      expect(spec.pages).toEqual(['case_review']);
      expect(spec.actions).toEqual(['highlight']);
    }
    expect(lookupControl('case.report.approve')!.tier).toBe(1);
    expect(controlsForAction('press').map((control) => control.id).filter((id) => id.startsWith('case.'))).toEqual([]);
  });

  it('keeps the read-back anchors out of anything Myra can name', () => {
    for (const id of ['case.state', 'case.open']) expect(lookupControl(id)!.actions).toEqual([]);
  });

  it('adds the Case Review tab beside the other document tabs, pointable and pressable', () => {
    const spec = lookupControl('docs.tab.case-review')!;
    expect(spec.actions).toEqual(['highlight', 'press']);
    expect(spec.verify).toEqual({ kind: 'current' });
    expect(spec.pages).toContain('case_review');
  });

  it('names a pointed-at event or evidence in the person language, without any of its content', () => {
    expect(controlLabel('case.event.ev-charging', 'en')).toBe('An event in the Case Review timeline');
    expect(controlLabel('case.evidence.ev-charging', 'es')).toMatch(/página|papel/i);
    expect(controlLabel('case.event.ev-charging', 'en')).not.toContain('ev-charging');
    expect(controlLabel('nav.home', 'en')).toBe('Dashboard in the menu');
    expect(controlLabel('nope', 'en')).toBeUndefined();
  });
});
