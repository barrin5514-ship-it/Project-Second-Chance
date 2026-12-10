/**
 * Case Review actions the executor carries out for Myra. Like every other
 * action here they touch the page only after the tier policy allowed them and
 * report "done" only after reading the effect back from the page.
 *
 * What Myra is told is deliberately small: counts, the report state, and the
 * short neutral labels the app's own case index gave each event or concern.
 * Never an excerpt from a paper, never the plain-words explanation, never
 * anything the person typed (a corrected event carries no label at all).
 * An event or concern is found by comparing its id with the ids the page
 * carries; nothing Myra sends is ever used to build a selector.
 */
import { findControl, visibleControlsWithPrefix, waitUntil } from './dom';
import type { AssistEnv } from './executor';
import { currentSection } from './registry';
import { doneResult, evidence, notDone } from './result';
import type { ActionResult, AssistToolName, Prepared } from './types';

const EVENT_PREFIX = 'case.event.';
const EVIDENCE_PREFIX = 'case.evidence.';
const CONCERN_PREFIX = 'case.concern.';
const MAX_LISTED = 40;
const MAX_LABEL = 120;

export interface CaseReviewActions {
  prepare(): Prepared;
  open(): Promise<ActionResult>;
  status(): ActionResult;
  goToEvent(id: string): Promise<ActionResult>;
  highlightEvidence(id: string): Promise<ActionResult>;
  explainEvent(id: string): Promise<ActionResult>;
}

export function createCaseReview(env: AssistEnv, timeout: number, poll: number): CaseReviewActions {
  const onPage = (): boolean => currentSection(env.pathname()) === 'case_review';
  const num = (element: HTMLElement, name: string): number => Number(element.getAttribute(name) ?? 0) || 0;

  const anchor = (): HTMLElement | null => {
    if (!onPage()) return null;
    const found = findControl(env.doc, 'case.state');
    return found.kind === 'found' ? found.element : null;
  };
  const pageState = (): string => anchor()?.getAttribute('data-myra-state') ?? 'absent';
  const counts = (element: HTMLElement) => ({
    events: num(element, 'data-myra-events'),
    concerns: num(element, 'data-myra-concerns'),
    missing: num(element, 'data-myra-missing'),
  });

  const notOpen = (action: AssistToolName): ActionResult =>
    notDone('failed', action, 'Case Review is not the page that is open, so the app cannot do that. Nothing changed. Do not describe it as if it were.');
  const notLoaded = (action: AssistToolName): ActionResult =>
    notDone('failed', action, 'The practice case is not open on screen yet. Nothing changed. Ask the person to open it first.');

  /** The one visible element for an id the page carries, or why not. */
  function locate(action: AssistToolName, control: string): { element: HTMLElement } | { failure: ActionResult } {
    const found = findControl(env.doc, control);
    if (found.kind === 'found') return { element: found.element };
    const why =
      found.kind === 'ambiguous'
        ? 'it appears more than once, so the app will not guess which one'
        : found.kind === 'hidden'
          ? 'it is not visible right now'
          : 'it is not on this page';
    return { failure: notDone('failed', action, `The app cannot point at that: ${why}. Nothing changed. Do not describe it as if it were there.`) };
  }

  function prepare(): Prepared {
    const element = anchor();
    if (element !== null && element.getAttribute('data-myra-state') === 'loaded') {
      return {
        kind: 'result',
        result: doneResult('case_review_open', 'The practice case is already open on screen. The app read that from the page.', evidence('page-read'), {
          ...counts(element),
        }),
      };
    }
    return { kind: 'card', card: { kind: 'case-review-open' } };
  }

  async function open(): Promise<ActionResult> {
    const action: AssistToolName = 'case_review_open';
    if (!onPage()) {
      if (!env.navigate('case_review')) {
        return notDone('failed', action, 'The app could not open Case Review. Nothing changed. Do not say it opened.');
      }
      const arrived = await waitUntil(() => anchor() !== null, timeout, poll);
      if (!arrived) {
        return notDone('failed', action, 'The app could not confirm that Case Review opened. Do not say it did; ask the person to check the screen. Nothing is confirmed.');
      }
    }
    const before = anchor();
    if (before !== null && before.getAttribute('data-myra-state') === 'loaded') {
      return doneResult(action, 'The practice case was already open on screen. The app read that from the page.', evidence('page-read'), { ...counts(before) });
    }
    const button = findControl(env.doc, 'case.open');
    if (button.kind === 'found' && !(button.element as HTMLButtonElement).disabled) button.element.click();
    else if (!['opening', 'loading'].includes(pageState())) {
      return notDone('failed', action, 'The app cannot find the button that opens the practice case. Nothing changed. Do not say it opened.');
    }
    const settled = await waitUntil(() => ['loaded', 'error'].includes(pageState()), timeout * 3, poll);
    const element = anchor();
    if (!settled || element === null || element.getAttribute('data-myra-state') !== 'loaded') {
      return notDone(
        'failed',
        action,
        'The app could not confirm that the practice case opened. Do not say it did; ask the person to check the screen. Nothing is confirmed.',
      );
    }
    return doneResult(
      action,
      'Opened the practice case. The app read it back: it is on screen with its timeline and concerns.',
      evidence('saved-state'),
      { ...counts(element) },
    );
  }

  function status(): ActionResult {
    const action: AssistToolName = 'case_review_status';
    const element = anchor();
    if (element === null) {
      return doneResult(action, 'Case Review is not the page that is open. The app read that from the page.', evidence('page-read'), { pageOpen: false });
    }
    const state = element.getAttribute('data-myra-state') ?? 'unknown';
    const base = { pageOpen: true, state, ...counts(element), report: element.getAttribute('data-myra-report') ?? 'none' };
    if (state !== 'loaded') {
      return doneResult(action, 'Read Case Review: the practice case is not open on screen yet.', evidence('page-read'), base);
    }
    const eventList = visibleControlsWithPrefix(env.doc, EVENT_PREFIX)
      .slice(0, MAX_LISTED)
      .map((item) => {
        const corrected = item.getAttribute('data-myra-corrected') === 'true';
        const label = corrected ? null : item.getAttribute('data-myra-label');
        return {
          id: (item.getAttribute('data-myra-control') ?? '').slice(EVENT_PREFIX.length),
          kind: item.getAttribute('data-myra-kind') ?? 'unknown',
          corrected,
          ...(label === null ? {} : { label: label.slice(0, MAX_LABEL) }),
        };
      });
    const concernList = visibleControlsWithPrefix(env.doc, CONCERN_PREFIX)
      .slice(0, MAX_LISTED)
      .map((item) => ({
        id: (item.getAttribute('data-myra-control') ?? '').slice(CONCERN_PREFIX.length),
        rule: item.getAttribute('data-myra-rule') ?? 'unknown',
        label: (item.getAttribute('data-myra-label') ?? '').slice(0, MAX_LABEL),
      }));
    return doneResult(action, 'Read Case Review: the counts, the report state and short labels. No page text is included.', evidence('page-read'), {
      ...base,
      eventList,
      concernList,
    });
  }

  async function goToEvent(id: string): Promise<ActionResult> {
    const action: AssistToolName = 'case_go_to_event';
    if (!onPage()) return notOpen(action);
    if (pageState() !== 'loaded') return notLoaded(action);
    const control = `${EVENT_PREFIX}${id}`;
    const located = locate(action, control);
    if ('failure' in located) return located.failure;
    env.highlight.point(located.element, control);
    if (env.highlight.current()?.id !== control || !located.element.hasAttribute('data-myra-pointing')) {
      return notDone('failed', action, 'The app could not confirm it pointed at that event. Nothing changed.');
    }
    const corrected = located.element.getAttribute('data-myra-corrected') === 'true';
    const label = corrected ? null : located.element.getAttribute('data-myra-label');
    return doneResult(action, 'Pointing at that event: it is outlined on screen for a few seconds.', evidence('element-highlighted'), {
      kind: located.element.getAttribute('data-myra-kind') ?? 'unknown',
      corrected,
      ...(label === null ? {} : { label: label.slice(0, MAX_LABEL) }),
    });
  }

  async function highlightEvidence(id: string): Promise<ActionResult> {
    const action: AssistToolName = 'case_highlight_evidence';
    if (!onPage()) return notOpen(action);
    if (pageState() !== 'loaded') return notLoaded(action);
    const control = `${EVIDENCE_PREFIX}${id}`;
    let located = locate(action, control);
    if ('failure' in located) return located.failure;
    if (located.element.getAttribute('aria-expanded') === 'false') {
      located.element.click();
      const opened = await waitUntil(() => {
        const again = findControl(env.doc, control);
        return again.kind === 'found' && again.element.getAttribute('aria-expanded') === 'true';
      }, timeout, poll);
      if (!opened) {
        return notDone('failed', action, 'The app could not confirm the page opened. Do not say it did; ask the person to check the screen. Nothing is confirmed.');
      }
      located = locate(action, control);
      if ('failure' in located) return located.failure;
    }
    env.highlight.point(located.element, control);
    if (env.highlight.current()?.id !== control || !located.element.hasAttribute('data-myra-pointing')) {
      return notDone('failed', action, 'The app could not confirm it pointed at that. Nothing changed.');
    }
    return doneResult(
      action,
      'The page it comes from is open on screen and outlined for a few seconds. Its words stay on the screen; the app does not give them to you.',
      evidence('element-highlighted'),
    );
  }

  async function explainEvent(id: string): Promise<ActionResult> {
    const action: AssistToolName = 'case_explain_event';
    if (!onPage()) return notOpen(action);
    if (pageState() !== 'loaded') return notLoaded(action);
    const control = `${EVENT_PREFIX}${id}`;
    const located = locate(action, control);
    if ('failure' in located) return located.failure;
    const toggle = located.element.querySelector<HTMLElement>('[data-case-explain]');
    if (toggle === null) {
      return notDone('failed', action, 'The app cannot find the explanation button for that event. Nothing changed.');
    }
    const isOpen = (): boolean => {
      const again = findControl(env.doc, control);
      return again.kind === 'found' && again.element.getAttribute('data-myra-explained') === 'true';
    };
    if (!isOpen()) toggle.click();
    if (!(await waitUntil(isOpen, timeout, poll))) {
      return notDone('failed', action, 'The app could not confirm the explanation opened. Do not say it did; ask the person to check the screen. Nothing is confirmed.');
    }
    const again = locate(action, control);
    if ('failure' in again) return again.failure;
    env.highlight.point(again.element, control);
    return doneResult(
      action,
      "The plain-words explanation for that event is open on the person's screen. The app does not give you its text: tell them it is open and ask them to read it.",
      evidence('control-state'),
    );
  }

  return { prepare, open, status, goToEvent, highlightEvidence, explainEvent };
}
