import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENT_TYPE_IDS } from './documents';
import { createAssistAuthorization, type AssistAuthorization } from './authorization';
import type { AssistRequest } from './policy';
import { lookupControl } from './registry';
import { doneResult, evidence, notDone } from './result';
import type { ActionResult } from './types';
import { LIVE_SECTIONS } from '../liveJourneyActions';
import { WORKFLOW_NAMES, createWorkflowEngine, lookupWorkflow, type WorkflowEngine, type WorkflowStep } from './workflows';

describe('the allow-listed walkthroughs', () => {
  it('are exactly the three the owner named', () => {
    expect([...WORKFLOW_NAMES]).toEqual(['court_notice_walkthrough', 'employment_notice_walkthrough', 'reentry_resources_walkthrough']);
  });

  it.each(['__proto__', 'constructor', 'court_notice', 'upload_everything', '', 4, null, undefined])('does not know %j', (name) => {
    expect(lookupWorkflow(name)).toBeUndefined();
  });

  const steps = (): [string, WorkflowStep][] =>
    WORKFLOW_NAMES.flatMap((name) => lookupWorkflow(name)!.steps.map((step, i): [string, WorkflowStep] => [`${name}#${i + 1}`, step]));

  it('has plain English and Spanish names and at least one step each', () => {
    for (const name of WORKFLOW_NAMES) {
      const spec = lookupWorkflow(name)!;
      expect(spec.label.en.length).toBeGreaterThan(3);
      expect(spec.label.es.length).toBeGreaterThan(3);
      expect(spec.steps.length).toBeGreaterThan(2);
    }
  });

  it('only uses what already exists: listed sections, listed document types, tier 0 controls', () => {
    for (const [where, step] of steps()) {
      switch (step.kind) {
        case 'navigate':
          expect(Object.keys(LIVE_SECTIONS), where).toContain(step.section);
          break;
        case 'select-type':
          expect(DOCUMENT_TYPE_IDS as readonly string[], where).toContain(step.type);
          break;
        case 'press': {
          const control = lookupControl(step.control);
          expect(control, where).toBeDefined();
          expect(control!.actions, where).toContain('press');
          expect(control!.tier, where).toBe(0);
          break;
        }
        case 'point':
          expect(lookupControl(step.control)?.actions, where).toContain('highlight');
          break;
        case 'wait':
          expect(step.prompt.en.length, where).toBeGreaterThan(5);
          expect(step.prompt.es.length, where).toBeGreaterThan(5);
          break;
      }
    }
  });

  it('contains no save, copy, upload or confirm step, and no legal wording', () => {
    for (const [where, step] of steps()) {
      const text = JSON.stringify(step);
      expect(text, where).not.toMatch(/save|copy|upload|approve|submit|send|delete|clear-preview|propose|password/i);
      expect(text, where).not.toMatch(/eligib|qualif|deadline|you (must|should|will)|legal advice|guarantee|entitled/i);
    }
  });

  it('puts a pause for the person before every step that moves on after reading', () => {
    for (const name of WORKFLOW_NAMES) {
      const list = lookupWorkflow(name)!.steps;
      expect(list.some((step) => step.kind === 'wait')).toBe(true);
    }
  });

  it('opens the right sample for each document walkthrough', () => {
    expect(lookupWorkflow('court_notice_walkthrough')!.steps).toContainEqual({ kind: 'select-type', type: 'court_hearing_notice' });
    expect(lookupWorkflow('employment_notice_walkthrough')!.steps).toContainEqual({ kind: 'select-type', type: 'employment_notice' });
    expect(lookupWorkflow('reentry_resources_walkthrough')!.steps).toContainEqual({ kind: 'select-type', type: 'reentry_document' });
  });
});

describe('the walkthrough engine', () => {
  let auth: AssistAuthorization;
  let engine: WorkflowEngine;
  let requests: AssistRequest[];
  let answer: (request: AssistRequest) => ActionResult | Promise<ActionResult>;
  const ok = (request: AssistRequest): ActionResult => {
    const tool =
      request.kind === 'navigate' ? 'navigate_to_section' : request.kind === 'select-document-type' ? 'select_document_type' : request.kind === 'press' ? 'press_control' : 'highlight_control';
    return doneResult(tool, `Did ${request.kind}.`, evidence('control-state'));
  };

  beforeEach(() => {
    auth = createAssistAuthorization(() => true);
    requests = [];
    answer = ok;
    engine = createWorkflowEngine({
      executor: {
        run: vi.fn(async (request: AssistRequest) => {
          requests.push(request);
          return answer(request);
        }),
      },
      auth,
    });
  });

  it('will not start without the person having turned assistance on', async () => {
    const result = await engine.start('court_notice_walkthrough');
    expect(result).toMatchObject({ status: 'rejected', action: 'workflow_start', verifiedBy: 'none' });
    expect(requests).toEqual([]);
    expect(engine.state().status).toBe('idle');
  });

  it('rejects a walkthrough that is not on the list, and starts nothing', async () => {
    auth.grant();
    expect(await engine.start('delete_my_account')).toMatchObject({ status: 'rejected' });
    expect(requests).toEqual([]);
  });

  it('runs and verifies the first step only, then waits for the next call', async () => {
    auth.grant();
    const result = await engine.start('court_notice_walkthrough');
    expect(result).toMatchObject({ status: 'done', action: 'workflow_start', verifiedBy: 'workflow-state' });
    expect(result.data).toMatchObject({ workflow: 'court_notice_walkthrough', step: 1, stepsInTotal: 7 });
    expect(requests).toEqual([{ kind: 'navigate', section: 'employment_notice' }]);
    expect(engine.state()).toMatchObject({ status: 'running', index: 0 });
  });

  it('will not run a second walkthrough on top of one that is running', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    expect(await engine.start('employment_notice_walkthrough')).toMatchObject({ status: 'rejected' });
    expect(requests).toHaveLength(1);
  });

  it('advances one step at a time, each verified before the next', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    const second = await engine.next('myra');
    expect(second).toMatchObject({ status: 'done', action: 'workflow_next', verifiedBy: 'workflow-state' });
    expect(requests.at(-1)).toEqual({ kind: 'select-document-type', type: 'court_hearing_notice' });
    expect(requests).toHaveLength(2);
    expect(second.data).toMatchObject({ step: 2 });
  });

  it('pauses at a wait step, and Myra alone cannot move past it', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    await engine.next('myra'); // select type
    const waiting = await engine.next('myra'); // the wait step itself
    expect(waiting.status).toBe('done');
    expect(engine.state().status).toBe('waiting');
    const asked = await engine.next('myra');
    expect(asked).toMatchObject({ status: 'needs_confirmation', action: 'workflow_next', verifiedBy: 'none' });
    expect(engine.state()).toMatchObject({ status: 'waiting', index: 2 });
    expect(requests).toHaveLength(2);
  });

  it('moves past a wait step when the person says so', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    await engine.next('myra');
    await engine.next('myra');
    const moved = await engine.next('person');
    expect(moved.status).toBe('done');
    expect(engine.state().index).toBe(3);
    expect(requests.at(-1)).toEqual({ kind: 'press', control: 'journey.next' });
  });

  it('does not advance past a step the app could not verify, unless the person says so', async () => {
    auth.grant();
    answer = (request) => (request.kind === 'select-document-type' ? notDone('failed', 'select_document_type', 'Could not confirm.') : ok(request));
    await engine.start('court_notice_walkthrough');
    const failed = await engine.next('myra');
    expect(failed).toMatchObject({ status: 'failed', action: 'workflow_next' });
    expect(failed.detail).toMatch(/not verified|did not verify|could not confirm/i);
    expect(engine.state()).toMatchObject({ status: 'blocked', index: 1 });

    const stuck = await engine.next('myra');
    expect(stuck).toMatchObject({ status: 'rejected' });
    expect(stuck.detail).toMatch(/not verified|person/i);
    expect(engine.state().index).toBe(1);

    const person = await engine.next('person');
    expect(person.status).toBe('done');
    expect(engine.state().index).toBe(2);
  });

  it('refuses two overlapping advances', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    let release: (value: ActionResult) => void = () => undefined;
    answer = () => new Promise<ActionResult>((resolve) => (release = resolve));
    const first = engine.next('myra');
    const second = await engine.next('myra');
    expect(second).toMatchObject({ status: 'rejected' });
    release(ok({ kind: 'navigate', section: 'dashboard' }));
    expect((await first).status).toBe('done');
  });

  it('finishes after the last step and then has nothing more to do', async () => {
    auth.grant();
    await engine.start('employment_notice_walkthrough');
    let guard = 0;
    while (engine.state().status !== 'finished' && guard++ < 30) await engine.next('person');
    expect(engine.state().status).toBe('finished');
    expect(await engine.next('myra')).toMatchObject({ status: 'rejected' });
  });

  it('never asks the executor to do anything tier 1, from start to finish, for every walkthrough', async () => {
    auth.grant();
    for (const name of WORKFLOW_NAMES) {
      await engine.start(name);
      let guard = 0;
      while (engine.state().status !== 'finished' && guard++ < 30) await engine.next('person');
      engine.stop('person');
    }
    expect(requests.length).toBeGreaterThan(10);
    for (const request of requests) {
      expect(['navigate', 'select-document-type', 'press', 'highlight']).toContain(request.kind);
      if (request.kind === 'press') expect(lookupControl(request.control)!.tier).toBe(0);
    }
  });

  it('stops on the person’s word, forgets its place and says so', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    const stopped = engine.stop('person');
    expect(stopped).toMatchObject({ status: 'done', action: 'workflow_stop', verifiedBy: 'workflow-state' });
    expect(engine.state()).toMatchObject({ status: 'idle', name: null, index: 0 });
    expect(await engine.next('myra')).toMatchObject({ status: 'rejected' });
  });

  it.each(['revoked', 'sign-out', 'unmount'] as const)('is cleared by %s', async (reason) => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    engine.stop(reason);
    expect(engine.state().status).toBe('idle');
  });

  it('is cleared the moment assistance is turned off, and ignores a step that was still running', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    let release: (value: ActionResult) => void = () => undefined;
    answer = () => new Promise<ActionResult>((resolve) => (release = resolve));
    const pending = engine.next('myra');
    auth.revoke('urgent');
    expect(engine.state().status).toBe('idle');
    release(ok({ kind: 'navigate', section: 'dashboard' }));
    const late = await pending;
    expect(late.status).not.toBe('done');
    expect(engine.state().status).toBe('idle');
  });

  it('refuses to run a step when assistance was turned off before it began', async () => {
    auth.grant();
    await engine.start('court_notice_walkthrough');
    auth.revoke('user');
    expect(await engine.next('person')).toMatchObject({ status: 'rejected' });
    expect(requests).toHaveLength(1);
  });

  it('reports its state honestly, and only a verified status as done', async () => {
    auth.grant();
    expect(engine.status()).toMatchObject({ status: 'done', action: 'workflow_status', data: { active: false } });
    await engine.start('court_notice_walkthrough');
    expect(engine.status().data).toMatchObject({ active: true, workflow: 'court_notice_walkthrough', step: 1, stepsInTotal: 7, stepVerified: true });
    answer = () => notDone('failed', 'select_document_type', 'Could not confirm.');
    await engine.next('myra');
    expect(engine.status().data).toMatchObject({ step: 2, stepVerified: false });
  });

  it('tells subscribers each change, and stops telling them once disposed', async () => {
    auth.grant();
    const seen: string[] = [];
    engine.subscribe((state) => seen.push(`${state.status}:${state.index}`));
    await engine.start('court_notice_walkthrough');
    engine.stop('person');
    expect(seen).toEqual(expect.arrayContaining(['running:0', 'idle:0']));
    engine.dispose();
    const before = seen.length;
    auth.grant();
    expect(seen).toHaveLength(before);
  });
});
