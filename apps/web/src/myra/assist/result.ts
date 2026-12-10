import type { ActionResult, ActionStatus, AssistToolName, VerifiedBy } from './types';

const STATUSES: ReadonlySet<string> = new Set<ActionStatus>(['done', 'failed', 'rejected', 'needs_confirmation', 'declined']);
const VERIFICATIONS: ReadonlySet<string> = new Set<Exclude<VerifiedBy, 'none'>>([
  'route-and-page',
  'element-highlighted',
  'control-state',
  'page-read',
  'tour-state',
  'document-type',
  'field-value',
  'saved-state',
  'workflow-state',
]);

declare const checked: unique symbol;

/**
 * Proof that the application itself checked the effect (a route that changed
 * and a page that rendered, an element that exists and is visible and was
 * pointed at, a state read back). Only the verifiers in this folder make one,
 * and only after the check passed. A done result cannot be built without it.
 */
export interface Evidence {
  readonly [checked]: true;
  readonly kind: Exclude<VerifiedBy, 'none'>;
}

/** Call only straight after a successful check; the kind names the check. */
export function evidence(kind: Exclude<VerifiedBy, 'none'>): Evidence {
  return { kind } as Evidence;
}

export function doneResult(
  action: AssistToolName,
  detail: string,
  proof: Evidence,
  data?: Readonly<Record<string, unknown>>,
): ActionResult {
  return { status: 'done', action, detail, verifiedBy: proof.kind, ...(data === undefined ? {} : { data }) };
}

/** Failed, rejected, needs_confirmation or declined: nothing is claimed as verified. */
export function notDone(status: Exclude<ActionStatus, 'done'>, action: AssistToolName, detail: string): ActionResult {
  return { status, action, detail, verifiedBy: 'none' };
}

/**
 * Last line of defence before a result leaves the app. A result that says
 * 'done' without one of the app's own verification labels, or with a status
 * outside the five, becomes 'failed' so Myra can never be told something
 * happened that the app did not confirm.
 */
export function guardResult(result: ActionResult): ActionResult {
  const known = STATUSES.has(result.status);
  const verified = VERIFICATIONS.has(result.verifiedBy);
  if (known && (result.status !== 'done' || verified)) return result;
  return notDone('failed', result.action, 'The app could not verify that, so it is not confirmed. Nothing is confirmed as changed.');
}

export function serializeResult(result: ActionResult): string {
  return JSON.stringify(guardResult(result));
}
