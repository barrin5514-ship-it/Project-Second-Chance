/**
 * Connects Myra's stage 2 client-tool calls (document type, field value, field
 * save, walkthroughs) to the executor and the walkthrough engine. Same rules as
 * stage 1: every reply is a guarded ActionResult, nothing here can turn
 * assistance on, a request that needs the person's Confirm goes on the existing
 * Confirm change card, and the person's own words are shown only on that card,
 * never repeated to the provider.
 */
import type { LiveActionRequest } from '../liveJourneyActions';
import { describeAssistCard } from './describe';
import { lookupDocumentType } from './documents';
import type { AssistToolContext, ToolClient } from './registerAssistTools';
import { ENDED, perform } from './registerAssistTools';
import { notDone, serializeResult } from './result';
import type { ActionResult, AssistCard, AssistToolName } from './types';
import type { WorkflowEngine } from './workflows';

export interface Stage2ToolContext extends AssistToolContext {
  readonly workflows: WorkflowEngine;
}

const cardRequest = (card: AssistCard): LiveActionRequest => ({
  action: { type: 'assist-card', card },
  description: describeAssistCard(card, 'en'),
});

const WAITING = (action: AssistToolName): ActionResult =>
  notDone('rejected', action, 'A confirmation is waiting for the person to answer. Nothing changed. Do not say it happened.');

const CARD_BLOCKED = (action: AssistToolName): ActionResult =>
  notDone(
    'rejected',
    action,
    'The app cannot show a confirmation right now because another one is waiting. Nothing changed. Do not say it happened.',
  );

const FILL_ASKED = notDone(
  'needs_confirmation',
  'propose_field_value',
  'The app is showing the person the exact words and asking them to confirm. Nothing has been written yet. Do not say it was filled in.',
);
const SAVE_ASKED = notDone(
  'needs_confirmation',
  'save_field_value',
  'The app is showing the person the exact words and asking them to confirm saving. Nothing has been saved yet. Do not say it was saved.',
);

/** A field proposal or save: the app checks, outlines the field and returns the card, or answers now. */
function askForField(
  context: Stage2ToolContext,
  action: 'propose_field_value' | 'save_field_value',
  request: { kind: 'propose-field'; field: unknown; text: unknown } | { kind: 'save-field'; field: unknown },
): string {
  if (!context.isCurrent()) return serializeResult(ENDED(action));
  if (context.confirmationWaiting?.() === true) return serializeResult(WAITING(action));
  let prepared;
  try {
    if (context.executor.prepare === undefined) throw new Error('no preparation');
    prepared = context.executor.prepare(request, context.auth.isGranted());
  } catch {
    return serializeResult(notDone('failed', action, 'The app hit a problem and could not confirm the result. Nothing is confirmed.'));
  }
  if (prepared.kind === 'result') return serializeResult(prepared.result);
  if (!context.queueConfirmation(cardRequest(prepared.card))) return serializeResult(CARD_BLOCKED(action));
  return serializeResult(action === 'propose_field_value' ? FILL_ASKED : SAVE_ASKED);
}

/** Starting or advancing a walkthrough moves the person's page, so it never happens over a waiting card. */
async function guarded(context: Stage2ToolContext, action: AssistToolName, run: () => Promise<ActionResult> | ActionResult): Promise<string> {
  if (!context.isCurrent()) return serializeResult(ENDED(action));
  if (context.confirmationWaiting?.() === true) return serializeResult(WAITING(action));
  try {
    return serializeResult(await run());
  } catch {
    return serializeResult(notDone('failed', action, 'The app hit a problem and could not confirm the result. Nothing is confirmed.'));
  }
}

/** Registers the seven stage 2 tools; call each returned function to unregister. */
export function registerStage2Tools(client: ToolClient, context: Stage2ToolContext): Array<() => void> {
  return [
    client.registerToolCallHandler('select_document_type', {
      onStart: (payload) => {
        const type = payload.arguments?.['type'];
        const known = lookupDocumentType(type);
        return perform(
          context,
          'select_document_type',
          { kind: 'select-document-type', type },
          known === undefined ? undefined : cardRequest({ kind: 'select-document-type', type: known.id }),
        );
      },
    }),
    client.registerToolCallHandler('propose_field_value', {
      onStart: async (payload) =>
        askForField(context, 'propose_field_value', {
          kind: 'propose-field',
          field: payload.arguments?.['field'],
          text: payload.arguments?.['text'],
        }),
    }),
    client.registerToolCallHandler('save_field_value', {
      onStart: async (payload) => askForField(context, 'save_field_value', { kind: 'save-field', field: payload.arguments?.['field'] }),
    }),
    client.registerToolCallHandler('workflow_start', {
      onStart: (payload) => guarded(context, 'workflow_start', () => context.workflows.start(payload.arguments?.['workflow'])),
    }),
    client.registerToolCallHandler('workflow_next', {
      onStart: (payload) => {
        void payload;
        return guarded(context, 'workflow_next', async () => {
          const result = await context.workflows.next('myra');
          // At a pause only the person moves on: put the request on the Confirm card.
          if (result.status === 'needs_confirmation' && !context.queueConfirmation(cardRequest({ kind: 'workflow-advance' }))) {
            return CARD_BLOCKED('workflow_next');
          }
          return result;
        });
      },
    }),
    client.registerToolCallHandler('workflow_status', {
      onStart: () =>
        context.isCurrent() ? Promise.resolve(serializeResult(context.workflows.status())) : Promise.resolve(serializeResult(ENDED('workflow_status'))),
    }),
    client.registerToolCallHandler('workflow_stop', {
      onStart: () =>
        context.isCurrent()
          ? Promise.resolve(serializeResult(context.workflows.stop('myra')))
          : Promise.resolve(serializeResult(ENDED('workflow_stop'))),
    }),
  ];
}

const CARD_TOOL: Record<AssistCard['kind'], AssistToolName> = {
  'select-document-type': 'select_document_type',
  'propose-field': 'propose_field_value',
  'save-field': 'save_field_value',
  'workflow-advance': 'workflow_next',
  'case-review-open': 'case_review_open',
};

/** What Myra is told when the person said no, or the card was withdrawn: nothing happened. */
export function declinedCardResult(card: AssistCard, why: 'declined' | 'withdrawn'): ActionResult {
  return notDone(
    'declined',
    CARD_TOOL[card.kind],
    why === 'declined'
      ? 'The person declined. Nothing was changed. Do not say it happened.'
      : 'The app withdrew the request because guidance was turned off or the call ended. Nothing was changed. Do not say it happened.',
  );
}
