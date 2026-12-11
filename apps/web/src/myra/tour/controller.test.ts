/**
 * The tour controller runs every stop through the assistance executor and moves
 * on only after the app has read the stop back. The executor here is a fake so
 * each failure can be forced; a real one is exercised in the panel tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAssistAuthorization, type AssistAuthorization } from '../assist/authorization';
import type { AssistRequest } from '../assist/policy';
import { doneResult, evidence, notDone } from '../assist/result';
import type { ActionResult } from '../assist/types';
import { createTourController, type TourController, type TourEvent } from './controller';
import { es } from '../../i18n/messages/es';
import { TOURS } from './script';

type Run = (request: AssistRequest, grant: { granted: boolean; confirmed: boolean }) => Promise<ActionResult>;

const okFor = (request: AssistRequest): ActionResult =>
  request.kind === 'navigate'
    ? doneResult('navigate_to_section', 'Opened it. The app confirmed the page changed.', evidence('route-and-page'))
    : doneResult('highlight_control', 'Pointing at it.', evidence('element-highlighted'));

let auth: AssistAuthorization;
let run: ReturnType<typeof vi.fn<Run>>;
let clear: ReturnType<typeof vi.fn<() => void>>;
let language: 'en' | 'es';
let tour: TourController;
let events: TourEvent[];

function make(executorRun: Run = async (request) => okFor(request)): TourController {
  run = vi.fn<Run>(executorRun);
  const controller = createTourController({
    executor: { run },
    auth,
    highlight: { clear },
    language: () => language,
  });
  controller.onEvent((event) => events.push(event));
  return controller;
}

beforeEach(() => {
  vi.useFakeTimers();
  auth = createAssistAuthorization(() => true);
  auth.grant();
  clear = vi.fn<() => void>();
  language = 'en';
  events = [];
  tour = make();
});

afterEach(() => {
  tour.dispose();
  vi.useRealTimers();
});

const requests = () => run.mock.calls.map((call) => call[0]);

describe('starting a tour', () => {
  it('opens the first section, then points at its control, each through the executor', async () => {
    const result = await tour.start('site_tour');
    expect(requests()).toEqual([
      { kind: 'navigate', section: 'dashboard' },
      { kind: 'highlight', control: 'home.task-cards' },
    ]);
    expect(result).toMatchObject({ status: 'done', action: 'start_tour', verifiedBy: 'element-highlighted' });
    expect(result.data).toMatchObject({ tour: 'site_tour', stop: 'dashboard', position: 1, total: 8, language: 'en' });
    expect(String(result.data?.['narration'])).toMatch(/Document assistance\./);
    expect(tour.state()).toMatchObject({ phase: 'running', tour: 'site_tour', index: 0, total: 8, stopId: 'dashboard', verified: true, busy: false });
  });

  it('passes the real authorization to the executor, so the tier policy is applied by it, not assumed here', async () => {
    await tour.start('site_tour');
    for (const call of run.mock.calls) expect(call[1]).toEqual({ granted: true, confirmed: false });
  });

  it('does not start unless the person has turned guidance on, and touches nothing', async () => {
    auth.revoke('user');
    const result = await tour.start('site_tour');
    expect(result.status).toBe('rejected');
    expect(result.verifiedBy).toBe('none');
    expect(result.detail).toMatch(/turned on|authori[sz]ed|Let Myra guide/i);
    expect(run).not.toHaveBeenCalled();
    expect(tour.state().phase).toBe('idle');
  });

  it('refuses a tour that is not in the script', async () => {
    const result = await tour.start('../../etc' as never);
    expect(result.status).toBe('rejected');
    expect(run).not.toHaveBeenCalled();
  });

  it('tells the app which stop was verified, and narrates in the language on screen', async () => {
    language = 'es';
    await tour.start('site_tour');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'verified', tour: 'site_tour', index: 0, total: 8, stopId: 'dashboard', language: 'es' });
    expect((events[0] as { narration: string }).narration).toContain(es.dashboardHome.reviewHeading);
  });

  it('starts a narration-only stop (the demo introduction) without touching the page, verified by its own state', async () => {
    const result = await tour.start('guided_demo');
    expect(run).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'done', verifiedBy: 'tour-state' });
    expect(result.detail).toMatch(/no page action/i);
    expect(tour.state()).toMatchObject({ phase: 'running', stopId: 'demo.intro', verified: true });
  });
});

describe('a stop the app cannot verify', () => {
  it('stops the tour when the section does not open, says what happened, and never claims the stop', async () => {
    tour.dispose();
    tour = make(async (request) =>
      request.kind === 'navigate' ? notDone('failed', 'navigate_to_section', 'The app could not confirm that Dashboard opened.') : okFor(request),
    );
    const result = await tour.start('site_tour');
    expect(result.status).toBe('failed');
    expect(result.verifiedBy).toBe('none');
    expect(result.detail).toContain('could not confirm that Dashboard opened');
    expect(result.detail).toMatch(/tour (has )?stopped/i);
    expect(requests()).toEqual([{ kind: 'navigate', section: 'dashboard' }]);
    expect(events.map((event) => event.type)).toEqual(['ended']);
    expect(events[0]).toMatchObject({ reason: 'failed', atStop: 1 });
    expect(tour.state()).toMatchObject({ phase: 'idle', index: -1, stopId: null, verified: false });
    expect(tour.state().ended).toMatchObject({ reason: 'failed', atStop: 1 });
  });

  it('stops on a control that cannot be pointed at, partway through', async () => {
    tour.dispose();
    tour = make(async (request) =>
      request.kind === 'highlight' && request.control === 'docs.tab.review'
        ? notDone('failed', 'highlight_control', 'The app cannot point at "Document review tab": it is not visible right now. Nothing changed.')
        : okFor(request),
    );
    await tour.start('site_tour');
    const result = await tour.next();
    expect(result.status).toBe('failed');
    expect(result.detail).toContain('not visible right now');
    expect(events.filter((event) => event.type === 'verified')).toHaveLength(1);
    expect(tour.state().phase).toBe('idle');
    expect(tour.state().ended).toMatchObject({ reason: 'failed', atStop: 2 });
    // Not another stop afterwards.
    const after = await tour.next();
    expect(after.status).toBe('rejected');
    expect(run).toHaveBeenCalledTimes(4);
  });

  it('treats a done result that carries no verification as a failure', async () => {
    tour.dispose();
    tour = make(async () => ({ status: 'done', action: 'navigate_to_section', detail: 'ok', verifiedBy: 'none' }) as ActionResult);
    const result = await tour.start('site_tour');
    expect(result.status).toBe('failed');
    expect(events.map((event) => event.type)).toEqual(['ended']);
  });

  it('treats an executor that throws as a failure', async () => {
    tour.dispose();
    tour = make(async () => {
      throw new Error('boom');
    });
    const result = await tour.start('site_tour');
    expect(result.status).toBe('failed');
    expect(tour.state().phase).toBe('idle');
  });

  it('treats an executor that asks for confirmation as a stop, not a pass', async () => {
    tour.dispose();
    tour = make(async () => notDone('needs_confirmation', 'navigate_to_section', 'The person has to confirm this in the app first.'));
    const result = await tour.start('site_tour');
    expect(result.status).toBe('failed');
    expect(tour.state().ended?.reason).toBe('failed');
  });
});

describe('Next and Back', () => {
  it('moves one verified stop at a time, in order', async () => {
    await tour.start('site_tour');
    const second = await tour.next();
    expect(second.data).toMatchObject({ stop: 'document_review', position: 2 });
    const third = await tour.next();
    expect(third.data).toMatchObject({ stop: 'employment_notice', position: 3 });
    expect(requests().filter((request) => request.kind === 'navigate').map((request) => (request as { section: string }).section)).toEqual([
      'dashboard',
      'document_review',
      'employment_notice',
    ]);
    expect(events.map((event) => (event as { stopId: string }).stopId)).toEqual(['dashboard', 'document_review', 'employment_notice']);
  });

  it('goes back to the previous stop and verifies it again', async () => {
    await tour.start('site_tour');
    await tour.next();
    const back = await tour.back();
    expect(back).toMatchObject({ status: 'done' });
    expect(back.data).toMatchObject({ stop: 'dashboard', position: 1 });
    expect(tour.state().index).toBe(0);
    expect(requests().filter((request) => request.kind === 'navigate')).toHaveLength(3);
  });

  it('does not go back from the first stop, and stays where it is', async () => {
    await tour.start('site_tour');
    const calls = run.mock.calls.length;
    const back = await tour.back();
    expect(back.status).toBe('rejected');
    expect(back.detail).toMatch(/first stop/i);
    expect(run).toHaveBeenCalledTimes(calls);
    expect(tour.state()).toMatchObject({ phase: 'running', index: 0, verified: true });
  });

  it('finishes cleanly when Next is pressed on the last stop, and clears its state', async () => {
    await tour.start('site_tour');
    for (let index = 1; index < 8; index += 1) await tour.next();
    expect(tour.state().index).toBe(7);
    const result = await tour.next();
    expect(result).toMatchObject({ status: 'done', verifiedBy: 'tour-state' });
    expect(result.detail).toMatch(/finished|complete/i);
    expect(tour.state()).toMatchObject({ phase: 'idle', index: -1, stopId: null, tour: null });
    expect(tour.state().ended).toMatchObject({ reason: 'completed' });
    expect(events.at(-1)).toMatchObject({ type: 'ended', reason: 'completed' });
    expect(clear).toHaveBeenCalled();
    expect((await tour.next()).status).toBe('rejected');
  });

  it('rejects Next and Back when no tour is running', async () => {
    expect((await tour.next()).status).toBe('rejected');
    expect((await tour.back()).status).toBe('rejected');
    expect(run).not.toHaveBeenCalled();
  });

  it('will not start another stop while one is still being checked', async () => {
    let release: (value: ActionResult) => void = () => undefined;
    tour.dispose();
    tour = make((request) =>
      request.kind === 'navigate' && run.mock.calls.length > 2 ? new Promise<ActionResult>((resolve) => (release = resolve)) : Promise.resolve(okFor(request)),
    );
    await tour.start('site_tour');
    const pending = tour.next();
    expect(tour.state().busy).toBe(true);
    const second = await tour.next();
    expect(second.status).toBe('rejected');
    expect(second.detail).toMatch(/still checking/i);
    release(okFor({ kind: 'navigate', section: 'document_review' }));
    await pending;
    expect(tour.state()).toMatchObject({ busy: false, index: 1 });
  });
});

describe('the guided demo moves on by itself, at its timing hints', () => {
  it('waits for each stop’s hint before the next stop, and a site tour never moves on by itself', async () => {
    await tour.start('guided_demo');
    expect(tour.state().stopId).toBe('demo.intro');
    await vi.advanceTimersByTimeAsync(19_000);
    expect(tour.state().stopId).toBe('demo.intro');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tour.state().stopId).toBe('demo.dashboard');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tour.state().stopId).toBe('demo.review');
  });

  it('runs the whole demo in about four minutes and ends cleanly', async () => {
    await tour.start('guided_demo');
    await vi.advanceTimersByTimeAsync(239_000);
    expect(tour.state().stopId).toBe('demo.wrap');
    await vi.advanceTimersByTimeAsync(25_000);
    expect(tour.state().phase).toBe('idle');
    expect(tour.state().ended?.reason).toBe('completed');
    expect(events.filter((event) => event.type === 'verified')).toHaveLength(TOURS.guided_demo.stops.length);
  });

  it('does not move on by itself in the website tour', async () => {
    await tour.start('site_tour');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(tour.state().index).toBe(0);
  });

  it('Pause holds the stop and Resume carries on from it', async () => {
    await tour.start('guided_demo');
    expect(tour.pause()).toMatchObject({ status: 'done', verifiedBy: 'tour-state' });
    expect(tour.state().phase).toBe('paused');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(tour.state()).toMatchObject({ phase: 'paused', stopId: 'demo.intro' });
    expect(tour.resume()).toMatchObject({ status: 'done' });
    expect(tour.state().phase).toBe('running');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(tour.state().stopId).toBe('demo.dashboard');
  });

  it('Next while paused moves on and keeps the tour paused until Resume', async () => {
    await tour.start('guided_demo');
    tour.pause();
    const result = await tour.next();
    expect(result.status).toBe('done');
    expect(tour.state()).toMatchObject({ phase: 'paused', stopId: 'demo.dashboard' });
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(tour.state().stopId).toBe('demo.dashboard');
  });

  it('pressing Next by hand restarts the wait on the new stop', async () => {
    await tour.start('guided_demo');
    await vi.advanceTimersByTimeAsync(15_000);
    await tour.next();
    expect(tour.state().stopId).toBe('demo.dashboard');
    await vi.advanceTimersByTimeAsync(29_000);
    expect(tour.state().stopId).toBe('demo.dashboard');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tour.state().stopId).toBe('demo.review');
  });
});

describe('everything that ends assistance ends the tour and clears its state', () => {
  it.each([
    ['user', 'guidance-off'],
    ['stop', 'session-ended'],
    ['connection-closed', 'session-ended'],
    ['unmount', 'session-ended'],
    ['session-change', 'session-ended'],
    ['urgent', 'urgent'],
  ] as const)('revoking for “%s” ends it as %s', async (revokeReason, ended) => {
    await tour.start('guided_demo');
    auth.revoke(revokeReason);
    expect(tour.state()).toMatchObject({ phase: 'idle', index: -1, stopId: null, tour: null, verified: false });
    expect(tour.state().ended).toMatchObject({ reason: ended });
    expect(events.at(-1)).toMatchObject({ type: 'ended', reason: ended });
    expect(clear).toHaveBeenCalled();
    // The pending auto-advance must not fire after the tour ended.
    const calls = run.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(run).toHaveBeenCalledTimes(calls);
    expect((await tour.next()).status).toBe('rejected');
  });

  it('discards a stop that was still being checked when the person turned guidance off', async () => {
    let release: (value: ActionResult) => void = () => undefined;
    tour.dispose();
    tour = make(() => new Promise<ActionResult>((resolve) => (release = resolve)));
    const pending = tour.start('site_tour');
    auth.revoke('user');
    release(okFor({ kind: 'navigate', section: 'dashboard' }));
    const result = await pending;
    expect(result.status).toBe('rejected');
    expect(events.filter((event) => event.type === 'verified')).toHaveLength(0);
    expect(tour.state().phase).toBe('idle');
    // The second (highlight) request was never made for a session that ended.
    expect(requests()).toEqual([{ kind: 'navigate', section: 'dashboard' }]);
  });

  it('Stop ends it, says nothing else changed, and stopping again is rejected', async () => {
    await tour.start('site_tour');
    const result = tour.stop();
    expect(result).toMatchObject({ status: 'done', verifiedBy: 'tour-state' });
    expect(result.detail).toMatch(/stopped/i);
    expect(tour.state()).toMatchObject({ phase: 'idle', index: -1, stopId: null });
    expect(tour.state().ended).toMatchObject({ reason: 'stopped' });
    expect(clear).toHaveBeenCalled();
    expect(tour.stop().status).toBe('rejected');
  });

  it('keeps nothing in browser storage, only in memory', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    await tour.start('site_tour');
    await tour.next();
    tour.stop();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('starting again ends the earlier tour in this controller first', async () => {
    await tour.start('site_tour');
    await tour.next();
    const result = await tour.start('guided_demo');
    expect(result.status).toBe('done');
    expect(tour.state()).toMatchObject({ tour: 'guided_demo', index: 0 });
    expect(tour.state().ended).toBeNull();
  });

  it('only one tour runs at a time across controllers: a second one replaces the first', async () => {
    const first = tour;
    await first.start('site_tour');
    const authB = createAssistAuthorization(() => true);
    authB.grant();
    const second = createTourController({ executor: { run: vi.fn<Run>(async (request) => okFor(request)) }, auth: authB, highlight: { clear: vi.fn() }, language: () => 'en' });
    await second.start('site_tour');
    expect(first.state().phase).toBe('idle');
    expect(first.state().ended?.reason).toBe('replaced');
    expect(second.state().phase).toBe('running');
    second.dispose();
  });

  it('disposing stops it and ignores later revokes', async () => {
    await tour.start('site_tour');
    tour.dispose();
    expect(tour.state().phase).toBe('idle');
    auth.revoke('user');
    expect(events.filter((event) => event.type === 'ended')).toHaveLength(1);
  });
});

describe('reading the tour state', () => {
  it('says which stop is open, from the app’s own state', async () => {
    await tour.start('site_tour');
    await tour.next();
    const status = tour.status();
    expect(status).toMatchObject({ status: 'done', action: 'tour_status', verifiedBy: 'tour-state' });
    expect(status.data).toMatchObject({ phase: 'running', tour: 'site_tour', stop: 'document_review', position: 2, total: 8 });
  });

  it('says plainly that no tour is running, and why the last one ended', async () => {
    expect(tour.status().data).toMatchObject({ phase: 'idle', tour: null });
    await tour.start('site_tour');
    auth.revoke('urgent');
    expect(tour.status().data).toMatchObject({ phase: 'idle', ended: 'urgent' });
  });

  it('notifies subscribers of every state change, and stops notifying after unsubscribe', async () => {
    const seen: string[] = [];
    const off = tour.subscribe(() => seen.push(tour.state().stopId ?? 'none'));
    await tour.start('site_tour');
    await tour.next();
    off();
    tour.stop();
    expect(seen).toContain('dashboard');
    expect(seen).toContain('document_review');
    expect(seen.at(-1)).not.toBe('none');
  });
});

describe('a stale ending', () => {
  it('is forgotten when the person turns guidance on again, so an old message is not shown', async () => {
    await tour.start('site_tour');
    auth.revoke('urgent');
    expect(tour.state().ended?.reason).toBe('urgent');
    auth.grant();
    expect(tour.state().ended).toBeNull();
    expect(tour.state().phase).toBe('idle');
  });
});

describe('starting a new session', () => {
  it('reset() forgets how the last tour ended, but never touches a running tour', async () => {
    await tour.start('site_tour');
    tour.reset();
    expect(tour.state().phase).toBe('running');
    auth.revoke('user');
    expect(tour.state().ended?.reason).toBe('guidance-off');
    tour.reset();
    expect(tour.state().ended).toBeNull();
  });
});

describe('a confirmation card that appears while a stop is opening', () => {
  function held(on: 'navigate' | 'highlight') {
    let waiting = false;
    let hits = 0;
    const executor = vi.fn<Run>(async (request) => {
      if (request.kind === on && (hits += 1) === 2) waiting = true;
      return okFor(request);
    });
    tour.dispose();
    const controller = createTourController({
      executor: { run: executor },
      auth,
      highlight: { clear },
      language: () => language,
      mayMove: () => !waiting,
    });
    controller.onEvent((event) => events.push(event));
    tour = controller;
    return { executor, answer: () => (waiting = false) };
  }

  it('withholds the narration and the outline when the card arrives during the last step', async () => {
    held('highlight');
    await tour.start('site_tour');
    const verifiedBefore = events.filter((event) => event.type === 'verified').length;
    clear.mockClear();
    const reply = await tour.next();
    expect(reply.status).toBe('rejected');
    expect(clear).toHaveBeenCalled();
    expect(events.filter((event) => event.type === 'verified')).toHaveLength(verifiedBefore);
    expect(tour.state()).toMatchObject({ phase: 'paused', verified: false, busy: false, index: 1 });
  });

  it('shows the held stop on Next, before anything after it', async () => {
    const { answer } = held('navigate');
    await tour.start('site_tour');
    await tour.next();
    expect(tour.state()).toMatchObject({ verified: false, index: 1 });
    answer();
    const reply = await tour.next();
    expect(reply.status).toBe('done');
    expect(tour.state()).toMatchObject({ verified: true, index: 1 });
  });
});
