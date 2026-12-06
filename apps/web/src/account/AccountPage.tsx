import { useEffect, useId, useRef, useState } from 'react';
import { useBrowserSpeech } from '../voice/browserSpeech';
import BrowserSpeechNote from '../voice/BrowserSpeechNote';
import {
  AccountRequestError,
  accountClient,
  type AccountClient,
  type AccountUser,
} from './accountClient';
import {
  accountDeletionClient,
  type AccountDeletionClient,
  type DeletionLifecycle,
} from './accountDeletionClient';
import AccountDeletionSection, { AccountDeletionResult } from './AccountDeletionSection';
import { useCompanion } from '../shell/companionContext';
import type { Messages } from '../i18n/messages/en';
import { useI18n } from '../i18n/useI18n';
import WithEmail from '../i18n/WithEmail';
import './account.css';

interface AccountPageProps {
  /** Injected by tests; production uses the validated same-origin client. */
  client?: AccountClient;
  /** Injected by tests; production uses the same-origin OD-61 deletion client. */
  deletionClient?: AccountDeletionClient;
}

type Busy = 'create' | 'signin' | 'logout' | null;
type MessageKey = keyof Messages['account']['messages'];
/** Messages are catalog keys so they follow a later language change. */
type Message = { kind: 'status' | 'error'; key: MessageKey } | null;

function errorMessage(error: unknown): MessageKey {
  if (error instanceof AccountRequestError) {
    if (error.status === 0) return 'timeout';
    if (error.status === 429) return 'rateLimited';
    if (error.code === 'invalid-credentials') return 'invalidCredentials';
    if (error.code === 'invalid-request') return 'invalidRequest';
    if (error.status === 403) return 'forbidden';
    if (error.status >= 500) return 'unavailable';
  }
  return 'generic';
}

function needsAuthoritativeCheck(error: unknown): boolean {
  return (
    error instanceof AccountRequestError &&
    (error.status === 0 || error.status === 403 || error.status >= 500)
  );
}

/**
 * Local fictional-demo account page. Credentials are sent only to the
 * same-origin API, never placed in URLs or browser storage. No email is sent,
 * no recovery exists, and signing in does not grant AI consent.
 */
export default function AccountPage({
  client = accountClient,
  deletionClient = accountDeletionClient,
}: AccountPageProps): JSX.Element {
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<Message>(null);
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [signinEmail, setSigninEmail] = useState('');
  const [signinPassword, setSigninPassword] = useState('');
  const [deletion, setDeletion] = useState<DeletionLifecycle | null>(null);
  const requestId = useRef(0);
  const onboardingHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const previousSignedInRef = useRef(false);
  // After an in-document shell navigation the shell moves focus to this page's
  // h1, so the first authoritative load must not pull focus to the onboarding
  // heading. A later sign-in still moves focus there; direct loads are unchanged.
  const { arrivedByNavigation } = useCompanion();
  const keepShellFocusRef = useRef(arrivedByNavigation);
  const speech = useBrowserSpeech();
  const { t } = useI18n();
  const copy = t.account;
  const speechNoteId = useId();
  const bootstrapRef = useRef<{
    client: AccountClient;
    attempt: number;
    promise: Promise<readonly [string, AccountUser | null]>;
  } | null>(null);

  async function readAuthoritativeAuth(): Promise<{
    token: string;
    user: AccountUser | null;
  } | null> {
    try {
      const [token, currentUser] = await Promise.all([client.csrf(), client.me()]);
      return { token, user: currentUser };
    } catch {
      return null;
    }
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);

    // StrictMode replays this effect in development. Reuse one component-scoped
    // bootstrap for the same client/attempt so only one cookieless CSRF request
    // can mint a session; state guards alone cannot undo a stale Set-Cookie.
    let entry = bootstrapRef.current;
    if (entry === null || entry.client !== client || entry.attempt !== attempt) {
      const promise = Promise.all([client.csrf(), client.me()]).then(
        ([token, currentUser]) => [token, currentUser] as const,
      );
      entry = { client, attempt, promise };
      bootstrapRef.current = entry;
    }

    entry.promise.then(
      ([token, currentUser]) => {
        if (!active) return;
        if (keepShellFocusRef.current) {
          keepShellFocusRef.current = false;
          previousSignedInRef.current = currentUser !== null;
        }
        setCsrfToken(token);
        setUser(currentUser);
        setLoading(false);
      },
      () => {
        if (!active) return;
        keepShellFocusRef.current = false;
        setLoading(false);
        setLoadError(true);
      },
    );
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [client, attempt]);

  useEffect(() => {
    if (user !== null && !previousSignedInRef.current) onboardingHeadingRef.current?.focus();
    previousSignedInRef.current = user !== null;
  }, [user]);

  function handleDeletionRequested(lifecycle: DeletionLifecycle): void {
    // The server removed access when it accepted the request.
    requestId.current += 1;
    setDeletion(lifecycle);
    setUser(null);
    setCsrfToken(null);
    setBusy(null);
    setMessage(null);
  }

  function readOnboardingChoice(): void {
    speech.speak(copy.spokenChoice);
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const email = createEmail.trim();
    if (!email.includes('@')) {
      setMessage({ kind: 'error', key: 'emailMissing' });
      return;
    }
    if (createPassword.length < 15) {
      setMessage({ kind: 'error', key: 'passwordShort' });
      return;
    }
    if (csrfToken === null) {
      setMessage({ kind: 'error', key: 'notReady' });
      return;
    }

    const current = ++requestId.current;
    setBusy('create');
    setMessage(null);
    try {
      await client.register(email, createPassword, csrfToken);
      if (requestId.current !== current) return;
      setCreatePassword('');
      setSigninEmail(email);
      setMessage({ kind: 'status', key: 'created' });
    } catch (error) {
      if (requestId.current !== current) return;
      if (needsAuthoritativeCheck(error)) {
        const authoritative = await readAuthoritativeAuth();
        if (requestId.current !== current) return;
        if (authoritative !== null) {
          setCsrfToken(authoritative.token);
          if (authoritative.user !== null) {
            setUser(authoritative.user);
            setMessage({ kind: 'error', key: 'createUnconfirmedSessionActive' });
            return;
          }
        }
        setMessage({ kind: 'error', key: 'createUnconfirmed' });
        return;
      }
      setMessage({ kind: 'error', key: errorMessage(error) });
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleSignIn(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (csrfToken === null) {
      setMessage({ kind: 'error', key: 'notReady' });
      return;
    }

    const current = ++requestId.current;
    setBusy('signin');
    setMessage(null);
    try {
      const result = await client.login(signinEmail.trim(), signinPassword, csrfToken);
      if (requestId.current !== current) return;
      setUser(result.user);
      setCsrfToken(result.csrfToken);
      setSigninPassword('');
      setCreatePassword('');
      setMessage(null);
    } catch (error) {
      if (requestId.current !== current) return;
      if (needsAuthoritativeCheck(error)) {
        const authoritative = await readAuthoritativeAuth();
        if (requestId.current !== current) return;
        if (authoritative !== null) {
          setCsrfToken(authoritative.token);
          if (authoritative.user !== null) {
            setUser(authoritative.user);
            setSigninPassword('');
            setMessage({ kind: 'status', key: 'alreadySignedIn' });
            return;
          }
        }
        setMessage({ kind: 'error', key: 'signInUnconfirmed' });
        return;
      }
      setMessage({ kind: 'error', key: errorMessage(error) });
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleLogout(): Promise<void> {
    if (csrfToken === null) {
      setMessage({ kind: 'error', key: 'notReady' });
      return;
    }
    const current = ++requestId.current;
    setBusy('logout');
    setMessage(null);
    try {
      await client.logout(csrfToken);
      if (requestId.current !== current) return;
      setUser(null);
      setCsrfToken(null);
      setCreateEmail('');
      setSigninEmail('');
      setMessage({ kind: 'status', key: 'signedOut' });
      try {
        const nextToken = await client.csrf();
        if (requestId.current === current) setCsrfToken(nextToken);
      } catch {
        if (requestId.current === current) {
          setMessage({ kind: 'error', key: 'signedOutNoToken' });
        }
      }
    } catch (error) {
      if (requestId.current !== current) return;
      const authoritative = await readAuthoritativeAuth();
      if (requestId.current !== current) return;
      if (authoritative === null) {
        setMessage({ kind: 'error', key: 'signOutUnconfirmed' });
        return;
      }

      setCsrfToken(authoritative.token);
      if (authoritative.user === null) {
        setUser(null);
        setCreateEmail('');
        setSigninEmail('');
        setMessage({ kind: 'error', key: 'sessionEnded' });
      } else {
        setUser(authoritative.user);
        setMessage({ kind: 'error', key: 'signOutMaybe' });
      }
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  return (
    <main id="account-main" className="account-page" tabIndex={-1}>
      <a className="psc-skip-link" href="#account-content">{copy.skipToMain}</a>
      <header className="account-header">
        <p className="account-banner">{copy.banner}</p>
        <h1>{copy.heading}</h1>
        <p>{copy.intro}</p>
        <p>
          <a href="/">{copy.back}</a>
        </p>
      </header>

      <div id="account-content" tabIndex={-1}>
      {loading ? (
        <p role="status" aria-live="polite">
          {copy.loading}
        </p>
      ) : null}

      {!loading && loadError ? (
        <section className="account-panel" aria-labelledby="account-error-heading">
          <h2 id="account-error-heading">{copy.errorHeading}</h2>
          <p role="alert">{copy.errorBody}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            {copy.retry}
          </button>
        </section>
      ) : null}

      {!loading && !loadError && user !== null ? (
        <section className="account-panel" aria-labelledby="signed-in-heading">
          <h2 id="signed-in-heading">{copy.signedInHeading}</h2>
          <p>
            <WithEmail template={copy.signedInAs} email={user.email} />
          </p>
          <div className="account-start">
            <h3 ref={onboardingHeadingRef} tabIndex={-1}>{copy.startHeading}</h3>
            <p>{copy.startBody}</p>
            <div className="account-start-actions">
              <a className="account-start-primary" href="/dashboard?guidance=guided">
                {copy.startGuided}
              </a>
              <a className="account-start-secondary" href="/dashboard?guidance=independent">
                {copy.startIndependent}
              </a>
            </div>
            {speech.speaking ? (
              <button type="button" className="account-read-choice" onClick={speech.stop}>
                {copy.stopReading}
              </button>
            ) : (
              <button
                type="button"
                className="account-read-choice"
                onClick={readOnboardingChoice}
                disabled={!speech.supported || speech.myraSpeaking}
                aria-describedby={speechNoteId}
              >
                {copy.readChoice}
              </button>
            )}
            <BrowserSpeechNote id={speechNoteId} className="account-read-note" myraSpeaking={speech.myraSpeaking} />
          </div>
          <p>
            <a href="/cases">{copy.openCases}</a>
          </p>
          <button type="button" onClick={() => void handleLogout()} disabled={busy !== null}>
            {busy === 'logout' ? copy.signingOut : copy.signOut}
          </button>
          <AccountDeletionSection
            client={deletionClient}
            csrfToken={csrfToken}
            onRequested={handleDeletionRequested}
          />
        </section>
      ) : null}

      {deletion !== null ? <AccountDeletionResult lifecycle={deletion} /> : null}

      {!loading && !loadError && user === null && deletion === null ? (
        <>
          <section className="account-panel" aria-labelledby="create-heading">
            <h2 id="create-heading">{copy.createHeading}</h2>
            <p>{copy.createIntro}</p>
            <form onSubmit={(event) => void handleCreate(event)} noValidate>
              <label htmlFor="create-email">{copy.email}</label>
              <input
                id="create-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={createEmail}
                onChange={(event) => setCreateEmail(event.target.value)}
              />
              <label htmlFor="create-password">{copy.password}</label>
              <input
                id="create-password"
                name="new-password"
                type="password"
                autoComplete="new-password"
                minLength={15}
                maxLength={128}
                required
                aria-describedby="create-password-help"
                value={createPassword}
                onChange={(event) => setCreatePassword(event.target.value)}
              />
              <p id="create-password-help">{copy.passwordHelp}</p>
              <button type="submit" disabled={busy !== null}>
                {busy === 'create' ? copy.creating : copy.create}
              </button>
            </form>
          </section>

          <section className="account-panel" aria-labelledby="signin-heading">
            <h2 id="signin-heading">{copy.signInHeading}</h2>
            <form onSubmit={(event) => void handleSignIn(event)} noValidate>
              <label htmlFor="signin-email">{copy.email}</label>
              <input
                id="signin-email"
                name="email"
                type="email"
                autoComplete="username"
                maxLength={254}
                required
                value={signinEmail}
                onChange={(event) => setSigninEmail(event.target.value)}
              />
              <label htmlFor="signin-password">{copy.password}</label>
              <input
                id="signin-password"
                name="password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
                value={signinPassword}
                onChange={(event) => setSigninPassword(event.target.value)}
              />
              <button type="submit" disabled={busy !== null}>
                {busy === 'signin' ? copy.signingIn : copy.signIn}
              </button>
            </form>
          </section>
        </>
      ) : null}

      {message !== null ? (
        <p
          className={`account-message account-message--${message.kind}`}
          role={message.kind === 'error' ? 'alert' : 'status'}
          aria-live="polite"
        >
          {copy.messages[message.key]}
        </p>
      ) : null}

      <footer className="account-footer">
        <p>{copy.footer}</p>
      </footer>
      </div>
    </main>
  );
}
