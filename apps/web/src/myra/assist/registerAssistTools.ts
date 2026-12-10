/**
 * Connects Myra's client-tool calls to the assistance framework. Each handler
 * validates, applies the tier policy through the executor, and answers with a
 * guarded ActionResult as JSON. A request that needs the person's say-so is
 * put on the existing Confirm change card; nothing here can turn assistance
 * on, and there is no tool that does.
 */
import { isAllowedSection, type LiveActionRequest } from '../liveJourneyActions';
import type { AssistAuthorization } from './authorization';
import { describeAssistAction } from './describe';
import type { AssistExecutor } from './executor';
import type { AssistRequest } from './policy';
import { isControlId } from './registry';
import { notDone, serializeResult } from './result';
import type { ActionResult, AssistToolName } from './types';

export interface AssistToolContext {
  /** True only while this registration still belongs to the live session that made it. */
  isCurrent(): boolean;
  auth: Pick<AssistAuthorization, 'isGranted'>;
  executor: Pick<AssistExecutor, 'run'> & Partial<Pick<AssistExecutor, 'prepare'>>;
  /** A confirmation card (or similar) is waiting on the person; nothing should move them on meanwhile. */
  confirmationWaiting?: () => boolean;
  /** Shows the Confirm change card; false when one is already waiting or the session ended. */
  queueConfirmation(request: LiveActionRequest): boolean;
}

/** The part of the Anam client these handlers use. */
export interface ToolClient {
  registerToolCallHandler(
    name: string,
    handler: { onStart?: (payload: { arguments: Record<string, unknown> }) => Promise<string | void> },
  ): () => void;
}

export const ENDED = (action: AssistToolName): ActionResult =>
  notDone('rejected', action, 'The live session is no longer active. Nothing changed.');

export async function perform(
  context: AssistToolContext,
  action: AssistToolName,
  request: AssistRequest,
  card?: LiveActionRequest,
): Promise<string> {
  if (!context.isCurrent()) return serializeResult(ENDED(action));
  if (request.kind !== 'page-state' && context.confirmationWaiting?.() === true) {
    return serializeResult(
      notDone('rejected', action, 'A confirmation is waiting for the person to answer. Nothing changed. Do not say it happened.'),
    );
  }
  let result: ActionResult;
  try {
    result = await context.executor.run(request, { granted: context.auth.isGranted(), confirmed: false });
  } catch {
    return serializeResult(notDone('failed', action, 'The app hit a problem and could not confirm the result. Nothing is confirmed.'));
  }
  if (result.status === 'needs_confirmation' && card !== undefined && !context.queueConfirmation(card)) {
    result = notDone(
      'rejected',
      action,
      'The app cannot show a confirmation right now because another one is waiting. Nothing changed. Do not say it happened.',
    );
  }
  return serializeResult(result);
}

function controlCard(type: 'highlight-control' | 'press-control', control: unknown): LiveActionRequest | undefined {
  if (!isControlId(control)) return undefined;
  const action = { type, control } as const;
  return { action, description: describeAssistAction(action, 'en') };
}

/** Registers the three tools; call each returned function to unregister. */
export function registerAssistTools(client: ToolClient, context: AssistToolContext): Array<() => void> {
  return [
    client.registerToolCallHandler('highlight_control', {
      onStart: (payload) => {
        const control = payload.arguments?.['control'];
        return perform(context, 'highlight_control', { kind: 'highlight', control }, controlCard('highlight-control', control));
      },
    }),
    client.registerToolCallHandler('press_control', {
      onStart: (payload) => {
        const control = payload.arguments?.['control'];
        return perform(context, 'press_control', { kind: 'press', control }, controlCard('press-control', control));
      },
    }),
    client.registerToolCallHandler('get_page_state', {
      onStart: () => perform(context, 'get_page_state', { kind: 'page-state' }),
    }),
  ];
}

/**
 * Section changes while assistance is on. Returns the JSON reply, or null to
 * leave the request to the existing confirm-first flow (assistance off, or a
 * section that flow rejects itself).
 */
export async function tryAssistedNavigation(context: AssistToolContext, section: unknown): Promise<string | null> {
  if (!isAllowedSection(section) || !context.auth.isGranted()) return null;
  return perform(context, 'navigate_to_section', { kind: 'navigate', section });
}
