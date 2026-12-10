import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LIVE_SECTIONS, liveJourneyTools } from '../liveJourneyActions';
import { DOCUMENT_TYPE_IDS } from './documents';
import { FIELD_IDS, lookupField } from './forms';
import { controlsForAction } from './registry';
import { allLiveTools, assistTools, stage2Tools } from './tools';
import { WORKFLOW_NAMES } from './workflows';

type Tool = {
  type: string;
  name: string;
  description: string;
  parameters: { type: string; properties: Record<string, { enum?: string[] }>; required?: string[] };
};
const tools = () => assistTools() as unknown as Tool[];
const byName = (name: string) => tools().find((tool) => tool.name === name)!;

describe('the Anam client tool definitions', () => {
  it('adds exactly the three assistance tools', () => {
    expect(tools().map((tool) => tool.name)).toEqual(['highlight_control', 'press_control', 'get_page_state']);
    for (const tool of tools()) {
      expect(tool.type).toBe('client');
      expect(tool.parameters.type).toBe('object');
    }
  });

  it('builds the control choices from the registry, so Myra can only name a listed id', () => {
    expect(byName('highlight_control').parameters.properties['control']!.enum).toEqual(
      controlsForAction('highlight').map((control) => control.id),
    );
    expect(byName('press_control').parameters.properties['control']!.enum).toEqual(
      controlsForAction('press').map((control) => control.id),
    );
    expect(byName('highlight_control').parameters.required).toEqual(['control']);
    expect(byName('press_control').parameters.required).toEqual(['control']);
    expect(byName('highlight_control').parameters.properties['control']!.enum).not.toContain('privacy.clear-status');
  });

  it('asks for nothing on a page read', () => {
    expect(byName('get_page_state').parameters.properties).toEqual({});
  });

  it('tells Myra to rely on the result status and never to claim an unverified action', () => {
    for (const tool of tools()) {
      expect(tool.description).toMatch(/status/i);
      expect(tool.description).toMatch(/done/);
    }
    expect(byName('press_control').description).toMatch(/confirm/i);
    expect(byName('get_page_state').description).toMatch(/not (turned on|authori[sz]ed)|only after/i);
  });

  it('keeps the section tool, with every allowlisted section, and the verified-result rule', () => {
    const navigate = (allLiveTools() as unknown as Tool[]).find((tool) => tool.name === 'navigate_to_section')!;
    expect(navigate.parameters.properties['section']!.enum).toEqual(Object.keys(LIVE_SECTIONS));
    expect(navigate.parameters.properties['section']!.enum).toContain('court_records');
    expect(navigate.description).toMatch(/status/i);
  });

  it('lists all tools: the three existing ones, the stage 1 ones, stage 2, then Case Review (deliberate change to this list)', () => {
    expect(allLiveTools().map((tool) => tool['name'])).toEqual([
      ...liveJourneyTools().map((tool) => tool['name']),
      'highlight_control',
      'press_control',
      'get_page_state',
      'select_document_type',
      'propose_field_value',
      'save_field_value',
      'workflow_start',
      'workflow_next',
      'workflow_status',
      'workflow_stop',
      'case_review_open',
      'case_review_status',
      'case_go_to_event',
      'case_highlight_evidence',
      'case_explain_event',
    ]);
  });

  it('is copied exactly into the owner steps document', () => {
    const doc = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../docs/planning/MYRA-ASSIST-PERSONA-OWNER-STEPS-2026-12-09.md'),
      'utf8',
    ).replace(/\r\n/g, '\n');
    for (const tool of allLiveTools()) {
      if (tool['name'] === 'propose_draft_response' || tool['name'] === 'propose_review_correction') continue;
      expect(doc).toContain(JSON.stringify(tool, null, 2));
    }
  });
});

describe('the stage 2 tool definitions', () => {
  const two = () => stage2Tools() as unknown as Tool[];
  const named = (name: string) => two().find((tool) => tool.name === name)!;

  it('adds exactly these seven client tools', () => {
    expect(two().map((tool) => tool.name)).toEqual([
      'select_document_type',
      'propose_field_value',
      'save_field_value',
      'workflow_start',
      'workflow_next',
      'workflow_status',
      'workflow_stop',
    ]);
    for (const tool of two()) {
      expect(tool.type).toBe('client');
      expect(tool.parameters.type).toBe('object');
    }
  });

  it('builds every choice from a registry, so Myra can only name something listed', () => {
    expect(named('select_document_type').parameters.properties['type']!.enum).toEqual([...DOCUMENT_TYPE_IDS]);
    expect(named('propose_field_value').parameters.properties['field']!.enum).toEqual([...FIELD_IDS]);
    expect(named('workflow_start').parameters.properties['workflow']!.enum).toEqual([...WORKFLOW_NAMES]);
    expect(named('save_field_value').parameters.properties['field']!.enum).toEqual(
      FIELD_IDS.filter((id) => lookupField(id)!.kind === 'correction'),
    );
    expect(named('save_field_value').parameters.properties['field']!.enum).not.toContain('employment.draft-response');
  });

  it('limits the proposed words to what the field allows, and requires them', () => {
    const text = named('propose_field_value').parameters.properties['text'] as { type: string; maxLength: number };
    expect(text).toMatchObject({ type: 'string', maxLength: 4000 });
    expect(named('propose_field_value').parameters.required).toEqual(['field', 'text']);
    expect(named('save_field_value').parameters.required).toEqual(['field']);
  });

  it('takes no arguments for next, status and stop', () => {
    for (const name of ['workflow_next', 'workflow_status', 'workflow_stop']) expect(named(name).parameters.properties).toEqual({});
  });

  it('tells Myra to rely on the status, and spells out the limits of each tool', () => {
    for (const tool of two()) {
      expect(tool.description).toMatch(/status/i);
      expect(tool.description).toMatch(/done/);
    }
    expect(named('propose_field_value').description).toMatch(/NOT saved/);
    expect(named('propose_field_value').description).toMatch(/only (words|what) the person (told|said|gave)/i);
    expect(named('propose_field_value').description).toMatch(/passwords/i);
    expect(named('save_field_value').description).toMatch(/confirm/i);
    expect(named('select_document_type').description).toMatch(/fictional|made-up|sample/i);
    expect(named('select_document_type').description).toMatch(/never (upload|read)/i);
    expect(named('workflow_next').description).toMatch(/previous step/i);
  });
});
