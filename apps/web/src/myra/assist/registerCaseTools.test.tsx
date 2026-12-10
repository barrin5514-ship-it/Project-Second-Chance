/**
 * Myra's Case Review tools against the real Case Review screen and the real
 * executor. The provider SDK is not involved: tool calls are made straight to
 * the handlers, exactly as the live panel would deliver them.
 */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CaseReview from '../../caseReview/CaseReview';
import { createFakeCaseReviewApi, type FakeCaseReviewApi } from '../../caseReview/fixtures/fakeApi';
import { FIXTURE_CASE } from '../../caseReview/fixtures/fictionalCase';
import { resetLanguageForTests, setLanguage } from '../../i18n/languageStore';
import type { LiveActionRequest } from '../liveJourneyActions';
import { createAssistAuthorization, type AssistAuthorization } from './authorization';
import { createAssistExecutor, type AssistExecutor } from './executor';
import { createHighlightController, type HighlightController } from './highlight';
import type { ToolClient } from './registerAssistTools';
import { registerCaseTools } from './registerCaseTools';
import type { Stage2ToolContext } from './registerStage2Tools';
import { createWorkflowEngine, type WorkflowEngine } from './workflows';

type Handler = { onStart?: (payload: { arguments: Record<string, unknown> }) => Promise<string | void> };

let handlers: Map<string, Handler>;
let client: ToolClient;
let auth: AssistAuthorization;
let granted: boolean;
let highlight: HighlightController;
let executor: AssistExecutor;
let engine: WorkflowEngine;
let queued: LiveActionRequest[];
let queueAnswer: boolean;
let waiting: boolean;
let current: boolean;
let context: Stage2ToolContext;
let api: FakeCaseReviewApi;
let outside: ReturnType<typeof vi.fn>;
let getUserMedia: ReturnType<typeof vi.fn>;
let navigations: string[];

const call = async (name: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> =>
  JSON.parse((await handlers.get(name)!.onStart!({ arguments: args })) as string) as Record<string, unknown>;
const raw = async (name: string, args: Record<string, unknown> = {}): Promise<string> =>
  (await handlers.get(name)!.onStart!({ arguments: args })) as string;
const data = (reply: Record<string, unknown>) => reply['data'] as Record<string, unknown>;

beforeEach(() => {
  resetLanguageForTests();
  handlers = new Map();
  client = {
    registerToolCallHandler: (name, handler) => {
      handlers.set(name, handler);
      return () => handlers.delete(name);
    },
  };
  granted = true;
  auth = createAssistAuthorization(() => true);
  auth.grant();
  highlight = createHighlightController({ reducedMotion: () => true });
  navigations = [];
  executor = createAssistExecutor({
    doc: document,
    pathname: () => window.location.pathname,
    navigate: (section) => {
      navigations.push(section);
      return false;
    },
    language: () => 'en',
    highlight,
    timeoutMs: 400,
    pollMs: 10,
  });
  engine = createWorkflowEngine({ auth, executor });
  queued = [];
  queueAnswer = true;
  waiting = false;
  current = true;
  context = {
    isCurrent: () => current,
    confirmationWaiting: () => waiting,
    auth,
    executor,
    workflows: engine,
    queueConfirmation: (request) => {
      queued.push(request);
      return queueAnswer;
    },
  };
  api = createFakeCaseReviewApi();
  outside = vi.fn(async () => new Response('{}', { status: 500 }));
  getUserMedia = vi.fn();
  vi.stubGlobal('fetch', outside);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  window.history.pushState(null, '', '/dashboard/case-review');
});

afterEach(() => {
  highlight.dispose();
  engine.dispose();
  cleanup();
  vi.unstubAllGlobals();
  setLanguage('en');
  resetLanguageForTests();
  window.history.replaceState(null, '', '/');
});

const showScreen = () => render(<h1>Case Review</h1>) && render(<CaseReview api={api} />);
const openByHand = async () => {
  const user = userEvent.setup();
  showScreen();
  await user.click(screen.getByRole('button', { name: 'Open the practice case' }));
  await screen.findByRole('heading', { level: 3, name: 'Timeline' });
  return user;
};
/** What the live panel does after the person presses Confirm on the open card. */
const confirmedOpen = () => executor.run({ kind: 'case-open' }, { granted: auth.isGranted(), confirmed: true });

describe('registering the Case Review tools', () => {
  it('answers exactly five tools, none of which can turn assistance on, and unregisters cleanly', async () => {
    auth.revoke('user');
    const unregister = registerCaseTools(client, context);
    expect([...handlers.keys()].sort()).toEqual(['case_explain_event', 'case_go_to_event', 'case_highlight_evidence', 'case_review_open', 'case_review_status']);
    expect(unregister).toHaveLength(5);
    for (const name of handlers.keys()) await call(name, { granted: true, assist: 'on', event: 'x', item: 'x' });
    expect(auth.isGranted()).toBe(false);
    for (const stop of unregister) stop();
    expect(handlers.size).toBe(0);
  });
});

describe('without assistance turned on', () => {
  it('rejects every tool, says nothing changed, and creates nothing', async () => {
    auth.revoke('user');
    showScreen();
    registerCaseTools(client, context);
    for (const [name, args] of [
      ['case_review_open', {}],
      ['case_review_status', {}],
      ['case_go_to_event', { event: 'ev-charging' }],
      ['case_highlight_evidence', { item: 'ev-charging' }],
      ['case_explain_event', { event: 'ev-charging' }],
    ] as const) {
      const reply = await call(name, args);
      expect(reply, name).toMatchObject({ status: 'rejected', verifiedBy: 'none' });
      expect(String(reply['detail']), name).toMatch(/not turned on|Nothing changed/);
    }
    expect(queued).toEqual([]);
    expect(api.calls).toEqual([]);
  });
});

describe('case_review_open', () => {
  it('puts a Confirm card on screen and creates nothing until the person confirms', async () => {
    showScreen();
    registerCaseTools(client, context);
    const reply = await call('case_review_open');
    expect(reply).toMatchObject({ status: 'needs_confirmation', verifiedBy: 'none' });
    expect(String(reply['detail'])).toMatch(/Nothing has been (created|saved|opened)/);
    expect(queued).toHaveLength(1);
    expect(queued[0]!.action).toEqual({ type: 'assist-card', card: { kind: 'case-review-open' } });
    expect(queued[0]!.description).toMatch(/practice case/i);
    expect(api.calls).toEqual([]);
  });

  it('refuses to stack a second card, and says nothing changed', async () => {
    showScreen();
    registerCaseTools(client, context);
    waiting = true;
    expect(await call('case_review_open')).toMatchObject({ status: 'rejected' });
    waiting = false;
    queueAnswer = false;
    const blocked = await call('case_review_open');
    expect(blocked).toMatchObject({ status: 'rejected' });
    expect(String(blocked['detail'])).toMatch(/Nothing changed/);
    expect(api.calls).toEqual([]);
  });

  it('answers that the session ended when it is no longer current', async () => {
    showScreen();
    registerCaseTools(client, context);
    current = false;
    expect(await call('case_review_open')).toMatchObject({ status: 'rejected', detail: expect.stringMatching(/no longer active/) });
    expect(queued).toEqual([]);
  });

  it('does nothing without a Confirm, even if the executor is asked directly', async () => {
    showScreen();
    const result = await executor.run({ kind: 'case-open' }, { granted: true, confirmed: false });
    expect(result.status).toBe('needs_confirmation');
    expect(api.calls).toEqual([]);
  });

  it('after Confirm, opens the case and reports done only once the page shows it loaded', async () => {
    showScreen();
    const result = await confirmedOpen();
    expect(result).toMatchObject({ status: 'done', action: 'case_review_open', verifiedBy: 'saved-state' });
    expect(result.data).toMatchObject({ events: FIXTURE_CASE.events.length, concerns: FIXTURE_CASE.issues.length, missing: FIXTURE_CASE.missing.length });
    expect(api.calls.map((entry) => entry.name)).toEqual(['open', 'load']);
    expect(screen.getByRole('heading', { level: 3, name: 'Timeline' })).toBeInTheDocument();
  });

  it('reports failed, never done, when the case cannot be opened', async () => {
    showScreen();
    api.failNext('open', 'unavailable');
    const result = await confirmedOpen();
    expect(result.status).toBe('failed');
    expect(result.verifiedBy).toBe('none');
    expect(result.detail).toMatch(/Nothing is confirmed|Do not say/);
  });

  it('says it was already open, from the page, when it is', async () => {
    await openByHand();
    const before = api.calls.length;
    const result = await confirmedOpen();
    expect(result).toMatchObject({ status: 'done', verifiedBy: 'page-read' });
    expect(result.detail).toMatch(/already open/i);
    expect(api.calls).toHaveLength(before);
  });

  it('fails plainly when Case Review is not the open page and cannot be opened', async () => {
    window.history.pushState(null, '', '/dashboard');
    const result = await confirmedOpen();
    expect(result.status).toBe('failed');
    expect(navigations).toEqual(['case_review']);
  });
});

describe('case_review_status', () => {
  it('reads that the case is not open yet, from the page', async () => {
    showScreen();
    registerCaseTools(client, context);
    const reply = await call('case_review_status');
    expect(reply).toMatchObject({ status: 'done', verifiedBy: 'page-read' });
    expect(data(reply)).toMatchObject({ pageOpen: true, state: 'not-open', events: 0, concerns: 0 });
  });

  it('says the page is not open when it is not, and still reports it as read from the page', async () => {
    registerCaseTools(client, context);
    window.history.pushState(null, '', '/dashboard');
    expect(data(await call('case_review_status'))).toMatchObject({ pageOpen: false });
  });

  it('gives counts, the report state and short neutral labels, and nothing from the papers or the person', async () => {
    const user = await openByHand();
    // The person corrects an event with their own words.
    const first = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem')[0]!;
    await user.click(within(first).getByRole('button', { name: 'Correct this' }));
    await user.type(within(first).getByLabelText('Short description'), 'my private wording');
    await user.type(within(first).getByLabelText('Your note'), 'my private note');
    await user.click(within(first).getByRole('button', { name: 'Save correction' }));
    await screen.findByText(/Your correction was saved/);

    registerCaseTools(client, context);
    const text = await raw('case_review_status');
    const reply = JSON.parse(text) as Record<string, unknown>;
    expect(data(reply)).toMatchObject({
      pageOpen: true,
      state: 'loaded',
      events: FIXTURE_CASE.events.length,
      concerns: FIXTURE_CASE.issues.length,
      missing: FIXTURE_CASE.missing.length,
      report: 'none',
    });
    const events = data(reply)['eventList'] as Array<Record<string, unknown>>;
    expect(events).toHaveLength(FIXTURE_CASE.events.length);
    expect(events.find((entry) => entry['id'] === 'ev-probation')).toMatchObject({ kind: 'court-finding', corrected: true });
    expect(events.find((entry) => entry['id'] === 'ev-probation')).not.toHaveProperty('label');
    expect(events.find((entry) => entry['id'] === 'ev-charging')).toMatchObject({ label: 'A charging summary was filed', corrected: false });
    const concerns = data(reply)['concernList'] as Array<Record<string, unknown>>;
    expect(concerns.map((entry) => entry['id'])).toEqual(FIXTURE_CASE.issues.map((issue) => issue.id));
    // Nothing the person wrote, and no excerpt or explanation from the papers.
    expect(text).not.toContain('my private');
    for (const event of FIXTURE_CASE.events) {
      expect(text).not.toContain(event.excerpt);
      expect(text).not.toContain(event.plainEn);
    }
    for (const issue of FIXTURE_CASE.issues) for (const item of issue.evidence) expect(text).not.toContain(item.excerpt);
  });

  it('reads the report state back from the page as it changes', async () => {
    const user = await openByHand();
    registerCaseTools(client, context);
    expect(data(await call('case_review_status'))).toMatchObject({ report: 'none' });
    await user.click(screen.getByRole('button', { name: 'Preview the report' }));
    await screen.findByRole('heading', { name: 'Report preview' });
    expect(data(await call('case_review_status'))).toMatchObject({ report: 'previewed' });
    await user.click(screen.getByRole('button', { name: 'Approve this report' }));
    await screen.findByText('You approved this exact report.');
    expect(data(await call('case_review_status'))).toMatchObject({ report: 'approved' });
  });
});

describe('case_go_to_event', () => {
  it('points at the event on screen and reads that back before saying done', async () => {
    await openByHand();
    registerCaseTools(client, context);
    const reply = await call('case_go_to_event', { event: 'ev-hearing-order' });
    expect(reply).toMatchObject({ status: 'done', action: 'case_go_to_event', verifiedBy: 'element-highlighted' });
    const target = document.querySelector('[data-myra-control="case.event.ev-hearing-order"]')!;
    expect(target).toHaveAttribute('data-myra-pointing');
    expect(highlight.current()).toEqual({ id: 'case.event.ev-hearing-order' });
    expect(data(reply)).toMatchObject({ kind: 'court-finding', label: 'An order gives a different hearing date' });
  });

  it('fails, without pretending, for an event that is not on the page', async () => {
    await openByHand();
    registerCaseTools(client, context);
    const reply = await call('case_go_to_event', { event: 'ev-not-there' });
    expect(reply).toMatchObject({ status: 'failed', verifiedBy: 'none' });
    expect(String(reply['detail'])).toMatch(/Nothing changed/);
    expect(highlight.current()).toBeNull();
  });

  it('rejects an id that is not plain text, and cannot be steered to another element', async () => {
    await openByHand();
    registerCaseTools(client, context);
    for (const bad of ['', 'a b', '"] , [x', '../..', 42]) {
      expect(await call('case_go_to_event', { event: bad }), String(bad)).toMatchObject({ status: 'rejected' });
    }
    expect(highlight.current()).toBeNull();
  });

  it('fails when Case Review is not the page that is open', async () => {
    await openByHand();
    registerCaseTools(client, context);
    window.history.pushState(null, '', '/dashboard/privacy');
    expect(await call('case_go_to_event', { event: 'ev-charging' })).toMatchObject({ status: 'failed' });
  });

  it('will not guess between two elements that carry the same id', async () => {
    await openByHand();
    registerCaseTools(client, context);
    const copy = document.querySelector('[data-myra-control="case.event.ev-charging"]')!.cloneNode(true);
    document.body.appendChild(copy);
    expect(await call('case_go_to_event', { event: 'ev-charging' })).toMatchObject({ status: 'failed', detail: expect.stringMatching(/more than once/) });
  });
});

describe('case_highlight_evidence', () => {
  it('opens the page the event comes from and points at it, reading both back', async () => {
    await openByHand();
    registerCaseTools(client, context);
    const button = document.querySelector('[data-myra-control="case.evidence.ev-hearing-notice"]')!;
    expect(button).toHaveAttribute('aria-expanded', 'false');
    const reply = await call('case_highlight_evidence', { item: 'ev-hearing-notice' });
    expect(reply).toMatchObject({ status: 'done', verifiedBy: 'element-highlighted' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveAttribute('data-myra-pointing');
    expect(JSON.stringify(reply)).not.toContain('Hearing is set for April 14');
  });

  it('points at the evidence of a concern too', async () => {
    await openByHand();
    registerCaseTools(client, context);
    expect(await call('case_highlight_evidence', { item: 'issue-date' })).toMatchObject({ status: 'done' });
    expect(highlight.current()).toEqual({ id: 'case.evidence.issue-date' });
  });

  it('fails for something that is not on the page', async () => {
    await openByHand();
    registerCaseTools(client, context);
    expect(await call('case_highlight_evidence', { item: 'nope' })).toMatchObject({ status: 'failed' });
  });
});

describe('case_explain_event', () => {
  it('opens the plain-words explanation on screen, reads that back, and does not hand the text to Myra', async () => {
    await openByHand();
    registerCaseTools(client, context);
    const text = await raw('case_explain_event', { event: 'ev-continuance' });
    const reply = JSON.parse(text) as Record<string, unknown>;
    expect(reply).toMatchObject({ status: 'done', verifiedBy: 'control-state' });
    const item = document.querySelector('[data-myra-control="case.event.ev-continuance"]')!;
    expect(item).toHaveAttribute('data-myra-explained', 'true');
    expect(within(item as HTMLElement).getByText(FIXTURE_CASE.events.find((e) => e.id === 'ev-continuance')!.plainEn)).toBeInTheDocument();
    expect(text).not.toContain(FIXTURE_CASE.events.find((e) => e.id === 'ev-continuance')!.plainEn);
    expect(text).not.toContain('Hearing continued to May 5');
    expect(String(reply['detail'])).toMatch(/on (the person's )?screen/i);
  });

  it('leaves an explanation that is already open open, and still reports it', async () => {
    const user = await openByHand();
    registerCaseTools(client, context);
    await user.click(within(document.querySelector('[data-myra-control="case.event.ev-continuance"]') as HTMLElement).getByRole('button', { name: 'Explain in plain words' }));
    expect(await call('case_explain_event', { event: 'ev-continuance' })).toMatchObject({ status: 'done' });
    expect(document.querySelector('[data-myra-control="case.event.ev-continuance"]')).toHaveAttribute('data-myra-explained', 'true');
  });

  it('fails for an event that is not on the page', async () => {
    await openByHand();
    registerCaseTools(client, context);
    expect(await call('case_explain_event', { event: 'ghost' })).toMatchObject({ status: 'failed' });
  });
});

describe('pointing at the report controls through the existing tools', () => {
  it('points at Preview and Approve and never presses either', async () => {
    await openByHand();
    for (const control of ['case.report.preview', 'case.report.approve', 'case.timeline']) {
      const reply = await executor.run({ kind: 'highlight', control }, { granted: true, confirmed: false });
      expect(reply, control).toMatchObject({ status: 'done', verifiedBy: 'element-highlighted' });
    }
    expect(await executor.run({ kind: 'press', control: 'case.report.approve' }, { granted: true, confirmed: true })).toMatchObject({ status: 'rejected' });
    expect(api.calls.map((entry) => entry.name)).toEqual(['open', 'load']);
  });
});

describe('nothing leaves the page', () => {
  it('makes no provider, token or other request and never asks for the microphone', async () => {
    await openByHand();
    registerCaseTools(client, context);
    await call('case_review_status');
    await call('case_go_to_event', { event: 'ev-charging' });
    await call('case_highlight_evidence', { item: 'issue-number' });
    await call('case_explain_event', { event: 'ev-charging' });
    await call('case_review_open');
    await act(async () => {
      await Promise.resolve();
    });
    expect(outside).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
    await waitFor(() => expect(api.calls.map((entry) => entry.name)).toEqual(['open', 'load']));
  });
});
