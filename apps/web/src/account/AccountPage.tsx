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
import './account.css';

interface AccountPageProps {
  /** Injected by tests; production uses the validated same-origin client. */
  client?: AccountClient;
  /** Injected by tests; production uses the same-origin OD-61 deletion client. */
  deletionClient?: AccountDeletionClient;
}

type Busy = 'create' | 'signin' | 'logout' | null;
type Message = { kind: 'status' | 'error'; text: string } | null;

function errorMessage(error: unknown): string {
  if (error instanceof AccountRequestError) {
    if (error.status === 0) {
      return 'The account request took too long or could not reach the server. Try again.';
    }
    if (error.status === 429) {
      return 'Too many attempts. Wait a few minutes and try again.';
    }
    if (error.code === 'invalid-credentials') {
      return 'The email or password did not match.';
    }
    if (error.code === 'invalid-request') {
      return 'Use a fictional @example.test email and a password of at least 15 characters.';
    }
    if (error.status === 403) {
      return 'This page could not verify the request. Refresh and try again.';
    }
    if (error.status >= 500) {
      return 'The account service is unavailable. Try again shortly.';
    }
  }
  return 'The account action could not be completed. Try again.';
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
    speech.speak(
      'Where would you like to start? Guide me step by step on the dashboard, or explore on my own on the dashboard.',
    );
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const email = createEmail.trim();
    if (!email.includes('@')) {
      setMessage({ kind: 'error', text: 'Enter a fictional email address.' });
      return;
    }
    if (createPassword.length < 15) {
      setMessage({
        kind: 'error',
        text: 'Use a fictional passphrase of at least 15 characters.',
      });
      return;
    }
    if (csrfToken === null) {
      setMessage({ kind: 'error', text: 'The page is not ready. Refresh and try again.' });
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
      setMessage({
        kind: 'status',
        text: 'Account request accepted. If this fictional account is new, sign in below with the same email and passphrase.',
      });
    } catch (error) {
      if (requestId.current !== current) return;
      if (needsAuthoritativeCheck(error)) {
        const authoritative = await readAuthoritativeAuth();
        if (requestId.current !== current) return;
        if (authoritative !== null) {
          setCsrfToken(authoritative.token);
          if (authoritative.user !== null) {
            setUser(authoritative.user);
            setMessage({
              kind: 'error',
              text: 'The account request could not be confirmed, but your existing session is still active.',
            });
            return;
          }
        }
        setMessage({
          kind: 'error',
          text: 'We could not confirm whether the account was created. Try signing in; if that fails, try again.',
        });
        return;
      }
      setMessage({ kind: 'error', text: errorMessage(error) });
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleSignIn(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (csrfToken === null) {
      setMessage({ kind: 'error', text: 'The page is not ready. Refresh and try again.' });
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
            setMessage({
              kind: 'status',
              text: 'You are already signed in with the account shown above.',
            });
            return;
          }
        }
        setMessage({
          kind: 'error',
          text: 'The sign-in could not be confirmed. Try again; your password has not been stored.',
        });
        return;
      }
      setMessage({ kind: 'error', text: errorMessage(error) });
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleLogout(): Promise<void> {
    if (csrfToken === null) {
      setMessage({ kind: 'error', text: 'The page is not ready. Refresh and try again.' });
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
      setMessage({ kind: 'status', text: 'Signed out.' });
      try {
        const nextToken = await client.csrf();
        if (requestId.current === current) setCsrfToken(nextToken);
      } catch {
        if (requestId.current === current) {
          setMessage({
            kind: 'error',
            text: 'Signed out, but the page could not prepare another sign-in. Refresh to continue.',
          });
        }
      }
    } catch (error) {
      if (requestId.current !== current) return;
      const authoritative = await readAuthoritativeAuth();
      if (requestId.current !== current) return;
      if (authoritative === null) {
        setMessage({
          kind: 'error',
          text: 'Sign out could not be confirmed. Check your connection and try again.',
        });
        return;
      }

      setCsrfToken(authoritative.token);
      if (authoritative.user === null) {
        setUser(null);
        setCreateEmail('');
        setSigninEmail('');
        setMessage({ kind: 'error', text: 'Your session ended. Sign in again.' });
      } else {
        setUser(authoritative.user);
        setMessage({
          kind: 'error',
          text: 'Sign out could not be confirmed. You may still be signed in; try again.',
        });
      }
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  return (
    <main id="account-main" className="account-page" tabIndex={-1}>
      <a className="psc-skip-link" href="#account-content">Skip to main content</a>
      <header className="account-header">
        <p className="account-banner">Fictional demo accounts only</p>
        <h1>Account</h1>
        <p>
          This local demonstration uses fictional identities and has no email delivery or password
          recovery. Signing in does not grant AI consent or access to protected documents.
        </p>
        <p>
          <a href="/">Back to the foundation page</a>
        </p>
      </header>

      <div id="account-content" tabIndex={-1}>
      {loading ? (
        <p role="status" aria-live="polite">
          Loading account…
        </p>
      ) : null}

      {!loading && loadError ? (
        <section className="account-panel" aria-labelledby="account-error-heading">
          <h2 id="account-error-heading">Account service unavailable</h2>
          <p role="alert">The account page could not load its request token.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Retry loading the account page
          </button>
        </section>
      ) : null}

      {!loading && !loadError && user !== null ? (
        <section className="account-panel" aria-labelledby="signed-in-heading">
          <h2 id="signed-in-heading">You are signed in</h2>
          <p>
            Signed in as <strong>{user.email}</strong>.
          </p>
          <div className="account-start">
            <h3 ref={onboardingHeadingRef} tabIndex={-1}>Where would you like to start?</h3>
            <p>
              Choose how you want to begin. You do not need to tell us anything about how you read, write, type or
              use technology.
            </p>
            <div className="account-start-actions">
              <a className="account-start-primary" href="/dashboard?guidance=guided">
                Guide me step by step on the dashboard
              </a>
              <a className="account-start-secondary" href="/dashboard?guidance=independent">
                Explore on my own on the dashboard
              </a>
            </div>
            {speech.speaking ? (
              <button type="button" className="account-read-choice" onClick={speech.stop}>
                Stop reading
              </button>
            ) : (
              <button
                type="button"
                className="account-read-choice"
                onClick={readOnboardingChoice}
                disabled={!speech.supported || speech.myraSpeaking}
                aria-describedby={speechNoteId}
              >
                Read this choice aloud with the browser voice
              </button>
            )}
            <BrowserSpeechNote id={speechNoteId} className="account-read-note" myraSpeaking={speech.myraSpeaking} />
          </div>
          <p>
            <a href="/cases">Open private cases</a>
          </p>
          <button type="button" onClick={() => void handleLogout()} disabled={busy !== null}>
            {busy === 'logout' ? 'Signing out…' : 'Sign out'}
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
            <h2 id="create-heading">Create a fictional account</h2>
            <p>Use an @example.test address and a made-up passphrase. No email is sent.</p>
            <form onSubmit={(event) => void handleCreate(event)} noValidate>
              <label htmlFor="create-email">Email</label>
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
              <label htmlFor="create-password">Password</label>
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
              <p id="create-password-help">
                At least 15 characters. A passphrase with spaces is fine.
              </p>
              <button type="submit" disabled={busy !== null}>
                {busy === 'create' ? 'Creating…' : 'Create account'}
              </button>
            </form>
          </section>

          <section className="account-panel" aria-labelledby="signin-heading">
            <h2 id="signin-heading">Sign in</h2>
            <form onSubmit={(event) => void handleSignIn(event)} noValidate>
              <label htmlFor="signin-email">Email</label>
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
              <label htmlFor="signin-password">Password</label>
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
                {busy === 'signin' ? 'Signing in…' : 'Sign in'}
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
          {message.text}
        </p>
      ) : null}

      <footer className="account-footer">
        <p>Local fictional-data demonstration only. No real records, legal advice or recovery.</p>
      </footer>
      </div>
    </main>
  );
}
