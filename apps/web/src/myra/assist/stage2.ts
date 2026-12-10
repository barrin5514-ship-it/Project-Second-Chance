/**
 * Stage 2 actions the executor carries out: choosing a sample-document type,
 * and preparing / filling / saving a field. Like the stage 1 executor, every
 * one touches the page only after the tier policy allowed it and returns
 * 'done' only after reading the effect back from the page.
 *
 * Fields are found by fixed registered ids (forms.ts); nothing Myra sends is
 * ever used to build a selector. Document text is never read: the only values
 * read back are the ones the person confirmed on a card.
 */
import { dispatchLiveAction } from '../liveJourneyActions';
import { decide, type AssistRequest } from './policy';
import { lookupDocumentType, type DocumentTypeSpec } from './documents';
import { findControl, waitUntil } from './dom';
import { lookupField, validateFieldText, type FieldSpec } from './forms';
import type { AssistEnv } from './executor';
import { currentSection } from './registry';
import { doneResult, evidence, notDone } from './result';
import type { ActionResult, AssistToolName, Prepared } from './types';

/** Plain, factual refusals for the stage 2 reasons the policy gives. */
export const STAGE2_REJECTIONS: Readonly<Record<string, string>> = {
  unknown_document_type: 'That is not a document type Myra can choose. Nothing changed.',
  unknown_field: 'That is not a field Myra can fill in. Nothing changed.',
  field_not_savable:
    'Myra cannot save that one: the page saves the response draft by itself, and Myra has no save for it. Nothing changed.',
  text_not_text: 'Myra needs plain text for that field. Nothing changed.',
  text_empty: 'There were no words to put in that field. Nothing changed.',
  text_too_long: 'Those words are longer than that field allows, so nothing was offered. Nothing changed.',
  text_unsafe:
    'Those words cannot be offered: the field never takes passwords, identification or card numbers, or hidden characters, and a single-line field takes one line. Nothing changed.',
  assistance_not_authorised:
    'The person has not turned on "Let Myra guide me around the site", so Myra cannot fill in fields. Nothing changed. Do not turn it on for them.',
};

const stateAttribute = (doc: Document, id: string): string | null => {
  const found = findControl(doc, id);
  return found.kind === 'found' ? found.element.getAttribute('data-myra-state') : null;
};

const stepNumber = (doc: Document): number => {
  const match = /^step-(\d+)$/.exec(stateAttribute(doc, 'journey.step') ?? '');
  return match === null ? 0 : Number(match[1]);
};

export interface Stage2 {
  selectDocumentType(spec: DocumentTypeSpec): Promise<ActionResult>;
  prepare(request: AssistRequest, granted: boolean): Prepared;
  fill(request: Extract<AssistRequest, { kind: 'propose-field' }>): Promise<ActionResult>;
  save(request: Extract<AssistRequest, { kind: 'save-field' }>): Promise<ActionResult>;
}

/** How long a draft addition waits for the page's own autosave to report. */
const SETTLE_MS = 3_000;

/**
 * Names the document on screen: the page, the kind of document and, where the page says so, which opened
 * document. A card made on one document must never be confirmed onto another.
 */
function documentKey(env: AssistEnv): string {
  const marker = env.doc.querySelector('[data-myra-control="docs.opened-type"]');
  return [env.pathname(), marker?.getAttribute('data-myra-state') ?? '', marker?.getAttribute('data-myra-doc') ?? ''].join('|');
}

export function createStage2(env: AssistEnv, timeout: number, poll: number): Stage2 {
  const documentChanged = (action: AssistToolName, bind: string | undefined): ActionResult | null =>
    bind !== undefined && bind !== documentKey(env)
      ? notDone(
          'failed',
          action,
          'A different document is on screen than when the person was shown these words, so nothing was changed. Nothing changed. Do not say it was filled in or saved.',
        )
      : null;

  // ---- document types --------------------------------------------------
  async function selectDocumentType(spec: DocumentTypeSpec): Promise<ActionResult> {
    const action: AssistToolName = 'select_document_type';
    const label = spec.label.en;
    if (currentSection(env.pathname()) !== 'employment_notice') {
      return notDone(
        'failed',
        action,
        'Sample documents are chosen on the Document assistance page, which is not open. Open it first. Nothing changed.',
      );
    }
    const found = findControl(env.doc, spec.control);
    if (found.kind === 'ambiguous') {
      return notDone('failed', action, `The app will not guess which "${label}" button to use, because it appears more than once. Nothing changed.`);
    }
    if (found.kind !== 'found') {
      if (stepNumber(env.doc) >= 2) {
        return notDone(
          'failed',
          action,
          'A sample is already open or being read. Samples are chosen at the start of Document assistance, so the person has to go back to the start first. Nothing changed.',
        );
      }
      return notDone(
        'failed',
        action,
        `The "${label}" sample is not offered on this page right now (the court and reentry samples need a signed-in demonstration account). Nothing changed.`,
      );
    }
    const button = found.element as HTMLButtonElement;
    if (button.disabled || button.getAttribute('aria-disabled') === 'true') {
      return notDone('failed', action, `"${label}" cannot be opened right now because another document is opening. Nothing changed.`);
    }
    const accepted = (): boolean => {
      const state = stateAttribute(env.doc, 'docs.opened-type');
      const matches = state === spec.kind || (spec.kind === 'employment-notice' && state === 'sample');
      return matches && stepNumber(env.doc) >= 3;
    };
    button.click();
    if (!(await waitUntil(accepted, timeout, poll))) {
      return notDone(
        'failed',
        action,
        `The app asked for the "${label}" sample but could not confirm it opened. Do not say it did; ask the person to check the screen. Nothing is confirmed.`,
      );
    }
    return doneResult(
      action,
      `Opened the "${label}" sample. The app confirmed the walkthrough moved past the start with that sample open.`,
      evidence('document-type'),
    );
  }

  // ---- fields ----------------------------------------------------------
  const outcome = (name: AssistToolName, status: 'failed' | 'rejected', detail: string): ActionResult => notDone(status, name, detail);

  /** The field's container on the page it belongs to, or why it is not there. */
  function locate(spec: FieldSpec, action: AssistToolName): { element: HTMLElement; anchor: string } | { failure: ActionResult } {
    const here = currentSection(env.pathname());
    if (here === null || !spec.pages.includes(here)) {
      return {
        failure: outcome(
          action,
          'failed',
          `"${spec.label.en}" is not on the page that is open. It is on Document review or at the matching step of Document assistance. Nothing changed.`,
        ),
      };
    }
    const anchor = spec.anchors.field ?? spec.anchors.input;
    const found = findControl(env.doc, anchor);
    if (found.kind === 'found') return { element: found.element, anchor };
    const why =
      found.kind === 'ambiguous'
        ? `it appears more than once, so the app will not guess which one`
        : spec.kind === 'draft-append'
          ? 'the response draft box is at the last step of Document assistance, after the notice details are checked'
          : 'the document on screen has no such detail to correct, or it is not showing yet';
    return { failure: outcome(action, 'failed', `The app cannot find "${spec.label.en}": ${why}. Nothing changed.`) };
  }

  const inputOf = (spec: FieldSpec): HTMLInputElement | HTMLTextAreaElement | null => {
    const found = findControl(env.doc, spec.anchors.input);
    return found.kind === 'found' ? (found.element as HTMLInputElement | HTMLTextAreaElement) : null;
  };

  function prepare(request: AssistRequest, granted: boolean): Prepared {
    if (request.kind !== 'propose-field' && request.kind !== 'save-field') {
      return { kind: 'result', result: notDone('rejected', 'propose_field_value', 'That is not allowed. Nothing changed.') };
    }
    const action: AssistToolName = request.kind === 'propose-field' ? 'propose_field_value' : 'save_field_value';
    const decision = decide(request, granted);
    if (decision.outcome === 'reject') {
      return {
        kind: 'result',
        result: notDone('rejected', action, STAGE2_REJECTIONS[decision.reason] ?? 'That is not allowed. Nothing changed.'),
      };
    }
    const spec = lookupField(request.field)!;
    const located = locate(spec, action);
    if ('failure' in located) return { kind: 'result', result: located.failure };

    if (request.kind === 'propose-field') {
      const checked = validateFieldText(spec, request.text);
      if (!checked.ok) return { kind: 'result', result: notDone('rejected', action, STAGE2_REJECTIONS[`text_${checked.reason}`]!) };
      env.highlight.point(located.element, located.anchor);
      return { kind: 'card', card: { kind: 'propose-field', field: spec.id, text: checked.value, bind: documentKey(env) } };
    }

    const input = inputOf(spec);
    if (input === null) {
      return {
        kind: 'result',
        result: outcome(action, 'failed', `No correction box is open for "${spec.label.en}", so there is nothing to save. Nothing changed.`),
      };
    }
    const checked = validateFieldText(spec, input.value);
    if (!checked.ok) {
      return {
        kind: 'result',
        result: outcome(
          action,
          'failed',
          checked.reason === 'empty'
            ? `The "${spec.label.en}" box is empty, so there is nothing to save. Nothing changed.`
            : `The "${spec.label.en}" box holds text Myra will not save for the person; they can save it themselves. Nothing changed.`,
        ),
      };
    }
    env.highlight.point(located.element, located.anchor);
    return { kind: 'card', card: { kind: 'save-field', field: spec.id, text: checked.value, bind: documentKey(env) } };
  }

  async function fill(request: Extract<AssistRequest, { kind: 'propose-field' }>): Promise<ActionResult> {
    const action: AssistToolName = 'propose_field_value';
    const spec = lookupField(request.field)!;
    const checked = validateFieldText(spec, request.text);
    if (!checked.ok) return notDone('rejected', action, STAGE2_REJECTIONS[`text_${checked.reason}`]!);
    const moved = documentChanged(action, request.bind);
    if (moved !== null) return moved;
    const located = locate(spec, action);
    if ('failure' in located) return located.failure;
    const text = checked.value;
    const unconfirmed = `The app could not confirm the words are in "${spec.label.en}". Do not say they were filled in; ask the person to check the screen. Nothing is confirmed.`;

    if (spec.kind === 'correction') {
      const handled = dispatchLiveAction({
        action: { type: 'prefill-review-correction', field: spec.reviewKey!, text },
        description: `Fill "${spec.label.en}"`,
      });
      if (!handled) return notDone('failed', action, unconfirmed);
      const filled = await waitUntil(() => inputOf(spec)?.value === text, timeout, poll);
      if (!filled) return notDone('failed', action, unconfirmed);
      return doneResult(
        action,
        `Filled "${spec.label.en}" with the words the person confirmed. They are in the box on screen and have NOT been saved yet. Saving is a separate step the person must confirm.`,
        evidence('field-value'),
      );
    }

    const box = inputOf(spec);
    if (box === null) return notDone('failed', action, unconfirmed);
    const before = box.value;
    const handled = dispatchLiveAction({ action: { type: 'add-to-draft', text }, description: `Add to "${spec.label.en}"` });
    if (!handled) return notDone('failed', action, unconfirmed);
    const added = await waitUntil(() => {
      const now = inputOf(spec)?.value ?? '';
      return now !== before && now.includes(text);
    }, timeout, poll);
    if (!added) return notDone('failed', action, unconfirmed);
    // The page saves drafts by itself a moment later; report what it says, never more.
    await waitUntil(() => stateAttribute(env.doc, spec.anchors.status!) === 'saved', Math.min(timeout, SETTLE_MS), poll);
    const saveStatus = stateAttribute(env.doc, spec.anchors.status!) ?? 'unknown';
    return doneResult(
      action,
      `Added the words the person confirmed to the draft box. The page saves drafts itself; its save status right now is "${saveStatus}". Only say it is saved if that status is "saved".`,
      evidence('field-value'),
      { saveStatus },
    );
  }

  async function save(request: Extract<AssistRequest, { kind: 'save-field' }>): Promise<ActionResult> {
    const action: AssistToolName = 'save_field_value';
    const spec = lookupField(request.field)!;
    const moved = documentChanged(action, request.bind);
    if (moved !== null) return moved;
    const located = locate(spec, action);
    if ('failure' in located) return located.failure;
    const input = inputOf(spec);
    if (input === null) {
      return notDone('failed', action, `No correction box is open for "${spec.label.en}", so there is nothing to save. Nothing changed.`);
    }
    const checked = validateFieldText(spec, input.value);
    if (!checked.ok) {
      return notDone('failed', action, `The "${spec.label.en}" box no longer holds text Myra can save. Nothing changed.`);
    }
    if (request.expect !== undefined && request.expect !== checked.value) {
      return notDone(
        'failed',
        action,
        `The text in "${spec.label.en}" changed after the person was shown it, so nothing was saved. Nothing changed.`,
      );
    }
    const form = located.element;
    const button = Array.from(form.querySelectorAll<HTMLButtonElement>('[data-myra-control="review.save-correction"]'))[0];
    if (button === undefined || button.disabled) {
      return notDone('failed', action, `The save button for "${spec.label.en}" is not available right now. Nothing changed.`);
    }
    const alertShown = (): boolean => env.doc.querySelector('.review-alert[role="alert"]') !== null;
    const hadAlert = alertShown();
    const expected = checked.value;
    const savedState = (): boolean => {
      const field = findControl(env.doc, spec.anchors.field!);
      if (field.kind !== 'found' || field.element.getAttribute('data-myra-state') !== 'corrected') return false;
      const shown = field.element.querySelector('.field-value')?.textContent ?? '';
      return shown === expected && inputOf(spec) === null;
    };
    button.click();
    await waitUntil(() => savedState() || (!hadAlert && alertShown()), timeout, poll);
    if (!savedState()) {
      return notDone(
        'failed',
        action,
        `The app could not confirm the correction for "${spec.label.en}" was saved. Do not say it was saved; ask the person to check the screen. Nothing is confirmed.`,
      );
    }
    return doneResult(
      action,
      `Saved the correction for "${spec.label.en}". The app read the saved value back from the page.`,
      evidence('saved-state'),
    );
  }

  return { selectDocumentType, prepare, fill, save };
}

export { lookupDocumentType };
