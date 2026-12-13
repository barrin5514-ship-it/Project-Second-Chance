import { useEffect, useId, useRef, useState } from 'react';
import { useBrowserSpeech } from '../voice/browserSpeech';
import BrowserSpeechNote from '../voice/BrowserSpeechNote';
import { SPEECH_TAGS, useI18n } from '../i18n/useI18n';
import type { Messages } from '../i18n/messages/en';
import { AccountRequestError } from './accountClient';
import type { AccountDeletionClient, DeletionLifecycle } from './accountDeletionClient';

interface AccountDeletionSectionProps {
  readonly client: AccountDeletionClient;
  readonly csrfToken: string | null;
  /** False for a Google-only account: fresh Google reauthentication replaces the password. */
  readonly passwordSet?: boolean;
  readonly googleEnabled?: boolean;
  /** Called once the server has accepted the request; access is already gone. */
  readonly onRequested: (lifecycle: DeletionLifecycle) => void;
}

type FieldError = 'password' | 'confirm' | 'acknowledge' | null;
type Stage = 'idle' | 'verifying' | 'sending';

/**
 * The consequences shown in the dialog (t.deletion.consequences, in the
 * selected language). The same sentences are what the browser voice reads
 * aloud, so the visual and spoken confirmations match.
 */
function spokenConfirmation(
  copy: Messages['deletion'],
  uncertain: boolean,
  usesPassword: boolean,
): string {
  const dismiss = uncertain ? copy.spokenDismissUncertain : copy.spokenDismiss;
  const instructions = usesPassword ? copy.spokenInstructions : copy.spokenInstructionsGoogle;
  return `${copy.dialogTitle} ${copy.consequences.join(' ')} ${instructions} ${dismiss}`;
}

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
function failureMessage(
  copy: Messages['deletion']['failure'],
  step: Stage,
  error: unknown,
  uncertain: boolean,
  usesPassword: boolean,
): string {
  const status = error instanceof AccountRequestError ? error.status : -1;
  if (!usesPassword && !uncertain) {
    if (status === 429) return copy.requestRateLimited;
    if (status === 403) return copy.googleReauthNeeded;
    if (status === 400) return copy.requestIncomplete;
    return copy.unconfirmed;
  }
  if (uncertain) {
    if (step === 'sending' && !isDefinitiveRefusal(status)) return copy.unconfirmed;
    if (status === 429) return `${copy.retryRateLimited} ${copy.stillUnconfirmed}`;
    if (step === 'verifying') {
      if (status === 403) return `${copy.retryPasswordRejected} ${copy.stillUnconfirmed}`;
      return `${copy.retryPasswordUnchecked} ${copy.stillUnconfirmed}`;
    }
    return `${copy.retryRefused} ${copy.stillUnconfirmed}`;
  }
  if (step === 'verifying') {
    if (status === 429) return copy.passwordRateLimited;
    if (status === 403) return copy.passwordRejected;
    return copy.passwordUnchecked;
  }
  if (status === 429) return copy.requestRateLimited;
  if (status === 400) return copy.requestIncomplete;
  if (status === 403) return copy.requestRejected;
  if (status === 409) return copy.requestConflict;
  return copy.unconfirmed;
}

/**
 * OD-61 account deletion: immediate, irreversible, no recovery, undo or
 * cancellation once requested. Nothing is requested until the owner opens
 * the confirmation, types DELETE, enters their password and confirms.
 */
export default function AccountDeletionSection({
  client,
  csrfToken,
  passwordSet = true,
  googleEnabled = false,
  onRequested,
}: AccountDeletionSectionProps): JSX.Element {
  const { t } = useI18n();
  const copy = t.deletion;
  const usesPassword = passwordSet;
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
    if (usesPassword && password.length === 0) {
      setError({ field: 'password', text: copy.errorPassword });
      return;
    }
    if (confirmText !== 'DELETE') {
      setError({ field: 'confirm', text: copy.errorConfirm });
      return;
    }
    if (!acknowledged) {
      setError({ field: 'acknowledge', text: copy.errorAcknowledge });
      return;
    }
    if (csrfToken === null || requestIdRef.current === null) {
      setError({ field: null, text: copy.errorNotReady });
      return;
    }
    setError(null);
    const requestId = requestIdRef.current;
    let step: Stage = usesPassword ? 'verifying' : 'sending';
    setStage(step);
    try {
      if (usesPassword) {
        await client.reauthenticate(password, csrfToken);
        step = 'sending';
        setStage(step);
      }
      const lifecycle = await client.requestDeletion(
        usesPassword ? password : undefined,
        requestId,
        csrfToken,
      );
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
      setError({
        field: null,
        text: failureMessage(copy.failure, step, caught, nowUncertain, usesPassword),
      });
      passwordRef.current?.focus();
    }
  }

  const busy = stage !== 'idle';
  const progress =
    stage === 'verifying' ? copy.verifying : stage === 'sending' ? copy.sending : '';
  const spoken = spokenConfirmation(copy, uncertain, usesPassword);

  return (
    <section className="account-delete" aria-labelledby="account-delete-heading">
      <h3 id="account-delete-heading">{copy.heading}</h3>
      <button type="button" ref={openerRef} className="account-delete-start" onClick={openDialog}>
        {copy.start}
      </button>
      {uncertain && !open ? <p className="account-message account-message--error">{copy.failure.unconfirmed}</p> : null}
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
            <h2 id={titleId}>{copy.dialogTitle}</h2>
            <ul id={descriptionId} className="account-delete-consequences">
              {copy.consequences.map((sentence) => (
                <li key={sentence}>{sentence}</li>
              ))}
            </ul>
            <div className="account-delete-voice">
              {speech.speaking ? (
                <button type="button" onClick={speech.stop}>
                  {copy.stopReading}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => speech.speak(spoken)}
                  disabled={!speech.supported || speech.myraSpeaking}
                  aria-describedby={speechNoteId}
                >
                  {copy.readAloud}
                </button>
              )}
              <BrowserSpeechNote id={speechNoteId} className="account-read-note" myraSpeaking={speech.myraSpeaking} />
            </div>
            <form noValidate onSubmit={(event) => void handleSubmit(event)}>
              {usesPassword ? (
                <>
                  <label htmlFor="delete-password">{copy.passwordLabel}</label>
                  <input
                    id="delete-password"
                    ref={passwordRef}
                    type="password"
                    autoComplete="current-password"
                    aria-invalid={error?.field === 'password' ? 'true' : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </>
              ) : (
                <p className="account-delete-google">
                  {copy.googleOnlyNote}
                  {googleEnabled ? (
                    <>
                      {' '}
                      <a href="/api/auth/google/start?purpose=reauth">{copy.googleReauthenticate}</a>
                    </>
                  ) : null}
                </p>
              )}
              <label htmlFor="delete-confirm-text">{copy.confirmLabel}</label>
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
                {copy.acknowledge}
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
                  {busy ? copy.deleting : copy.confirm}
                </button>
                <button type="button" onClick={closeDialog} disabled={busy}>
                  {uncertain ? copy.close : copy.cancel}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function formatTimestamp(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toLocaleString(locale, { timeZone: 'UTC', dateStyle: 'long', timeStyle: 'short' })} UTC`;
}

function Timestamp({ value }: { readonly value: string | null }): JSX.Element {
  const { lang, t } = useI18n();
  if (value === null) return <>{t.deletion.result.notProvided}</>;
  return <time dateTime={value}>{formatTimestamp(value, SPEECH_TAGS[lang])}</time>;
}

/**
 * Honest post-request status. The service accepted a request; it has not
 * reported completion, and nothing here claims erasure or compliance.
 */
export function AccountDeletionResult({ lifecycle }: { readonly lifecycle: DeletionLifecycle }): JSX.Element {
  const { t } = useI18n();
  const copy = t.deletion.result;
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className="account-panel account-delete-result" aria-labelledby="account-delete-result-heading">
      <h2 id="account-delete-result-heading" ref={headingRef} tabIndex={-1}>
        {copy.heading}
      </h2>
      <p role="status" aria-live="polite">
        {copy.announcement}
      </p>
      <p>
        <strong>{copy.status}</strong> {copy.statusDetail}
      </p>
      <p>{copy.maximum}</p>
      <dl className="account-delete-times">
        <dt>{copy.requestedAt}</dt>
        <dd>
          <Timestamp value={lifecycle.requestedAt} />
        </dd>
        {/* For immediate mode the service reports its current/queued purge
            target here, not the seven-day maximum stated above. */}
        <dt>{copy.purgeTarget}</dt>
        <dd>
          <Timestamp value={lifecycle.permanentDeletionAt} />
        </dd>
        <dt>{copy.reference}</dt>
        <dd>
          <code>{lifecycle.deletionRequestId}</code>
        </dd>
      </dl>
      <p>{copy.backupLimitation}</p>
    </section>
  );
}
