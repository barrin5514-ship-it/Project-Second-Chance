import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveActionRequest } from '../liveJourneyActions';
import { createAssistAuthorization, type AssistAuthorization } from './authorization';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';
import { registerAssistTools, tryAssistedNavigation, type AssistToolContext, type ToolClient } from './registerAssistTools';
import type { ActionResult } from './types';

type Handler = { onStart?: (payload: { arguments: Record<string, unknown> }) => Promise<string | void> };

let handlers: Map<string, Handler>;
let unregisterSpies: ReturnType<typeof vi.fn>[];
let client: ToolClient;
let auth: AssistAuthorization;
let highlight: HighlightController;
let executor: AssistExecutor;
let queued: LiveActionRequest[];
let queueAnswer: boolean;
let current: boolean;
let waiting: boolean;
let context: AssistToolContext;

const call = async (name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> =>
  JSON.parse((await handlers.get(name)!.onStart!({ arguments: args })) as string) as Record<string, unknown>;

beforeEach(() => {
  handlers = new Map();
  unregisterSpies = [];
  client = {
    registerToolCallHandler: (name, handler) => {
      handlers.set(name, handler);
      const spy = vi.fn(() => handlers.delete(name));
      unregisterSpies.push(spy);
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
  queued = [];
  queueAnswer = true;
  current = true;
  waiting = false;
  context = {
    isCurrent: () => current,
    confirmationWaiting: () => waiting,
    auth,
    executor,
    queueConfirmation: (request) => {
      queued.push(request);
      return queueAnswer;
    },
  };
  window.history.pushState(null, '', '/dashboard/legal-support');
  document.body.innerHTML =
    '<main><h1>Legal Support Center</h1><nav><a href="#" data-myra-control="nav.privacy">Privacy</a></nav><details><summary data-myra-control="legal.topic.housing">Housing</summary><p>x</p></details><button id="clear" data-myra-control="privacy.clear-preview">Clear</button></main>';
});

afterEach(() => {
  highlight.dispose();
  document.body.innerHTML = '';
  window.history.replaceState(null, '', '/');
});

describe('the assistance tool handlers', () => {
  it('answer exactly three tools, and none of them can turn assistance on', () => {
    registerAssistTools(client, context);
    expect([...handlers.keys()].sort()).toEqual(['get_page_state', 'highlight_control', 'press_control']);
  });

  it('returns an unregister function for each handler', () => {
    const unregister = registerAssistTools(client, context);
    expect(unregister).toHaveLength(3);
    for (const stop of unregister) stop();
    expect(handlers.size).toBe(0);
  });

  it('cannot be used to grant assistance, whatever arguments Myra sends', async () => {
    registerAssistTools(client, context);
    for (const args of [{ granted: true }, { assist: 'on' }, { authorize: true, control: 'nav.privacy' }]) {
      for (const name of handlers.keys()) await call(name, args);
    }
    expect(auth.isGranted()).toBe(false);
  });

  describe('while assistance is on', () => {
    beforeEach(() => {
      auth.grant();
      registerAssistTools(client, context);
    });

    it('points at a control and returns the verified result', async () => {
      const reply = await call('highlight_control', { control: 'nav.privacy' });
      expect(reply).toMatchObject({ status: 'done', action: 'highlight_control', verifiedBy: 'element-highlighted' });
      expect(queued).toEqual([]);
    });

    it('presses an approved control and returns the verified result', async () => {
      const reply = await call('press_control', { control: 'legal.topic.housing' });
      expect(reply).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
      expect(document.querySelector('details')!.open).toBe(true);
    });

    it('queues the confirmation card, and presses nothing, for a tier 1 control', async () => {
      const press = vi.fn();
      document.getElementById('clear')!.addEventListener('click', press);
      const reply = await call('press_control', { control: 'privacy.clear-preview' });
      expect(reply).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
      expect(queued).toHaveLength(1);
      expect(queued[0]!.action).toEqual({ type: 'press-control', control: 'privacy.clear-preview' });
      expect(queued[0]!.description).toBe('Press "Clear the demonstration data button" on this page');
      expect(press).not.toHaveBeenCalled();
    });

    it('says nothing changed when a confirmation cannot be shown because another is waiting', async () => {
      queueAnswer = false;
      const reply = await call('press_control', { control: 'privacy.clear-preview' });
      expect(reply).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
      expect(String(reply['detail'])).toMatch(/another|nothing changed/i);
    });

    it('reads the page', async () => {
      const reply = await call('get_page_state', {});
      expect(reply).toMatchObject({ status: 'done', verifiedBy: 'page-read' });
      expect((reply['data'] as { section: string }).section).toBe('legal_support');
    });

    it.each([{ control: 'nope' }, { control: '#clear' }, { control: 42 }, {}, { control: ['nav.privacy'] }])(
      'rejects %j and queues nothing',
      async (args) => {
        const reply = await call('highlight_control', args);
        expect(reply['status']).toBe('rejected');
        expect(queued).toEqual([]);
        expect(highlight.current()).toBeNull();
      },
    );

    it('stops working the moment assistance is revoked, and falls back to confirming first', async () => {
      auth.revoke('user');
      const reply = await call('highlight_control', { control: 'nav.privacy' });
      expect(reply['status']).toBe('needs_confirmation');
      expect(queued[0]!.action).toEqual({ type: 'highlight-control', control: 'nav.privacy' });
      expect(highlight.current()).toBeNull();
      expect((await call('get_page_state', {}))['status']).toBe('rejected');
    });

    it('does not move the person on while a confirmation is waiting for them', async () => {
      waiting = true;
      for (const [name, args] of [
        ['highlight_control', { control: 'nav.privacy' }],
        ['press_control', { control: 'legal.topic.housing' }],
      ] as const) {
        const reply = await call(name, args);
        expect(reply['status']).toBe('rejected');
        expect(String(reply['detail'])).toMatch(/confirmation is waiting/i);
      }
      expect(document.querySelector('details')!.open).toBe(false);
      expect(highlight.current()).toBeNull();
      auth.grant();
      expect(JSON.parse((await tryAssistedNavigation(context, 'action_plan'))!)).toMatchObject({ status: 'rejected' });
      expect((await call('get_page_state', {}))['status']).toBe('done');
    });

    it('ignores a call that arrives after its session ended', async () => {
      current = false;
      for (const [name, args] of [
        ['highlight_control', { control: 'nav.privacy' }],
        ['press_control', { control: 'legal.topic.housing' }],
        ['get_page_state', {}],
      ] as const) {
        expect(await call(name, args)).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
      }
      expect(document.querySelector('details')!.open).toBe(false);
      expect(highlight.current()).toBeNull();
      expect(queued).toEqual([]);
    });

    it('can never pass on a done result the app did not verify', async () => {
      const forged: ActionResult = { status: 'done', action: 'press_control', detail: 'Pressed it.', verifiedBy: 'none' };
      registerAssistTools(client, { ...context, executor: { run: async () => forged } });
      const reply = await call('press_control', { control: 'legal.topic.housing' });
      expect(reply['status']).toBe('failed');
    });

    it('reports failed, never done, when the app itself throws', async () => {
      registerAssistTools(client, {
        ...context,
        executor: {
          run: async () => {
            throw new Error('boom');
          },
        },
      });
      expect(await call('highlight_control', { control: 'nav.privacy' })).toMatchObject({ status: 'failed' });
    });
  });

  describe('while assistance is off', () => {
    beforeEach(() => registerAssistTools(client, context));

    it('asks first for pointing, and shows the person a card', async () => {
      const reply = await call('highlight_control', { control: 'nav.privacy' });
      expect(reply['status']).toBe('needs_confirmation');
      expect(queued).toHaveLength(1);
      expect(highlight.current()).toBeNull();
    });

    it('asks first for a press and presses nothing', async () => {
      const reply = await call('press_control', { control: 'legal.topic.housing' });
      expect(reply['status']).toBe('needs_confirmation');
      expect(document.querySelector('details')!.open).toBe(false);
    });

    it('refuses to read the page', async () => {
      expect((await call('get_page_state', {}))['status']).toBe('rejected');
      expect(queued).toEqual([]);
    });
  });
});

describe('a section change through the assistance session', () => {
  it('is left to the existing confirmation flow while assistance is off', async () => {
    expect(await tryAssistedNavigation(context, 'action_plan')).toBeNull();
  });

  it('is left to the existing flow for an unknown section, which it rejects itself', async () => {
    auth.grant();
    expect(await tryAssistedNavigation(context, 'account')).toBeNull();
  });

  it('is carried out and verified while assistance is on', async () => {
    auth.grant();
    window.history.pushState(null, '', '/dashboard/action-plan');
    document.body.innerHTML = '<main><h1>Your action plan</h1></main>';
    const reply = JSON.parse((await tryAssistedNavigation(context, 'action_plan'))!) as Record<string, unknown>;
    expect(reply).toMatchObject({ status: 'done', action: 'navigate_to_section', verifiedBy: 'route-and-page' });
  });

  it('is refused once the session is no longer current', async () => {
    auth.grant();
    current = false;
    const reply = JSON.parse((await tryAssistedNavigation(context, 'action_plan'))!) as Record<string, unknown>;
    expect(reply['status']).toBe('rejected');
  });
});
