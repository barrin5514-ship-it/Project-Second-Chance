/**
 * Connects Myra's five Case Review client-tool calls to the executor. Same
 * rules as every other assistance tool: nothing here can turn assistance on,
 * opening the case (which stores a record) goes on the existing Confirm change
 * card, and every reply is a guarded result that says "done" only after the
 * page itself was read back. Myra is given counts and short neutral labels,
 * never anything from the papers or anything the person typed.
 */
import type { LiveActionRequest } from '../liveJourneyActions';
import { describeAssistCard } from './describe';
import type { ToolClient } from './registerAssistTools';
import { ENDED, perform } from './registerAssistTools';
import type { Stage2ToolContext } from './registerStage2Tools';
import { notDone, serializeResult } from './result';
import type { AssistCard } from './types';

const OPEN_CARD: AssistCard = { kind: 'case-review-open' };
const openRequest = (): LiveActionRequest => ({
  action: { type: 'assist-card', card: OPEN_CARD },
  description: describeAssistCard(OPEN_CARD, 'en'),
});

const ASKED = notDone(
  'needs_confirmation',
  'case_review_open',
  'The app is asking the person to confirm opening the practice case. Nothing has been created yet. Do not say it was opened.',
);

/** Opening needs the Confirm card: the app checks, then shows it, or answers now. */
function askToOpen(context: Stage2ToolContext): string {
  const action = 'case_review_open';
  if (!context.isCurrent()) return serializeResult(ENDED(action));
  if (context.confirmationWaiting?.() === true) {
    return serializeResult(notDone('rejected', action, 'A confirmation is waiting for the person to answer. Nothing changed. Do not say it happened.'));
  }
  let prepared;
  try {
    if (context.executor.prepare === undefined) throw new Error('no preparation');
    prepared = context.executor.prepare({ kind: 'case-open' }, context.auth.isGranted());
  } catch {
    return serializeResult(notDone('failed', action, 'The app hit a problem and could not confirm the result. Nothing is confirmed.'));
  }
  if (prepared.kind === 'result') return serializeResult(prepared.result);
  if (!context.queueConfirmation(openRequest())) {
    return serializeResult(
      notDone('rejected', action, 'The app cannot show a confirmation right now because another one is waiting. Nothing changed. Do not say it happened.'),
    );
  }
  return serializeResult(ASKED);
}

/** Registers the five Case Review tools; call each returned function to unregister. */
export function registerCaseTools(client: ToolClient, context: Stage2ToolContext): Array<() => void> {
  return [
    client.registerToolCallHandler('case_review_open', { onStart: async () => askToOpen(context) }),
    client.registerToolCallHandler('case_review_status', {
      onStart: () => perform(context, 'case_review_status', { kind: 'case-status' }),
    }),
    client.registerToolCallHandler('case_go_to_event', {
      onStart: (payload) => perform(context, 'case_go_to_event', { kind: 'case-go-to-event', event: payload.arguments?.['event'] }),
    }),
    client.registerToolCallHandler('case_highlight_evidence', {
      onStart: (payload) => perform(context, 'case_highlight_evidence', { kind: 'case-highlight-evidence', item: payload.arguments?.['item'] }),
    }),
    client.registerToolCallHandler('case_explain_event', {
      onStart: (payload) => perform(context, 'case_explain_event', { kind: 'case-explain-event', event: payload.arguments?.['event'] }),
    }),
  ];
}
