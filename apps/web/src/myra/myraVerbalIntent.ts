export type VerbalIntent = 'confirm' | 'cancel' | 'correction' | 'none';

const CANCELLATION =
  /\b(no|nope|nah|cancel|stop|don't|do not|not now|never mind|nevermind|go back|leave it)\b/i;
const CORRECTION =
  /\b(change|edit|instead|wrong|not right|fix|update|different|make it|actually)\b/i;
const CONFIRMATION =
  /\b(yes|yeah|yep|yup|confirm|confirmed|correct|go ahead|do it|open it|that'?s right|sounds good|okay|ok)\b/i;

/**
 * Classify a short spoken response for an already-visible pending action.
 * This never executes an action. Cancellation/correction dismisses the pending
 * proposal; a confirmation only highlights it and still requires the visible
 * Confirm control for safety and accessibility.
 */
export function detectVerbalIntent(text: string): VerbalIntent {
  const value = text.trim();
  if (value.length === 0) return 'none';
  if (CORRECTION.test(value)) return 'correction';
  if (CANCELLATION.test(value)) return 'cancel';
  if (CONFIRMATION.test(value)) return 'confirm';
  return 'none';
}

export function describeVerbalIntent(intent: VerbalIntent): string {
  switch (intent) {
    case 'confirm':
      return 'I heard a possible confirmation. Review the action and press Confirm change.';
    case 'cancel':
      return 'Cancelled by voice. Nothing was changed.';
    case 'correction':
      return 'I heard a request to change this action. Nothing was applied. Myra can propose a corrected version.';
    default:
      return '';
  }
}
