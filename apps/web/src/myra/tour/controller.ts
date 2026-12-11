/**
 * Runs a tour (see script.ts) one verified stop at a time.
 *
 * Every stop goes through the assistance executor: open the section (the
 * route changed and the page drew its heading), then point at the control
 * (it exists, is visible and is outlined). Only when the app has read that
 * back does the stop count as shown, the next stop become reachable, and
 * Myra be told anything. A stop that cannot be verified ends the whole tour
 * and says what happened; nothing after it is shown.
 *
 * The tour belongs to an assistance session the person turned on. When that
 * authorization ends for any reason (switch off, call over, sign-in change,
 * panel closed, urgent help) the tour ends with it and its state is cleared.
 * State is memory only; nothing is stored. It never moves keyboard focus.
 */
import type { AssistAuthorization, RevokeReason } from '../assist/authorization';
import type { AssistExecutor } from '../assist/executor';
import type { HighlightController } from '../assist/highlight';
import type { AssistRequest } from '../assist/policy';
import { doneResult, evidence, guardResult, notDone } from '../assist/result';
import type { ActionResult, AssistLanguage, TourToolName, VerifiedBy } from '../assist/types';
import { TOURS, isTourId, narrationFor, titleFor, type TourDefinition, type TourId, type TourStop } from './script';

export type TourEndReason = 'completed' | 'stopped' | 'guidance-off' | 'session-ended' | 'urgent' | 'failed' | 'replaced';

export interface TourState {
  readonly phase: 'idle' | 'running' | 'paused';
  readonly tour: TourId | null;
  /** Zero-based; -1 when no tour is running. While a stop is being checked this is the stop being checked. */
  readonly index: number;
  readonly total: number;
  readonly stopId: string | null;
  /** True only after the app read this stop back. */
  readonly verified: boolean;
  /** A stop is being checked right now. */
  readonly busy: boolean;
  /** Why the last tour ended; cleared when a new one starts. */
  readonly ended: {
    readonly reason: TourEndReason;
    /** One-based stop the tour was on, or null. */
    readonly atStop: number | null;
    /** What the app could not verify, for reason 'failed'. */
    readonly detail: string | null;
  } | null;
}

export type TourEvent =
  | {
      readonly type: 'verified';
      readonly tour: TourId;
      readonly index: number;
      readonly total: number;
      readonly stopId: string;
      readonly title: string;
      readonly narration: string;
      readonly language: AssistLanguage;
    }
  | {
      readonly type: 'ended';
      readonly tour: TourId | null;
      readonly reason: TourEndReason;
      readonly atStop: number | null;
      readonly detail: string | null;
    };

export interface TourController {
  state(): TourState;
  /** Called after every state change; pair with state() (an immutable snapshot). */
  subscribe(listener: () => void): () => void;
  /** Called with each verified stop and with the end of a tour. */
  onEvent(listener: (event: TourEvent) => void): () => void;
  start(tour: TourId): Promise<ActionResult>;
  next(): Promise<ActionResult>;
  back(): Promise<ActionResult>;
  pause(): ActionResult;
  resume(): ActionResult;
  stop(reason?: TourEndReason): ActionResult;
  status(): ActionResult;
  /** Forgets how the last tour ended (a new session starts); never touches a running tour. */
  reset(): void;
  /** Ends any tour, detaches from the authorization and ignores later calls. */
  dispose(): void;
}

export interface TourEnv {
  readonly executor: Pick<AssistExecutor, 'run'>;
  readonly auth: Pick<AssistAuthorization, 'isGranted' | 'subscribe'>;
  readonly highlight: Pick<HighlightController, 'clear'>;
  language(): AssistLanguage;
  /** False while a confirmation is on screen: the page must not move or be pointed at under it. */
  mayMove?(): boolean;
}

const IDLE: TourState = { phase: 'idle', tour: null, index: -1, total: 0, stopId: null, verified: false, busy: false, ended: null };

const NOT_AUTHORISED =
  'The person has not turned on guidance ("Let Myra guide me around the site"), so the tour cannot start. Nothing changed. Do not turn it on for them.';
const NO_TOUR = 'No tour is running. Nothing changed.';
const STILL_CHECKING = 'The app is still checking the current stop. Wait for the result. Nothing changed.';
const HELD = 'A confirmation is waiting for the person on screen, so this stop was not shown. The tour is paused on it. Do not say it is open.';
const TOUR_ENDED = 'The tour ended before this stop could be confirmed. Nothing is confirmed. Do not say it happened.';

const ENDED_DETAIL: Record<Exclude<TourEndReason, 'failed'>, string> = {
  completed: 'The tour is finished. Nothing was changed on any page.',
  stopped: 'The tour was stopped. Nothing else changed.',
  'guidance-off': 'The tour stopped because the person turned guidance off. Nothing else changed.',
  'session-ended': 'The tour stopped because the session ended. Nothing else changed.',
  urgent: 'The tour stopped because urgent help opened. Nothing else changed.',
  replaced: 'The tour stopped because another tour started. Nothing else changed.',
};

function endReasonFor(reason: RevokeReason | undefined): TourEndReason {
  if (reason === 'user') return 'guidance-off';
  if (reason === 'urgent') return 'urgent';
  return 'session-ended';
}

/** One tour at a time across the whole page: the live panel and the written guide share the page. */
let activeController: TourController | null = null;

export function createTourController(env: TourEnv): TourController {
  let state: TourState = IDLE;
  let epoch = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let definition: TourDefinition | null = null;
  let disposed = false;
  const listeners = new Set<() => void>();
  const eventListeners = new Set<(event: TourEvent) => void>();

  const change = (next: TourState): void => {
    state = next;
    for (const listener of [...listeners]) listener();
  };
  const emit = (event: TourEvent): void => {
    for (const listener of [...eventListeners]) listener(event);
  };
  const clearTimer = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const stopAt = (index: number): TourStop | undefined => definition?.stops[index];

  function release(): void {
    if (activeController === api) activeController = null;
  }

  /** Ends the running tour for `reason`; everything it held is cleared. */
  function end(reason: TourEndReason, detail: string | null = null): void {
    clearTimer();
    epoch += 1;
    const atStop = state.index >= 0 ? state.index + 1 : null;
    const tour = state.tour;
    definition = null;
    release();
    env.highlight.clear();
    change({ ...IDLE, ended: { reason, atStop, detail } });
    emit({ type: 'ended', tour, reason, atStop, detail });
  }

  function arm(): void {
    clearTimer();
    if (definition === null || !definition.autoAdvance || state.phase !== 'running' || !state.verified) return;
    const current = stopAt(state.index);
    if (current === undefined) return;
    const mine = epoch;
    timer = setTimeout(() => {
      timer = undefined;
      if (mine === epoch) void api.next();
    }, current.seconds * 1000);
  }

  function dataFor(extra: Record<string, unknown> = {}): Record<string, unknown> {
    const current = stopAt(state.index);
    const lang = env.language();
    return {
      phase: state.phase,
      tour: state.tour,
      stop: state.stopId,
      position: state.index >= 0 ? state.index + 1 : null,
      total: state.total,
      title: current === undefined ? null : titleFor(current, lang),
      busy: state.busy,
      verified: state.verified,
      ended: state.ended?.reason ?? null,
      language: lang,
      ...extra,
    };
  }

  const request = (kind: 'navigate' | 'highlight', stop: TourStop): AssistRequest =>
    kind === 'navigate'
      ? { kind: 'navigate', section: stop.section as string }
      : { kind: 'highlight', control: stop.control };

  /** Opens and verifies one stop. Ends the tour when it cannot be verified. */
  async function enter(index: number, action: TourToolName): Promise<ActionResult> {
    const current = stopAt(index)!;
    const total = definition!.stops.length;
    const mine = (epoch += 1);
    clearTimer();
    change({ ...state, phase: state.phase === 'paused' ? 'paused' : 'running', index, total, stopId: current.id, verified: false, busy: true, ended: null });

    const fail = (detail: string): ActionResult => {
      end('failed', detail);
      return notDone('failed', action, `${detail} The tour has stopped at stop ${index + 1} of ${total}; no later stop was shown.`);
    };

    // A card appeared while the stop was opening: nothing further is done to the page.
    const held = (): ActionResult => {
      env.highlight.clear();
      change({ ...state, phase: 'paused', verified: false, busy: false });
      return notDone('rejected', action, HELD);
    };
    const waiting = (): boolean => env.mayMove?.() === false;

    let proof: Exclude<VerifiedBy, 'none'> = 'tour-state';
    const steps: ('navigate' | 'highlight')[] = [];
    if (current.section !== null) steps.push('navigate');
    if (current.control !== null) steps.push('highlight');
    for (const kind of steps) {
      if (mine !== epoch || disposed) return notDone('rejected', action, TOUR_ENDED);
      if (!env.auth.isGranted()) {
        end('session-ended');
        return notDone('rejected', action, TOUR_ENDED);
      }
      if (waiting()) return held();
      let result: ActionResult;
      try {
        result = guardResult(await env.executor.run(request(kind, current), { granted: true, confirmed: false }));
      } catch {
        if (mine !== epoch || disposed) return notDone('rejected', action, TOUR_ENDED);
        return fail('The app hit a problem and could not confirm this stop.');
      }
      if (mine !== epoch || disposed) return notDone('rejected', action, TOUR_ENDED);
      if (result.status !== 'done') return fail(result.detail);
      proof = result.verifiedBy as Exclude<VerifiedBy, 'none'>;
    }

    if (waiting()) return held();
    change({ ...state, verified: true, busy: false });
    const lang = env.language();
    const narration = narrationFor(current, lang);
    const title = titleFor(current, lang);
    emit({ type: 'verified', tour: state.tour!, index, total, stopId: current.id, title, narration, language: lang });
    arm();
    const where = `Stop ${index + 1} of ${total}, "${titleFor(current, 'en')}"`;
    return doneResult(
      action,
      steps.length === 0
        ? `${where}, is showing. It has no page action; the app only confirmed its own place in the tour.`
        : `${where}, is open and the app verified it.`,
      evidence(proof),
      dataFor({ narration }),
    );
  }

  const api: TourController = {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onEvent(listener) {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },

    async start(tour) {
      if (disposed || !isTourId(tour)) return notDone('rejected', 'start_tour', 'That is not a tour Myra can start. Nothing changed.');
      if (!env.auth.isGranted()) return notDone('rejected', 'start_tour', NOT_AUTHORISED);
      if (activeController !== null && activeController !== api) activeController.stop('replaced');
      if (state.phase !== 'idle') {
        // Starting again from this controller restarts quietly.
        clearTimer();
        epoch += 1;
        env.highlight.clear();
      }
      activeController = api;
      definition = TOURS[tour];
      change({ ...IDLE, phase: 'running', tour, total: definition.stops.length });
      return enter(0, 'start_tour');
    },

    async next() {
      if (state.phase === 'idle') return notDone('rejected', 'tour_next', NO_TOUR);
      if (state.busy) return notDone('rejected', 'tour_next', STILL_CHECKING);
      // A stop held back by a card is shown before anything after it.
      if (!state.verified) return enter(state.index, 'tour_next');
      if (state.index >= state.total - 1) {
        end('completed');
        return doneResult('tour_next', ENDED_DETAIL.completed, evidence('tour-state'), dataFor());
      }
      return enter(state.index + 1, 'tour_next');
    },

    async back() {
      if (state.phase === 'idle') return notDone('rejected', 'tour_next', NO_TOUR);
      if (state.busy) return notDone('rejected', 'tour_next', STILL_CHECKING);
      if (state.index <= 0) return notDone('rejected', 'tour_next', 'This is the first stop, so there is no earlier one. Nothing changed.');
      return enter(state.index - 1, 'tour_next');
    },

    pause() {
      if (state.phase !== 'running') return notDone('rejected', 'tour_status', state.phase === 'paused' ? 'The tour is already paused. Nothing changed.' : NO_TOUR);
      clearTimer();
      change({ ...state, phase: 'paused' });
      return doneResult('tour_status', 'The tour is paused on the current stop.', evidence('tour-state'), dataFor());
    },

    resume() {
      if (state.phase !== 'paused') return notDone('rejected', 'tour_status', state.phase === 'running' ? 'The tour is not paused. Nothing changed.' : NO_TOUR);
      change({ ...state, phase: 'running' });
      if (!state.verified && !state.busy) void enter(state.index, 'tour_next');
      else arm();
      return doneResult('tour_status', 'The tour is running again.', evidence('tour-state'), dataFor());
    },

    stop(reason = 'stopped') {
      if (state.phase === 'idle') return notDone('rejected', 'tour_stop', NO_TOUR);
      end(reason);
      return doneResult('tour_stop', ENDED_DETAIL[reason as Exclude<TourEndReason, 'failed'>] ?? ENDED_DETAIL.stopped, evidence('tour-state'), dataFor());
    },

    status() {
      if (state.phase === 'idle') {
        return doneResult(
          'tour_status',
          state.ended === null ? NO_TOUR : `No tour is running. The last one ended: ${state.ended.reason}.`,
          evidence('tour-state'),
          dataFor(),
        );
      }
      return doneResult(
        'tour_status',
        state.busy
          ? 'The app is still checking this stop. Do not say it is open yet.'
          : `The tour is ${state.phase}, on stop ${state.index + 1} of ${state.total}.`,
        evidence('tour-state'),
        dataFor(),
      );
    },

    reset() {
      if (!disposed && state.phase === 'idle' && state.ended !== null) change({ ...state, ended: null });
    },

    dispose() {
      if (disposed) return;
      if (state.phase !== 'idle') end('session-ended');
      disposed = true;
      stopWatching();
      listeners.clear();
      eventListeners.clear();
    },
  };

  const stopWatching = env.auth.subscribe((changed) => {
    if (disposed) return;
    // Turning guidance on again forgets how the last tour ended, so an old message is not shown.
    if (changed.granted) {
      if (state.phase === 'idle' && state.ended !== null) change({ ...state, ended: null });
      return;
    }
    if (state.phase === 'idle') return;
    end(endReasonFor(changed.reason));
  });
  return api;
}
