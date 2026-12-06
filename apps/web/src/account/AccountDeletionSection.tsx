import { useEffect, useId, useRef, useState } from 'react';
import { useBrowserSpeech } from '../voice/browserSpeech';
import BrowserSpeechNote from '../voice/BrowserSpeechNote';
import { AccountRequestError } from './accountClient';
import type { AccountDeletionClient, DeletionLifecycle } from './accountDeletionClient';

interface AccountDeletionSectionProps {
  readonly client: AccountDeletionClient;
  readonly csrfToken: string | null;
  /** Called once the server has accepted the request; access is already gone. */
  readonly onRequested: (lifecycle: DeletionLifecycle) => void;
}

type FieldError = 'password' | 'confirm' | 'acknowledge' | null;
type Stage = 'idle' | 'verifying' | 'sending';

/**
 * The consequences shown in the dialog. The same sentences are what the
 * browser voice reads aloud, so the visual and spoken confirmations match.
 */
const CONSEQUENCES: readonly string[] = [
  'Deleting this account cannot be undone.',
  'Your access ends as soon as the request is accepted, and you will be signed out.',
  'There is no recovery, undo or cancellation after you confirm.',
  'Complete deletion is promised within seven calendar days at most. That is a maximum, not a verified result.',
  'Backup retention limits have not been verified, so no date is promised for backup copies.',
  'This is a fictional local demonstration account. Do not use real records.',
];

const SPOKEN_INSTRUCTIONS =
  'To continue, type your password yourself, type the word DELETE in capital letters, check the box, then select Delete my account permanently.';

function spokenConfirmation(uncertain: boolean): string {
  const dismiss = uncertain
    ? 'An earlier deletion request could not be confirmed, so your access may already be removed. To close this dialog, select Close this dialog or press Escape.'
    : 'To keep your account, select Cancel and keep my account or press Escape.';
  return `Delete this account permanently? ${CONSEQUENCES.join(' ')} ${SPOKEN_INSTRUCTIONS} ${dismiss}`;
}

const UNCONFIRMED =
  'We could not confirm whether the deletion request was received. Your access may already be removed. Enter your password and confirm again to resend the same request, or refresh the page to check.';

const STILL_UNCONFIRMED =
  'The earlier deletion request could not be confirmed, so your access may already be removed. Refresh the page to check whether you are still signed in.';

/** A deletion failure the server answered definitively; anything else may have been received. */
function isDefinitiveRefusal(status: number): boolean {
  return status === 400 || status === 403 || status === 409 || status === 429;
}

/**
 * Truthful failure text. It never includes the password or the request body.
 * "Nothing was deleted" is said only when no deletion request has ever been
 * sent from this confirmation; once one may have reached the server without a
 * confirmed outcome, every later failure keeps that uncertainty.
 */
function failureMessage(step: Stage, error: unknown, uncertain: boolean): string {
  const status = error instanceof AccountRequestError ? error.status : -1;
  if (uncertain) {
    if (step === 'sending' && !isDefinitiveRefusal(status)) return UNCONFIRMED;
    if (status === 429) return `Too many attempts. Wait a few minutes before trying again. ${STILL_UNCONFIRMED}`;
    if (step === 'verifying') {
      if (status === 403) return `Your password was not accepted on this retry. ${STILL_UNCONFIRMED}`;
      return `Your password could not be checked right now. ${STILL_UNCONFIRMED}`;
    }
    return `This retry was not accepted. ${STILL_UNCONFIRMED}`;
  }
  if (step === 'verifying') {
    if (status === 429) return 'Too many attempts. Wait a few minutes, then try again. Nothing was deleted.';
    if (status === 403) return 'Your password was not accepted. Nothing was deleted. Check it and try again.';
    return 'Your password could not be checked right now. Nothing was deleted. Try again shortly.';
  }
  if (status === 429) return 'Too many attempts. The deletion request was refused. Wait a few minutes, then try again.';
  if (status === 400) return 'The deletion request was incomplete and was refused.';
  if (status === 403) {
    return 'The deletion request was refused because your password was not accepted or the five-minute confirmation window ended. Try again.';
  }
  if (status === 409) {
    return 'This account already has a different deletion request or its state changed. Refresh the page to see the current status.';
  }
  return UNCONFIRMED;
}

/**
 * OD-61 account deletion: immediate, irreversible, no recovery, undo or
 * cancellation once requested. Nothing is requested until the owner opens
 * the confirmation, types DELETE, enters their password and confirms.
 */
export default function AccountDeletionSection({
  client,
  csrfToken,
  onRequested,
}: AccountDeletionSectionProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState<{ field: FieldError; text: string } | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  // True once a deletion request may have reached the server without a
  // confirmed outcome. It never resets on a later failure or on close.
  const [uncertain, setUncertain] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const passwordRef = useRef<HTMLInputElement | null>(null);
  // One idempotency key per opened confirmation, reused if the owner retries
  // (and kept across close/reopen while the outcome is uncertain).
  const requestIdRef = useRef<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const speech = useBrowserSpeech();
  const speechNoteId = useId();

  useEffect(() => {
    if (open) passwordRef.current?.focus();
  }, [open]);

  function openDialog(): void {
    if (!uncertain || requestIdRef.current === null) requestIdRef.current = crypto.randomUUID();
    setOpen(true);
  }

  function closeDialog(): void {
    if (stage !== 'idle') return;
    speech.stop();
    setOpen(false);
    setPassword('');
    setConfirmText('');
    setAcknowledged(false);
    setError(null);
    if (!uncertain) requestIdRef.current = null;
    openerRef.current?.focus();
  }

  function handleDialogKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDialog();
      return;
    }
    if (event.key !== 'Tab' || dialogRef.current === null) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (first === undefined || last === undefined) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (stage !== 'idle') return;
    if (password.length === 0) {
      setError({ field: 'password', text: 'Enter your password to confirm it is you.' });
      return;
    }
    if (confirmText !== 'DELETE') {
      setError({ field: 'confirm', text: 'Type DELETE in capital letters to confirm.' });
      return;
    }
    if (!acknowledged) {
      setError({ field: 'acknowledge', text: 'Check the box to confirm that you understand deletion cannot be undone.' });
      return;
    }
    if (csrfToken === null || requestIdRef.current === null) {
      setError({ field: null, text: 'The page is not ready. Refresh and try again.' });
      return;
    }
    setError(null);
    const requestId = requestIdRef.current;
    let step: Stage = 'verifying';
    setStage(step);
    try {
      await client.reauthenticate(password, csrfToken);
      step = 'sending';
      setStage(step);
      const lifecycle = await client.requestDeletion(password, requestId, csrfToken);
      setPassword('');
      setStage('idle');
      setOpen(false);
      onRequested(lifecycle);
    } catch (caught) {
      const status = caught instanceof AccountRequestError ? caught.status : -1;
      const nowUncertain = uncertain || (step === 'sending' && !isDefinitiveRefusal(status));
      if (nowUncertain) setUncertain(true);
      // The password is never kept after a failure and never shown in text.
      setPassword('');
      setStage('idle');
      setError({ field: null, text: failureMessage(step, caught, nowUncertain) });
      passwordRef.current?.focus();
    }
  }

  const busy = stage !== 'idle';
  const progress =
    stage === 'verifying' ? 'Checking your password…' : stage === 'sending' ? 'Sending the deletion request…' : '';

  return (
    <section className="account-delete" aria-labelledby="account-delete-heading">
      <h3 id="account-delete-heading">Delete this account</h3>
      <button type="button" ref={openerRef} className="account-delete-start" onClick={openDialog}>
        Start deleting this account
      </button>
      {uncertain && !open ? <p className="account-message account-message--error">{UNCONFIRMED}</p> : null}
      {open ? (
        <div className="account-dialog-backdrop">
          <div
            ref={dialogRef}
            className="account-dialog"
            onKeyDown={handleDialogKeyDown}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
          >
            <h2 id={titleId}>Delete this account permanently?</h2>
            <ul id={descriptionId} className="account-delete-consequences">
              {CONSEQUENCES.map((sentence) => (
                <li key={sentence}>{sentence}</li>
              ))}
            </ul>
            <div className="account-delete-voice">
              {speech.speaking ? (
                <button type="button" onClick={speech.stop}>
                  Stop reading
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => speech.speak(spokenConfirmation(uncertain))}
                  disabled={!speech.supported || speech.myraSpeaking}
                  aria-describedby={speechNoteId}
                >
                  Read this confirmation aloud with the browser voice
                </button>
              )}
              <BrowserSpeechNote id={speechNoteId} className="account-read-note" myraSpeaking={speech.myraSpeaking} />
            </div>
            <form noValidate onSubmit={(event) => void handleSubmit(event)}>
              <label htmlFor="delete-password">Password</label>
              <input
                id="delete-password"
                ref={passwordRef}
                type="password"
                autoComplete="current-password"
                aria-invalid={error?.field === 'password' ? 'true' : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <label htmlFor="delete-confirm-text">Type DELETE to confirm</label>
              <input
                id="delete-confirm-text"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={error?.field === 'confirm' ? 'true' : undefined}
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
              />
              <label className="account-delete-ack">
                <input
                  type="checkbox"
                  aria-invalid={error?.field === 'acknowledge' ? 'true' : undefined}
                  checked={acknowledged}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                />
                I understand this deletion is permanent.
              </label>
              {error !== null ? (
                <p className="account-message account-message--error" role="alert">
                  {error.text}
                </p>
              ) : null}
              <p className="account-delete-progress" role="status" aria-live="polite">
                {progress}
              </p>
              <div className="account-dialog-actions">
                <button type="submit" className="account-delete-confirm" disabled={busy}>
                  {busy ? 'Deleting…' : 'Delete my account permanently'}
                </button>
                <button type="button" onClick={closeDialog} disabled={busy}>
                  {uncertain ? 'Close this dialog' : 'Cancel and keep my account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toLocaleString('en-US', { timeZone: 'UTC', dateStyle: 'long', timeStyle: 'short' })} UTC`;
}

function Timestamp({ value }: { readonly value: string | null }): JSX.Element {
  if (value === null) return <>Not provided by the service</>;
  return <time dateTime={value}>{formatTimestamp(value)}</time>;
}

/**
 * Honest post-request status. The service accepted a request; it has not
 * reported completion, and nothing here claims erasure or compliance.
 */
export function AccountDeletionResult({ lifecycle }: { readonly lifecycle: DeletionLifecycle }): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="account-panel account-delete-result" aria-labelledby="account-delete-result-heading">
      <h2 id="account-delete-result-heading" ref={headingRef} tabIndex={-1}>
        Account deletion requested
      </h2>
      <p role="status" aria-live="polite">
        Account deletion requested. You have been signed out and this account can no longer be used.
      </p>
      <p>
        <strong>Status: requested, not yet completed.</strong> The local service accepted the request. It has
        not reported that deletion is complete.
      </p>
      <p>
        Complete deletion is promised within seven calendar days at most. That is a maximum, not a verified
        result. There is no recovery, undo or cancellation.
      </p>
      <dl className="account-delete-times">
        <dt>Requested at</dt>
        <dd>
          <Timestamp value={lifecycle.requestedAt} />
        </dd>
        {/* For immediate mode the service reports its current/queued purge
            target here, not the seven-day maximum stated above. */}
        <dt>Purge target reported by the service (not a completion confirmation)</dt>
        <dd>
          <Timestamp value={lifecycle.permanentDeletionAt} />
        </dd>
        <dt>Request reference</dt>
        <dd>
          <code>{lifecycle.deletionRequestId}</code>
        </dd>
      </dl>
      <p>
        Limitation: backup retention limits have not been verified, so this page cannot say when any backup copy
        stops existing.
      </p>
    </section>
  );
}
