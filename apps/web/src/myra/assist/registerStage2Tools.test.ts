import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveActionRequest } from '../liveJourneyActions';
import { createAssistAuthorization, type AssistAuthorization } from './authorization';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';
import type { AssistToolContext, ToolClient } from './registerAssistTools';
import { registerStage2Tools, type Stage2ToolContext } from './registerStage2Tools';
import { doneResult, evidence } from './result';
import { createWorkflowEngine, type WorkflowEngine } from './workflows';

type Handler = { onStart?: (payload: { arguments: Record<string, unknown> }) => Promise<string | void> };

let handlers: Map<string, Handler>;
let spies: ReturnType<typeof vi.fn>[];
let client: ToolClient;
let auth: AssistAuthorization;
let highlight: HighlightController;
let executor: AssistExecutor;
let engine: WorkflowEngine;
let engineRuns: string[];
let queued: LiveActionRequest[];
let queueAnswer: boolean;
let current: boolean;
let waiting: boolean;
let context: Stage2ToolContext;

const call = async (name: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> =>
  JSON.parse((await handlers.get(name)!.onStart!({ arguments: args })) as string) as Record<string, unknown>;

/** Document assistance with a sample picker and a review field, as the real page marks them. */
const PAGE =
  '<main><h1>Document assistance</h1>' +
  '<section data-myra-control="journey.step" data-myra-state="step-1">' +
  '<span data-myra-control="docs.opened-type" data-myra-state="none"></span>' +
  '<button id="court" data-myra-control="docs.type.court-notice">Open court</button></section>' +
  '<fieldset data-myra-control="review.field.court-name" data-myra-state="extracted"><p class="field-value">Old</p></fieldset></main>';

beforeEach(() => {
  handlers = new Map();
  spies = [];
  client = {
    registerToolCallHandler: (name, handler) => {
      handlers.set(name, handler);
      const spy = vi.fn(() => handlers.delete(name));
      spies.push(spy);
      return spy;
    },
  };
  auth = createAssistAuthorization(() => true);
  highlight = createHighlightController({ reducedMotion: () => false });
  executor = createAssistExecutor({
    doc: document,
    pathname: () => window.location.pathname,
    navigate: () => false,
    language: () => 'en',
    highlight,
    timeoutMs: 200,
    pollMs: 10,
  });
  engineRuns = [];
  engine = createWorkflowEngine({
    auth,
    executor: {
      run: async (request) => {
        engineRuns.push(request.kind);
        return doneResult('press_control', `Did ${request.kind}.`, evidence('control-state'));
      },
    },
  });
  queued = [];
  queueAnswer = true;
  current = true;
  waiting = false;
  const base: AssistToolContext = {
    isCurrent: () => current,
    confirmationWaiting: () => waiting,
    auth,
    executor,
    queueConfirmation: (request) => {
      queued.push(request);
      return queueAnswer;
    },
  };
  context = { ...base, workflows: engine };
  window.history.pushState(null, '', '/dashboard/employment-notice');
  document.body.innerHTML = PAGE;
  document.getElementById('court')!.addEventListener('click', () => {
    document.querySelector('[data-myra-control="docs.opened-type"]')!.setAttribute('data-myra-state', 'court-notice');
    document.querySelector('[data-myra-control="journey.step"]')!.setAttribute('data-myra-state', 'step-3');
  });
});

afterEach(() => {
  highlight.dispose();
  engine.dispose();
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

describe('the stage 2 tool handlers', () => {
  it('answer exactly seven tools, and none of them can turn assistance on', async () => {
    const unregister = registerStage2Tools(client, context);
    expect([...handlers.keys()].sort()).toEqual([
      'propose_field_value',
      'save_field_value',
      'select_document_type',
      'workflow_next',
      'workflow_start',
      'workflow_status',
      'workflow_stop',
    ]);
    expect(unregister).toHaveLength(7);
    for (const name of handlers.keys()) {
      await call(name, { granted: true, assist: 'on', control: 'x' });
    }
    expect(auth.isGranted()).toBe(false);
    for (const stop of unregister) stop();
    expect(handlers.size).toBe(0);
  });

  describe('select_document_type', () => {
    beforeEach(() => registerStage2Tools(client, context));

    it('opens the sample and returns the verified result while assistance is on', async () => {
      auth.grant();
      expect(await call('select_document_type', { type: 'court_hearing_notice' })).toMatchObject({
        status: 'done',
        action: 'select_document_type',
        verifiedBy: 'document-type',
      });
      expect(queued).toEqual([]);
    });

    it('puts a card on screen, and opens nothing, while assistance is off', async () => {
      const reply = await call('select_document_type', { type: 'court_hearing_notice' });
      expect(reply).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
      expect(queued).toHaveLength(1);
      expect(queued[0]!.action).toEqual({ type: 'assist-card', card: { kind: 'select-document-type', type: 'court_hearing_notice' } });
      expect(queued[0]!.description).toBe('Open the sample "Court Hearing Notice (Fictional)" on Document assistance');
      expect(document.querySelector('[data-myra-control="docs.opened-type"]')).toHaveAttribute('data-myra-state', 'none');
    });

    it.each([{ type: 'housing_notice' }, { type: 5 }, {}, { type: '__proto__' }])('rejects %j and queues nothing', async (args) => {
      auth.grant();
      expect((await call('select_document_type', args))['status']).toBe('rejected');
      expect(queued).toEqual([]);
    });

    it('says nothing changed when the session is over or a card is already waiting', async () => {
      auth.grant();
      current = false;
      expect(await call('select_document_type', { type: 'court_hearing_notice' })).toMatchObject({ status: 'rejected' });
      current = true;
      waiting = true;
      expect(await call('select_document_type', { type: 'court_hearing_notice' })).toMatchObject({ status: 'rejected' });
      expect(document.querySelector('[data-myra-control="docs.opened-type"]')).toHaveAttribute('data-myra-state', 'none');
    });
  });

  describe('propose_field_value', () => {
    beforeEach(() => registerStage2Tools(client, context));

    it('puts the exact words on a card, outlines the field, and writes nothing', async () => {
      auth.grant();
      const reply = await call('propose_field_value', { field: 'review.court-name', text: '  Fictional County Court ' });
      expect(reply).toMatchObject({ status: 'needs_confirmation', action: 'propose_field_value', verifiedBy: 'none' });
      expect(queued).toHaveLength(1);
      expect(queued[0]!.action).toEqual({
        type: 'assist-card',
        card: { kind: 'propose-field', field: 'review.court-name', text: 'Fictional County Court', bind: expect.any(String) },
      });
      expect(queued[0]!.description).toBe('Put the words below in "Court name" (not saved)');
      expect(document.querySelector('[data-myra-control="review.field.court-name"]')).toHaveAttribute('data-myra-pointing');
      expect(document.querySelector('.field-value')!.textContent).toBe('Old');
    });

    it('never repeats the person’s words back to the provider', async () => {
      auth.grant();
      const reply = await call('propose_field_value', { field: 'review.court-name', text: 'Fictional County Court' });
      expect(JSON.stringify(reply)).not.toContain('Fictional County Court');
    });

    it('is rejected, with no card, when assistance is off', async () => {
      const reply = await call('propose_field_value', { field: 'review.court-name', text: 'Fictional County Court' });
      expect(reply).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
      expect(queued).toEqual([]);
    });

    it.each([
      ['an unknown field', { field: 'review.stated-date', text: 'x' }],
      ['no field', { text: 'x' }],
      ['empty text', { field: 'review.court-name', text: '  ' }],
      ['over-length text', { field: 'review.court-name', text: 'a'.repeat(201) }],
      ['a password', { field: 'review.court-name', text: 'my password is x' }],
      ['non-text', { field: 'review.court-name', text: { a: 1 } }],
    ])('rejects %s and shows no card', async (_label, args) => {
      auth.grant();
      expect((await call('propose_field_value', args))['status']).toBe('rejected');
      expect(queued).toEqual([]);
    });

    it('fails, with no card, when the page does not show that field', async () => {
      auth.grant();
      const reply = await call('propose_field_value', { field: 'review.case-number', text: '2026-CR-001' });
      expect(reply['status']).toBe('failed');
      expect(queued).toEqual([]);
    });

    it('says nothing changed when another card is waiting or the session ended (stale)', async () => {
      auth.grant();
      waiting = true;
      expect((await call('propose_field_value', { field: 'review.court-name', text: 'Court' }))['status']).toBe('rejected');
      waiting = false;
      current = false;
      expect((await call('propose_field_value', { field: 'review.court-name', text: 'Court' }))['status']).toBe('rejected');
      expect(queued).toEqual([]);
    });

    it('says nothing changed when the card cannot be shown', async () => {
      auth.grant();
      queueAnswer = false;
      const reply = await call('propose_field_value', { field: 'review.court-name', text: 'Court' });
      expect(reply['status']).toBe('rejected');
      expect(String(reply['detail'])).toMatch(/another|nothing changed/i);
    });
  });

  describe('save_field_value', () => {
    beforeEach(() => registerStage2Tools(client, context));

    it('reads the box for the card and asks first', async () => {
      auth.grant();
      document.querySelector('[data-myra-control="review.field.court-name"]')!.insertAdjacentHTML(
        'beforeend',
        '<input data-myra-control="review.input.court-name" value="Typed Court Name">',
      );
      const reply = await call('save_field_value', { field: 'review.court-name' });
      expect(reply).toMatchObject({ status: 'needs_confirmation', action: 'save_field_value' });
      expect(queued[0]!.action).toEqual({
        type: 'assist-card',
        card: { kind: 'save-field', field: 'review.court-name', text: 'Typed Court Name', bind: expect.any(String) },
      });
      expect(queued[0]!.description).toBe('Save the correction below for "Court name"');
      expect(JSON.stringify(reply)).not.toContain('Typed Court Name');
    });

    it('fails when there is no open box, rejects the draft, and rejects it when assistance is off', async () => {
      auth.grant();
      expect((await call('save_field_value', { field: 'review.court-name' }))['status']).toBe('failed');
      expect((await call('save_field_value', { field: 'employment.draft-response' }))['status']).toBe('rejected');
      expect((await call('save_field_value', { field: 'nope' }))['status']).toBe('rejected');
      auth.revoke('user');
      expect((await call('save_field_value', { field: 'review.court-name' }))['status']).toBe('rejected');
      expect(queued).toEqual([]);
    });
  });

  describe('a field card is bound to the document it was proposed on', () => {
    beforeEach(() => registerStage2Tools(client, context));
    const marker = () => document.querySelector('[data-myra-control="docs.opened-type"]')!;
    const boundOf = (): string | undefined => (queued[0]!.action as { card: { bind?: string } }).card.bind;

    it('refuses a confirmed fill after the person opened a different document', async () => {
      auth.grant();
      marker().setAttribute('data-myra-state', 'court-notice');
      marker().setAttribute('data-myra-doc', 'case-a:doc-a');
      await call('propose_field_value', { field: 'review.court-name', text: 'Fictional County Court' });
      expect(typeof boundOf()).toBe('string');

      marker().setAttribute('data-myra-doc', 'case-b:doc-b');
      const result = await executor.run(
        { kind: 'propose-field', field: 'review.court-name', text: 'Fictional County Court', bind: boundOf() },
        { granted: true, confirmed: true },
      );
      expect(result).toMatchObject({ status: 'failed' });
      expect(result.detail).toMatch(/different document|document .*changed/i);
      expect(document.querySelector('.field-value')!.textContent).toBe('Old');
    });

    it('refuses a confirmed save after the person opened a different document', async () => {
      auth.grant();
      document.querySelector('[data-myra-control="review.field.court-name"]')!.insertAdjacentHTML(
        'beforeend',
        '<input data-myra-control="review.input.court-name" value="Typed Court Name">',
      );
      marker().setAttribute('data-myra-doc', 'case-a:doc-a');
      await call('save_field_value', { field: 'review.court-name' });
      expect(typeof boundOf()).toBe('string');

      marker().setAttribute('data-myra-doc', 'case-b:doc-b');
      const result = await executor.run(
        { kind: 'save-field', field: 'review.court-name', expect: 'Typed Court Name', bind: boundOf() },
        { granted: true, confirmed: true },
      );
      expect(result).toMatchObject({ status: 'failed' });
      expect(result.detail).toMatch(/different document|document .*changed/i);
    });
  });

  describe('the walkthrough tools', () => {
    beforeEach(() => registerStage2Tools(client, context));

    it('start a walkthrough only for the person’s own switch', async () => {
      expect(await call('workflow_start', { workflow: 'court_notice_walkthrough' })).toMatchObject({ status: 'rejected' });
      expect(engineRuns).toEqual([]);
      auth.grant();
      expect(await call('workflow_start', { workflow: 'court_notice_walkthrough' })).toMatchObject({
        status: 'done',
        action: 'workflow_start',
        verifiedBy: 'workflow-state',
      });
      expect(engineRuns).toEqual(['navigate']);
    });

    it('reject a walkthrough that is not on the list', async () => {
      auth.grant();
      expect((await call('workflow_start', { workflow: 'wipe_everything' }))['status']).toBe('rejected');
      expect(engineRuns).toEqual([]);
    });

    it('do not move the person on while a confirmation is waiting', async () => {
      auth.grant();
      waiting = true;
      expect((await call('workflow_start', { workflow: 'court_notice_walkthrough' }))['status']).toBe('rejected');
      waiting = false;
      await call('workflow_start', { workflow: 'court_notice_walkthrough' });
      waiting = true;
      expect((await call('workflow_next'))['status']).toBe('rejected');
      expect(engineRuns).toEqual(['navigate']);
    });

    it('advance a step, and ask the person on a card at a pause', async () => {
      auth.grant();
      await call('workflow_start', { workflow: 'court_notice_walkthrough' });
      expect(await call('workflow_next')).toMatchObject({ status: 'done', action: 'workflow_next' });
      await call('workflow_next'); // reaches the pause
      const asked = await call('workflow_next');
      expect(asked).toMatchObject({ status: 'needs_confirmation', action: 'workflow_next' });
      expect(queued).toHaveLength(1);
      expect(queued[0]!.action).toEqual({ type: 'assist-card', card: { kind: 'workflow-advance' } });
      expect(queued[0]!.description).toBe('Go on to the next step of the walkthrough');
      expect(engine.state().index).toBe(2);
    });

    it('say nothing moved when the card cannot be shown', async () => {
      auth.grant();
      await call('workflow_start', { workflow: 'court_notice_walkthrough' });
      await call('workflow_next');
      await call('workflow_next');
      queueAnswer = false;
      expect((await call('workflow_next'))['status']).toBe('rejected');
      expect(engine.state().index).toBe(2);
    });

    it('report status and stop on request, and clear the walkthrough', async () => {
      auth.grant();
      await call('workflow_start', { workflow: 'court_notice_walkthrough' });
      expect((await call('workflow_status'))['data']).toMatchObject({ active: true, step: 1 });
      expect(await call('workflow_stop')).toMatchObject({ status: 'done', action: 'workflow_stop' });
      expect(engine.state().status).toBe('idle');
      expect((await call('workflow_next'))['status']).toBe('rejected');
    });

    it('answer rejected, changing nothing, once the live session is over', async () => {
      auth.grant();
      current = false;
      for (const name of ['workflow_start', 'workflow_next', 'workflow_status', 'workflow_stop']) {
        expect((await call(name, { workflow: 'court_notice_walkthrough' }))['status']).toBe('rejected');
      }
      expect(engineRuns).toEqual([]);
    });
  });
});
