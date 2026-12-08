import { useEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { subscribeSessionChange } from '../session/sessionSignal';
import LanguageSelector from '../i18n/LanguageSelector';
import type { Language } from '../i18n/languages';
import { CATALOGS, format, useI18n } from '../i18n/useI18n';
import type { Messages } from '../i18n/messages/en';
import {
  fetchSessionIdentity,
  isSameSession,
  LegalApiError,
  requestLegalRetrieval,
  type LegalResponse,
  type SessionIdentity,
} from './legalClient';
import OfficialSources from './OfficialSources';

const DEFAULT_AS_OF = '2026-11-28';
/** A background session check that takes longer than this counts as failed. */
export const SESSION_CHECK_TIMEOUT_MS = 10_000;
/** A whole retrieval (session checks, CSRF and search) is bounded by this. */
export const RETRIEVAL_TIMEOUT_MS = 20_000;
/** Errors are kept as catalog keys so they follow a later language change. */
type LegalError = keyof Messages['legalSearch']['errors'];

interface LegalPageProps {
  readonly sessionCheckTimeoutMs?: number;
  readonly retrievalTimeoutMs?: number;
}

function reasonKey(reason: string | null): keyof Messages['legalSearch']['reasons'] {
  switch (reason) {
    case 'no-applicable-sources':
      return 'noSources';
    case 'untrusted-source':
      return 'untrusted';
    case 'excerpt-bound-too-small':
      return 'excerptTooSmall';
    case 'insufficient-evidence':
      return 'insufficient';
    default:
      return 'other';
  }
}

export default function LegalPage({
  sessionCheckTimeoutMs = SESSION_CHECK_TIMEOUT_MS,
  retrievalTimeoutMs = RETRIEVAL_TIMEOUT_MS,
}: LegalPageProps = {}) {
  const { lang, t } = useI18n();
  /** The language the shown result was requested in (its summary is in it). */
  const [resultLanguage, setResultLanguage] = useState<Language>('en');
  const [jurisdiction, setJurisdiction] = useState<'GA' | 'NE'>('GA');
  const [asOf, setAsOf] = useState(DEFAULT_AS_OF);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<LegalResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<LegalError | null>(null);
  const [signInRequired, setSignInRequired] = useState(false);
  /** Hides a held result until the session is confirmed again. */
  const [withheld, setWithheld] = useState(false);
  const requestSequence = useRef(0);
  const controller = useRef<AbortController | null>(null);
  /** The session that any displayed or pending result belongs to. */
  const boundSession = useRef<SessionIdentity | null>(null);
  const bindingVersion = useRef(0);
  const latestCheck = useRef(0);

  useEffect(() => () => controller.current?.abort(), []);

  function reset() {
    requestSequence.current += 1;
    controller.current?.abort();
    controller.current = null;
    setResult(null);
    setError(null);
    setSignInRequired(false);
    setLoading(false);
    setWithheld(false);
  }

  function bind(session: SessionIdentity | null) {
    const held = boundSession.current;
    const unchanged =
      held === null || session === null ? held === session : isSameSession(held, session);
    if (!unchanged) bindingVersion.current += 1;
    boundSession.current = session;
  }

  useEffect(() => {
    const lifecycle = new AbortController();
    async function reconcileSession() {
      latestCheck.current += 1;
      const check = latestCheck.current;
      const version = bindingVersion.current;
      let current: SessionIdentity | null = null;
      let failed = false;
      // A stalled check must not keep a result on screen indefinitely.
      const bounded = new AbortController();
      const abortBounded = () => bounded.abort();
      lifecycle.signal.addEventListener('abort', abortBounded);
      let timedOut = false;
      const timer = window.setTimeout(() => {
        timedOut = true;
        bounded.abort();
      }, sessionCheckTimeoutMs);
      try {
        // Background checks are not user activity and must not extend the session.
        current = await fetchSessionIdentity(bounded.signal, { passive: true });
      } catch {
        failed = true;
      } finally {
        window.clearTimeout(timer);
        lifecycle.signal.removeEventListener('abort', abortBounded);
      }
      if (lifecycle.signal.aborted) return;
      // A superseded check proves nothing; the newer one is bounded on its own.
      if (timedOut && check !== latestCheck.current) return;
      if (timedOut) {
        reset();
        setError('unconfirmed');
        return;
      }
      if (version !== bindingVersion.current) {
        // The binding changed while this check was in flight, so its answer is
        // stale. Ask again if nothing newer is already doing so.
        if (check === latestCheck.current) void reconcileSession();
        return;
      }
      if (failed) {
        // Unverifiable: show nothing, but remember whose content this page held.
        reset();
        return;
      }
      const held = boundSession.current;
      const isLatest = check === latestCheck.current;
      if (held !== null && (current === null || !isSameSession(held, current))) {
        // A session never comes back, so even an older check is proof it ended.
        reset();
        setQuery('');
        bind(isLatest ? current : null);
        return;
      }
      // Only the newest check may establish trust or reveal a held result.
      if (!isLatest) return;
      if (current === null) {
        // Nothing is held for anyone (a held session was handled above), so
        // there is nothing to take down. Clearing here cancelled a search made
        // while this check was out, or removed its sign-in message.
        setWithheld(false);
        return;
      }
      bind(current);
      setWithheld(false);
    }
    function verifyBeforeShowing() {
      setWithheld(true);
      void reconcileSession();
    }
    function withhold() {
      // A check started before the page was hidden must not reveal anything;
      // only a fresh check after the page is visible again may. Commit at once
      // so the hidden page does not keep the result in its last frame.
      latestCheck.current += 1;
      flushSync(() => setWithheld(true));
    }
    function leavePage() {
      // Leaving the page (history navigation or close) clears the result and
      // the phrase synchronously, so a restored page shows neither.
      latestCheck.current += 1;
      flushSync(() => {
        reset();
        setQuery('');
      });
    }
    function sessionChangedElsewhere() {
      // Another tab signed in or out: drop everything now, then ask who is
      // signed in. The signal carries no identity and grants no trust.
      reset();
      setQuery('');
      bind(null);
      void reconcileSession();
    }
    function checkVisibility() {
      if (document.visibilityState === 'visible') verifyBeforeShowing();
      else withhold();
    }
    function checkStorage() {
      reset();
      void reconcileSession();
    }
    window.addEventListener('focus', verifyBeforeShowing);
    window.addEventListener('pagehide', leavePage);
    const unsubscribe = subscribeSessionChange(sessionChangedElsewhere);
    window.addEventListener('pageshow', verifyBeforeShowing);
    window.addEventListener('storage', checkStorage);
    document.addEventListener('visibilitychange', checkVisibility);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reconcileSession();
    }, 30_000);
    return () => {
      lifecycle.abort();
      unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener('focus', verifyBeforeShowing);
      window.removeEventListener('pagehide', leavePage);
      window.removeEventListener('pageshow', verifyBeforeShowing);
      window.removeEventListener('storage', checkStorage);
      document.removeEventListener('visibilitychange', checkVisibility);
    };
    // reset, bind, the refs they use and the timeout props are stable for the
    // lifetime of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      setError('emptyQuery');
      return;
    }
    if (trimmed.length > 200) {
      setError('tooLong');
      return;
    }
    const sequence = requestSequence.current + 1;
    requestSequence.current = sequence;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setResult(null);
    setError(null);
    setSignInRequired(false);
    setWithheld(false);
    setLoading(true);
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      current.abort();
    }, retrievalTimeoutMs);
    const requestedLanguage = lang;
    try {
      const response = await requestLegalRetrieval(
        { jurisdiction, asOf, query: trimmed, limit: 5 },
        current.signal,
        boundSession.current ?? undefined,
        (identity) => {
          if (requestSequence.current === sequence) bind(identity);
        },
        requestedLanguage,
      );
      if (requestSequence.current !== sequence) return;
      setResultLanguage(requestedLanguage);
      setResult(response);
    } catch (caught) {
      if (timedOut && requestSequence.current === sequence) {
        setError('unavailable');
        return;
      }
      if (current.signal.aborted) return;
      if (requestSequence.current !== sequence) return;
      // When the session that typed the phrase has ended or changed, clear it so
      // a retry needs fresh input from whoever is signed in now.
      if (caught instanceof LegalApiError && (caught.status === 401 || caught.status === 403)) {
        if (boundSession.current !== null) setQuery('');
        bind(null);
        setSignInRequired(true);
      } else if (caught instanceof LegalApiError && caught.status === 409) {
        setQuery('');
        bind(null);
        setError('sessionChanged');
      } else if (caught instanceof LegalApiError && caught.status === 429) {
        setError('rateLimited');
      } else {
        setError('unavailable');
      }
    } finally {
      window.clearTimeout(timer);
      if (requestSequence.current === sequence) setLoading(false);
    }
  }

  const shown = withheld ? null : result;
  const copy = t.legalSearch;

  return (
    <main id="legal-main" className="legal-page" tabIndex={-1}>
      <a className="psc-skip-link" href="#legal-form">{t.nav.skipToMain}</a>
      <header>
        <p>
          <a href="/">{t.nav.backToFoundation}</a>
        </p>
        <LanguageSelector className="legal-language" />
        <h1>{t.legal.heading}</h1>
        <p className="legal-boundary">{t.legal.disclaimer}</p>
        <p className="legal-boundary">{t.legal.sourcesNotice}</p>
      </header>

      <form id="legal-form" className="legal-form" onSubmit={submit} tabIndex={-1} noValidate>
        <label htmlFor="legal-query">{copy.queryLabel}</label>
        <textarea
          id="legal-query"
          name="query"
          maxLength={200}
          rows={3}
          autoComplete="off"
          value={query}
          onChange={(event) => { setQuery(event.target.value); reset(); }}
          placeholder={copy.queryPlaceholder}
        />
        <div className="legal-form-row">
          <div>
            <label htmlFor="legal-jurisdiction">{copy.jurisdictionLabel}</label>
            <select
              id="legal-jurisdiction"
              value={jurisdiction}
              onChange={(event) => {
                setJurisdiction(event.target.value === 'NE' ? 'NE' : 'GA');
                reset();
              }}
            >
              <option value="GA">{copy.jurisdictions.GA}</option>
              <option value="NE">{copy.jurisdictions.NE}</option>
            </select>
          </div>
          <div>
            <label htmlFor="legal-as-of">{copy.asOfLabel}</label>
            <input
              id="legal-as-of"
              type="date"
              value={asOf}
              onChange={(event) => { setAsOf(event.target.value); reset(); }}
            />
          </div>
        </div>
        <p className="legal-help">{copy.help}</p>
        <button type="submit" disabled={loading}>
          {loading ? copy.submitting : copy.submit}
        </button>
      </form>

      <section aria-live="polite" aria-atomic="true" className="legal-results">
        {loading ? <p role="status">{copy.loading}</p> : null}
        {signInRequired ? (
          <p role="alert">
            {copy.signInRequired} <a href="/account">{copy.signInLink}</a>.
          </p>
        ) : null}
        {error !== null ? <p role="alert">{copy.errors[error]}</p> : null}
        {withheld && result !== null ? (
          <p role="status">{copy.confirming}</p>
        ) : null}
        {shown?.status === 'abstained' ? (
          <div role="status">
            <h2>{copy.abstainedHeading}</h2>
            <p>{copy.reasons[reasonKey(shown.reason)]}</p>
          </div>
        ) : null}
        {shown?.status === 'unavailable' ? (
          <p role="status">{copy.errors.unavailable}</p>
        ) : null}
        {shown?.status === 'ok' ? (
          <div>
            {typeof shown.summary === 'string' && shown.summary.length > 0 ? (
              <section className="legal-summary" aria-labelledby="legal-summary-heading">
                <h2 id="legal-summary-heading" lang={resultLanguage}>
                  {CATALOGS[resultLanguage].legal.summaryHeading}
                </h2>
                <p lang={resultLanguage}>{shown.summary}</p>
              </section>
            ) : resultLanguage !== 'en' && t.legal.summaryUnavailable.length > 0 ? (
              // Nothing is translated or invented locally when the server sent no summary.
              <p className="legal-summary-missing" role="note">{t.legal.summaryUnavailable}</p>
            ) : null}
            <h2>{copy.passagesHeading}</h2>
            <p className="legal-boundary">
              {copy.statusLabel}{' '}
              <strong>{shown.claimSupport === 'evaluated' ? copy.statusEvaluated : copy.statusNotVerified}</strong>.{' '}
              {copy.statusExplain}
            </p>
            {shown.uncertainty.length > 0 ? (
              <p className="legal-uncertainty" role="status">
                {copy.uncertainty}
              </p>
            ) : null}
            {lang !== 'en' && t.legal.passagesLanguageNote.length > 0 ? (
              <p className="legal-boundary">{t.legal.passagesLanguageNote}</p>
            ) : null}
            {/* Source passages and citations are shown exactly as retrieved (English
                fixtures) and marked lang="en"; only the labels around them are translated. */}
            <ol className="legal-match-list">
              {shown.matches.map((match) => (
                <li key={match.citationId} className="legal-match">
                  <h3 lang="en">{match.title}</h3>
                  <p><strong>{copy.sourceAuthority}</strong> <span lang="en">{match.authority}</span></p>
                  <p>
                    <strong>{copy.sourceVersion}</strong> <span lang="en">{match.versionLabel}</span>
                    {' · '}{format(copy.effective, { from: match.effectiveFrom })}
                    {match.effectiveTo === null ? copy.noEndDate : format(copy.effectiveTo, { to: match.effectiveTo })}
                  </p>
                  <p><strong>{copy.matchJurisdiction}</strong> {match.jurisdiction}</p>
                  <blockquote lang="en">{match.excerpt}</blockquote>
                  {shown.claimSupport === 'evaluated' && match.claimStatus === 'supported' && match.claim?.status === 'supported' ? (
                    <div className="legal-supported-claim">
                      <p><strong>{copy.verifiedClaim}</strong> <span lang="en">{match.claim.text}</span></p>
                      <p>{copy.supportedBy}</p>
                    </div>
                  ) : shown.claimSupport === 'evaluated' ? (
                    <p className="legal-withheld-claim">
                      {copy.withheldClaim}
                    </p>
                  ) : null}
                  <p className="legal-citation">
                    {copy.citation} <code>{match.citationId}</code>
                    {' · '}{copy.passage} [{match.passageStart}, {match.passageEnd})
                  </p>
                  <p className="legal-source-url">
                    {copy.sourceUrl} <code>{match.officialUrl}</code>
                  </p>
                  <p className="legal-synthetic-badge">{copy.syntheticBadge}</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
        <OfficialSources query={query} language={lang} />
      </section>
    </main>
  );
}
