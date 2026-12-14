import { useEffect, useRef, useState } from 'react';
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
import { forgetMyraIntro } from '../onboarding/myraIntroPreference';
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
  /**
   * Moves a signed-in person on to the dashboard. The app route provides it;
   * without it the page simply shows the signed-in account.
   */
  continueIntoApp?: (options?: { replace?: boolean }) => void;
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

/**
 * Fixed callback outcomes only. The page never echoes arbitrary query text.
 * The password-account text is shown only after Google proved control of the
 * email (G-2), so it discloses nothing about anyone else's account.
 */
function googleCallbackMessage(): Message {
  const outcome = new URLSearchParams(window.location.search).get('google');
  switch (outcome) {
    case 'password-account':
      return { kind: 'error', key: 'googlePasswordAccount' };
    case 'reauth':
      return { kind: 'status', key: 'googleReauthenticated' };
    case 'reauth-required':
      return { kind: 'error', key: 'googleReauthRequired' };
    case 'failed':
    case 'cancelled':
      return { kind: 'error', key: 'googleFailed' };
    default:
      return null;
  }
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
  continueIntoApp,
}: AccountPageProps): JSX.Element {
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState<Message>(googleCallbackMessage);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [signinEmail, setSigninEmail] = useState('');
  const [signinPassword, setSigninPassword] = useState('');
  const [deletion, setDeletion] = useState<DeletionLifecycle | null>(null);
  const requestId = useRef(0);
  const messageRef = useRef<HTMLParagraphElement | null>(null);
  // The message sits below both forms, often outside a laptop or phone screen.
  useEffect(() => {
    if (message !== null) messageRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [message]);
  const signedInHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const previousSignedInRef = useRef(false);
  // After an in-document shell navigation the shell moves focus to this page's
  // h1, so the first authoritative load must not pull focus to the signed-in
  // heading. A later sign-in still moves focus there; direct loads are unchanged.
  const { arrivedByNavigation } = useCompanion();
  const keepShellFocusRef = useRef(arrivedByNavigation);
  const { t } = useI18n();
  const copy = t.account;
  const continueRef = useRef(continueIntoApp);
  continueRef.current = continueIntoApp;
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
        // Landing's "Get Started" and "Sign In" ask to carry a signed-in person
        // straight on. Only this exact value is honoured: no open redirect.
        if (currentUser !== null && new URLSearchParams(window.location.search).get('next') === 'dashboard') {
          continueRef.current?.({ replace: true });
        }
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
    if (user !== null && !previousSignedInRef.current) signedInHeadingRef.current?.focus();
    previousSignedInRef.current = user !== null;
  }, [user]);

  // The Google switch is independent of the account bootstrap: a slow or
  // failing status read only hides the Google control.
  useEffect(() => {
    let active = true;
    const status = client.googleStatus?.();
    if (status === undefined) {
      setGoogleEnabled(false);
      return undefined;
    }
    status.then(
      (enabled) => {
        if (active) setGoogleEnabled(enabled);
      },
      () => {
        if (active) setGoogleEnabled(false);
      },
    );
    return () => {
      active = false;
    };
  }, [client, attempt]);

  function handleDeletionRequested(lifecycle: DeletionLifecycle): void {
    // The server removed access when it accepted the request.
    requestId.current += 1;
    // Nothing about this account stays in this browser's preferences.
    if (user !== null) forgetMyraIntro(user.id);
    setDeletion(lifecycle);
    setUser(null);
    setCsrfToken(null);
    setBusy(null);
    setMessage(null);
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
      const password = createPassword;
      await client.register(email, password, csrfToken);
      if (requestId.current !== current) return;
      setCreatePassword('');
      setSigninEmail(email);
      if (continueIntoApp === undefined) {
        setMessage({ kind: 'status', key: 'created' });
        return;
      }
      const outcome = await signInAfterRegistration(email, password, csrfToken, current);
      if (requestId.current === current && outcome !== null) setMessage(outcome);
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

  /**
   * Registration creates no session and answers the same for new and existing
   * addresses. Signing in with what was just typed reveals nothing a manual
   * sign-in would not. Returns the message to show, or null once the person has
   * moved on (or left the page).
   */
  async function signInAfterRegistration(
    email: string,
    password: string,
    token: string,
    current: number,
  ): Promise<Message> {
    try {
      const result = await client.login(email, password, token);
      if (requestId.current !== current) return null;
      setUser(result.user);
      setCsrfToken(result.csrfToken);
      continueIntoApp?.({ replace: true });
      return null;
    } catch (error) {
      // Left the page: start nothing further, not even a reconciliation.
      if (requestId.current !== current) return null;
      if (error instanceof AccountRequestError && error.status === 429) {
        return { kind: 'error', key: 'rateLimited' };
      }
      if (!needsAuthoritativeCheck(error)) return { kind: 'status', key: 'created' };
      const authoritative = await readAuthoritativeAuth();
      if (requestId.current !== current) return null;
      if (authoritative !== null) {
        setCsrfToken(authoritative.token);
        if (authoritative.user !== null) {
          setUser(authoritative.user);
          continueIntoApp?.({ replace: true });
          return null;
        }
      }
      return { kind: 'error', key: 'signInUnconfirmed' };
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
      continueIntoApp?.({ replace: true });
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
            continueIntoApp?.({ replace: true });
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
        <p>{copy.adults}</p>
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
          <h2 id="signed-in-heading" ref={signedInHeadingRef} tabIndex={-1}>{copy.signedInHeading}</h2>
          <p>
            <WithEmail template={copy.signedInAs} email={user.email} />
          </p>
          {user.passwordSet === false && googleEnabled ? (
            <p className="account-google-reauth">
              <a href="/api/auth/google/start?purpose=reauth">{copy.googleReauthenticate}</a>{' '}
              {copy.googleReauthNote}
            </p>
          ) : null}
          <p className="account-start-actions">
            <a className="account-start-primary" href="/dashboard">{copy.openDashboard}</a>
          </p>
          <p>
            <a href="/cases">{copy.openCases}</a>
          </p>
          <button type="button" onClick={() => void handleLogout()} disabled={busy !== null}>
            {busy === 'logout' ? copy.signingOut : copy.signOut}
          </button>
          <p className="account-signout-note">{copy.googleSignOutNote}</p>
          <AccountDeletionSection
            client={deletionClient}
            csrfToken={csrfToken}
            passwordSet={user.passwordSet !== false}
            googleEnabled={googleEnabled}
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
            {googleEnabled ? (
              <div className="account-google">
                <a className="account-google-link" href="/api/auth/google/start">
                  {copy.googleSignIn}
                </a>
                <p className="account-google-note">{copy.googleIntro}</p>
              </div>
            ) : null}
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
          ref={messageRef}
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
