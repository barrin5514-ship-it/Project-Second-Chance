import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LIVE_SECTIONS, liveJourneyTools } from '../liveJourneyActions';
import { controlsForAction } from './registry';
import { allLiveTools, assistTools } from './tools';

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

  it('lists all tools: the three existing ones, then the new ones', () => {
    expect(allLiveTools().map((tool) => tool['name'])).toEqual([
      ...liveJourneyTools().map((tool) => tool['name']),
      'highlight_control',
      'press_control',
      'get_page_state',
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
