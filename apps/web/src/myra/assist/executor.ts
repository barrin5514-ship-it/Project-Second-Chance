/**
 * Carries out a request from Myra against the real page and reports only what
 * the application itself verified.
 *
 * Order of every request: the tier policy decides (reject / confirm first /
 * run); only then is the page touched; and a result says 'done' only after a
 * read-back succeeded: the route changed and the new page drew its heading,
 * the control exists and is visible and now carries the outline, or the state
 * that proves a press worked. A timeout is 'failed', never 'done'.
 *
 * `grant.confirmed` is true only when the person pressed Confirm change on the
 * confirmation card for this exact request; Myra has no way to set it.
 */
import { LIVE_SECTIONS, isAllowedSection, type LiveSection } from '../liveJourneyActions';
import { lookupDocumentType } from './documents';
import { findControl, isVisible, pageHeading, visibleControlIds, waitUntil, revealNav } from './dom';
import type { HighlightController } from './highlight';
import { decide, type AssistRequest } from './policy';
import { currentSection, lookupControl, type ControlSpec } from './registry';
import { createCaseReview } from './caseReviewActions';
import { doneResult, evidence, notDone } from './result';
import { STAGE2_REJECTIONS, createStage2 } from './stage2';
import type { ActionResult, AssistLanguage, AssistToolName, Prepared } from './types';

export interface AssistEnv {
  readonly doc: Document;
  pathname(): string;
  /** Opens the section the way a confirmed navigation does; false when nothing accepted it. */
  navigate(section: LiveSection): boolean;
  language(): AssistLanguage;
  readonly highlight: HighlightController;
  /** How long to wait for a read-back before reporting failed. */
  readonly timeoutMs?: number;
  readonly pollMs?: number;
}

export interface Grant {
  /** The person turned on assistance for this live session. */
  readonly granted: boolean;
  /** The person confirmed this exact request on the confirmation card. */
  readonly confirmed: boolean;
}

export interface AssistExecutor {
  run(request: AssistRequest, grant: Grant): Promise<ActionResult>;
  /**
   * For a section change the person confirmed and the app carried out itself:
   * call before it, then run the returned check after it. It only reads.
   */
  expectNavigation(section: LiveSection): () => Promise<ActionResult>;
  /**
   * Stage 2 requests that always need the person's Confirm (a field value, a
   * save): checks everything that can be checked now, highlights the field, and
   * returns the card to show, or the result to answer with. It changes nothing.
   */
  prepare(request: AssistRequest, granted: boolean): Prepared;
}

const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_POLL_MS = 25;

const TOOL: Record<AssistRequest['kind'], AssistToolName> = {
  navigate: 'navigate_to_section',
  highlight: 'highlight_control',
  press: 'press_control',
  'page-state': 'get_page_state',
  'select-document-type': 'select_document_type',
  'propose-field': 'propose_field_value',
  'save-field': 'save_field_value',
  'case-open': 'case_review_open',
  'case-status': 'case_review_status',
  'case-go-to-event': 'case_go_to_event',
  'case-highlight-evidence': 'case_highlight_evidence',
  'case-explain-event': 'case_explain_event',
};

const normal = (path: string): string => path.replace(/\/+$/, '') || '/';

const REJECTIONS: Record<string, string> = {
  unsupported_section: 'That is not a section Myra can open. Nothing changed.',
  unknown_control: 'That is not a control Myra can point at. Nothing changed.',
  control_not_pressable: 'Myra cannot press that control. Nothing changed.',
  unknown_case_item: 'That is not an event or concern Myra can point at. Nothing changed.',
  assistance_not_authorised:
    'The person has not turned on "Let Myra guide me around the site", so Myra cannot read the page. Nothing changed. Do not turn it on for them.',
};

export function createAssistExecutor(env: AssistEnv): AssistExecutor {
  const timeout = env.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const poll = env.pollMs ?? DEFAULT_POLL_MS;
  const labelOf = (spec: ControlSpec): string => spec.label[env.language()];
  const stage2 = createStage2(env, timeout, poll);
  const caseReview = createCaseReview(env, timeout, poll);

  /**
   * Takes the "before" picture now and returns the check to run once the page
   * change has been requested. The check only reads: it never asks for the change.
   */
  function expectNavigation(section: LiveSection): () => Promise<ActionResult> {
    const action = TOOL.navigate;
    const target = LIVE_SECTIONS[section]!;
    const targetPath = normal(target.path);
    const beforeNode = pageHeading(env.doc);
    const beforeText = beforeNode?.textContent ?? '';
    const alreadyThere = normal(env.pathname()) === targetPath && beforeNode !== null;
    return async () => {
      if (alreadyThere) {
        return doneResult(action, `${target.label} was already open. The app confirmed it.`, evidence('route-and-page'));
      }
      const arrived = await waitUntil(
        () => {
          if (normal(env.pathname()) !== targetPath) return false;
          const now = pageHeading(env.doc);
          return now !== null && (now !== beforeNode || (now.textContent ?? '') !== beforeText);
        },
        timeout,
        poll,
      );
      if (!arrived) {
        return notDone(
          'failed',
          action,
          `The app could not confirm that ${target.label} opened. Do not say it did; ask the person to check the screen.`,
        );
      }
      return doneResult(action, `Opened ${target.label}. The app confirmed the page changed.`, evidence('route-and-page'));
    };
  }

  async function navigate(section: LiveSection): Promise<ActionResult> {
    const finish = expectNavigation(section);
    const target = LIVE_SECTIONS[section]!;
    const here = normal(env.pathname()) === normal(target.path) && pageHeading(env.doc) !== null;
    if (!here && !env.navigate(section)) {
      return notDone('failed', TOOL.navigate, `The app could not open ${target.label}. Nothing changed. Do not say it opened.`);
    }
    return finish();
  }

  /** The one visible element for a control on the page it belongs to, or why not. */
  function locate(spec: ControlSpec): { element: HTMLElement } | { failure: ActionResult } {
    const action = TOOL.highlight;
    const here = currentSection(env.pathname());
    if (spec.pages !== 'any' && (here === null || !spec.pages.includes(here))) {
      return {
        failure: notDone('failed', action, `"${labelOf(spec)}" is not on this page. Nothing changed. Do not describe it as if it were.`),
      };
    }
    let found = findControl(env.doc, spec.id);
    if (found.kind === 'hidden' && spec.id.startsWith('nav.')) {
      revealNav(env.doc);
      found = findControl(env.doc, spec.id);
    }
    if (found.kind === 'found') return { element: found.element };
    const why =
      found.kind === 'ambiguous'
        ? 'it appears more than once, so the app will not guess which one'
        : found.kind === 'hidden'
          ? 'it is not visible right now'
          : 'the app cannot see it';
    return { failure: notDone('failed', action, `The app cannot point at "${labelOf(spec)}": ${why}. Nothing changed.`) };
  }

  async function highlight(spec: ControlSpec): Promise<ActionResult> {
    const action = TOOL.highlight;
    const located = locate(spec);
    if ('failure' in located) return located.failure;
    env.highlight.point(located.element, spec.id);
    if (env.highlight.current()?.id !== spec.id || !located.element.hasAttribute('data-myra-pointing')) {
      return notDone('failed', action, `The app could not confirm it pointed at "${labelOf(spec)}". Nothing changed.`);
    }
    return doneResult(
      action,
      `Pointing at "${labelOf(spec)}": it is outlined on screen for a few seconds.`,
      evidence('element-highlighted'),
    );
  }

  const stateOf = (spec: ControlSpec, element: HTMLElement): string => {
    switch (spec.verify?.kind) {
      case 'expanded': {
        const details = element.tagName === 'SUMMARY' ? element.parentElement : null;
        return details instanceof HTMLDetailsElement ? String(details.open) : (element.getAttribute('aria-expanded') ?? '');
      }
      case 'current':
        return element.getAttribute('aria-current') ?? '';
      case 'state':
      case 'changed': {
        const anchor = findControl(env.doc, spec.verify.anchor);
        return anchor.kind === 'found' ? (anchor.element.getAttribute('data-myra-state') ?? '') : '';
      }
      default:
        return '';
    }
  };

  async function press(spec: ControlSpec): Promise<ActionResult> {
    const action = TOOL.press;
    const verify = spec.verify;
    if (verify === undefined) {
      return notDone('rejected', action, 'Myra cannot press that control because the app cannot confirm its result. Nothing changed.');
    }
    const located = locate(spec);
    if ('failure' in located) return { ...located.failure, action };
    const element = located.element;
    if ((element as HTMLButtonElement).disabled || element.getAttribute('aria-disabled') === 'true') {
      return notDone('failed', action, `"${labelOf(spec)}" is turned off right now, so it was not pressed. Nothing changed.`);
    }
    const before = stateOf(spec, element);
    env.highlight.point(element, spec.id);
    element.click();
    const read = (): boolean => {
      const again = findControl(env.doc, spec.id);
      const node = again.kind === 'found' ? again.element : element;
      switch (verify.kind) {
        case 'expanded':
          return stateOf(spec, node) !== before && isVisible(node);
        case 'current':
          return node.getAttribute('aria-current') === 'page';
        case 'state':
          return stateOf(spec, node) === verify.equals;
        case 'changed':
          return stateOf(spec, node) !== '' && stateOf(spec, node) !== before;
        case 'appears':
          return findControl(env.doc, verify.anchor).kind === 'found';
      }
    };
    if (!(await waitUntil(read, timeout, poll))) {
      return notDone(
        'failed',
        action,
        `The app pressed "${labelOf(spec)}" but could not confirm the result. Do not say it worked; ask the person to check the screen.`,
      );
    }
    const what =
      verify.kind === 'expanded'
        ? 'it changed open or closed'
        : verify.kind === 'current'
          ? 'it is now the selected tab'
          : verify.kind === 'appears'
            ? 'the box it opens is now on screen'
            : 'the app read back the new state';
    return doneResult(action, `Pressed "${labelOf(spec)}". The app confirmed ${what}.`, evidence('control-state'));
  }

  function pageState(): ActionResult {
    const section = currentSection(env.pathname());
    const controls = visibleControlIds(env.doc).flatMap((id) => {
      const spec = lookupControl(id);
      if (spec === undefined || spec.actions.length === 0) return [];
      if (spec.pages !== 'any' && (section === null || !spec.pages.includes(section))) return [];
      return [
        {
          id,
          label: labelOf(spec),
          highlight: spec.actions.includes('highlight'),
          press: spec.actions.includes('press'),
          confirmFirst: spec.actions.includes('press') && spec.tier === 1,
        },
      ];
    });
    const heading = (pageHeading(env.doc)?.textContent ?? '').trim().slice(0, 120);
    return doneResult(
      TOOL['page-state'],
      'Read the open page: its section, its heading and the controls Myra may use.',
      evidence('page-read'),
      { section, sectionLabel: section === null ? null : LIVE_SECTIONS[section]!.label, heading, controls },
    );
  }

  return {
    expectNavigation,
    prepare: (request, granted) => {
      if (request.kind !== 'case-open') return stage2.prepare(request, granted);
      const decision = decide(request, granted);
      if (decision.outcome === 'reject') {
        return { kind: 'result', result: notDone('rejected', TOOL[request.kind], REJECTIONS[decision.reason] ?? 'That is not allowed. Nothing changed.') };
      }
      return caseReview.prepare();
    },
    async run(request, grant) {
      const action = TOOL[request.kind];
      const decision = decide(request, grant.granted);
      if (decision.outcome === 'reject') {
        return notDone(
          'rejected',
          action,
          REJECTIONS[decision.reason] ?? STAGE2_REJECTIONS[decision.reason] ?? 'That is not allowed. Nothing changed.',
        );
      }
      if (decision.outcome === 'confirm' && !grant.confirmed) {
        return notDone(
          'needs_confirmation',
          action,
          'The person has to confirm this in the app first. Nothing has changed yet. Do not say it happened.',
        );
      }
      try {
        switch (request.kind) {
          case 'navigate':
            return isAllowedSection(request.section)
              ? await navigate(request.section)
              : notDone('rejected', action, REJECTIONS['unsupported_section']!);
          case 'highlight':
            return await highlight(lookupControl(request.control)!);
          case 'press':
            return await press(lookupControl(request.control)!);
          case 'page-state':
            return pageState();
          case 'select-document-type':
            return await stage2.selectDocumentType(lookupDocumentType(request.type)!);
          case 'propose-field':
            return await stage2.fill(request);
          case 'save-field':
            return await stage2.save(request);
          case 'case-open':
            return await caseReview.open();
          case 'case-status':
            return caseReview.status();
          case 'case-go-to-event':
            return await caseReview.goToEvent(String(request.event));
          case 'case-highlight-evidence':
            return await caseReview.highlightEvidence(String(request.item));
          case 'case-explain-event':
            return await caseReview.explainEvent(String(request.event));
        }
      } catch {
        return notDone('failed', action, 'The app hit a problem and could not confirm the result. Nothing is confirmed.');
      }
    },
  };
}
