import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  LegalApiError,
  requestLegalRetrieval,
  type LegalResponse,
} from './legalClient';

const DEFAULT_AS_OF = '2026-11-28';

function reasonText(reason: string | null): string {
  switch (reason) {
    case 'no-applicable-sources':
      return 'No reviewed synthetic source is available for this jurisdiction and date.';
    case 'untrusted-source':
      return 'Only sources containing untrusted instruction-like text were found, so no passage is shown.';
    case 'excerpt-bound-too-small':
      return 'A matching source exists, but the bounded excerpt cannot contain the complete matched term.';
    case 'insufficient-evidence':
      return 'No sufficiently relevant synthetic passage was found. This is not evidence that no real law exists.';
    default:
      return 'No supported synthetic passage is available for this request.';
  }
}

export default function LegalPage() {
  const [jurisdiction, setJurisdiction] = useState<'GA' | 'NE'>('GA');
  const [asOf, setAsOf] = useState(DEFAULT_AS_OF);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<LegalResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signInRequired, setSignInRequired] = useState(false);
  const [identityId, setIdentityId] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const currentUserId = useRef<string | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  function reset() {
    requestSequence.current += 1;
    controller.current?.abort();
    controller.current = null;
    setResult(null);
    setError(null);
    setSignInRequired(false);
    setLoading(false);
  }

  useEffect(() => {
    let disposed = false;
    async function reconcileSession() {
      try {
        const response = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        if (disposed) return;
        if (!response.ok) {
          currentUserId.current = null;
          setIdentityId(null);
          reset();
          return;
        }
        const body: unknown = await response.json();
        const id = typeof body === 'object' && body !== null &&
          typeof (body as { user?: unknown }).user === 'object' &&
          (body as { user?: unknown }).user !== null &&
          typeof ((body as { user: { id?: unknown } }).user.id) === 'string'
          ? ((body as { user: { id: string } }).user.id)
          : null;
        if (id === null) {
          currentUserId.current = null;
          setIdentityId(null);
          reset();
          return;
        }
        if (currentUserId.current !== null && currentUserId.current !== id) reset();
        currentUserId.current = id;
        setIdentityId(id);
      } catch {
        if (!disposed) {
          currentUserId.current = null;
          setIdentityId(null);
          reset();
        }
      }
    }
    function checkVisibility() {
      if (document.visibilityState === 'visible') void reconcileSession();
    }
    function checkFocus() {
      void reconcileSession();
    }
    function checkStorage() {
      reset();
      void reconcileSession();
    }
    window.addEventListener('focus', checkFocus);
    window.addEventListener('storage', checkStorage);
    document.addEventListener('visibilitychange', checkVisibility);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reconcileSession();
    }, 30_000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', checkFocus);
      window.removeEventListener('storage', checkStorage);
      document.removeEventListener('visibilitychange', checkVisibility);
    };
    // reset/currentUserId are stable for the lifetime of this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      setError('Enter a short question or search phrase.');
      return;
    }
    if (trimmed.length > 200) {
      setError('Use 200 characters or fewer.');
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
    setLoading(true);
    try {
      const response = await requestLegalRetrieval(
        { jurisdiction, asOf, query: trimmed, limit: 5 },
        current.signal,
        identityId === null ? undefined : { id: identityId },
      );
      if (requestSequence.current !== sequence) return;
      setResult(response);
    } catch (caught) {
      if (current.signal.aborted) return;
      if (requestSequence.current !== sequence) return;
      if (caught instanceof LegalApiError && (caught.status === 401 || caught.status === 403)) {
        setSignInRequired(true);
      } else if (caught instanceof LegalApiError && caught.status === 429) {
        setError('Too many legal searches. Wait briefly and try again.');
      } else {
        setError('Legal retrieval is unavailable. No answer was produced.');
      }
    } finally {
      if (requestSequence.current === sequence) setLoading(false);
    }
  }

  return (
    <main className="legal-page">
      <header>
        <p>
          <a href="/">&larr; Back to the foundation page</a>
        </p>
        <h1>Legal information research</h1>
        <p className="legal-boundary">
          Synthetic demonstration. This is legal information, not legal advice, and it does not
          decide eligibility, deadlines or outcomes.
        </p>
        <p className="legal-boundary">
          Sources shown here are clearly labelled synthetic fixtures. They are not official legal
          authority and their example URLs must not be treated as real resources.
        </p>
      </header>

      <form className="legal-form" onSubmit={submit} noValidate>
        <label htmlFor="legal-query">Question or search phrase</label>
        <textarea
          id="legal-query"
          name="query"
          maxLength={200}
          rows={3}
          value={query}
          onChange={(event) => { setQuery(event.target.value); reset(); }}
          placeholder="Example: fictional notice copy request"
        />
        <div className="legal-form-row">
          <div>
            <label htmlFor="legal-jurisdiction">Jurisdiction</label>
            <select
              id="legal-jurisdiction"
              value={jurisdiction}
              onChange={(event) => {
                setJurisdiction(event.target.value === 'NE' ? 'NE' : 'GA');
                reset();
              }}
            >
              <option value="GA">Georgia (synthetic)</option>
              <option value="NE">Nebraska (synthetic)</option>
            </select>
          </div>
          <div>
            <label htmlFor="legal-as-of">As of date</label>
            <input
              id="legal-as-of"
              type="date"
              value={asOf}
              onChange={(event) => { setAsOf(event.target.value); reset(); }}
            />
          </div>
        </div>
        <p className="legal-help">Maximum 200 characters. Results are synthetic and citation-checked only within this demonstration.</p>
        <button type="submit" disabled={loading}>
          {loading ? 'Searching synthetic sources…' : 'Search synthetic sources'}
        </button>
      </form>

      <section aria-live="polite" aria-atomic="true" className="legal-results">
        {loading ? <p role="status">Loading synthetic legal passages…</p> : null}
        {signInRequired ? (
          <p role="alert">
            Sign in is required. <a href="/account">Go to the account page</a>.
          </p>
        ) : null}
        {error !== null ? <p role="alert">{error}</p> : null}
        {result?.status === 'abstained' ? (
          <div role="status">
            <h2>No supported passage returned</h2>
            <p>{reasonText(result.reason)}</p>
          </div>
        ) : null}
        {result?.status === 'unavailable' ? (
          <p role="status">Legal retrieval is unavailable. No answer was produced.</p>
        ) : null}
        {result?.status === 'ok' ? (
          <div>
            <h2>Retrieved synthetic passages</h2>
            <p className="legal-boundary">
              Status: <strong>{result.claimSupport === 'evaluated' ? 'server-evaluated synthetic claims' : 'not claim-verified'}</strong>.
              Retrieval is not proof that a legal claim is supported; only server-evaluated supported claims are shown as verified synthetic claims.
            </p>
            {result.uncertainty.length > 0 ? (
              <p className="legal-uncertainty" role="status">
                Uncertainty: multiple applicable synthetic sources were returned; compare them and
                do not treat any one as the final answer.
              </p>
            ) : null}
            <ol className="legal-match-list">
              {result.matches.map((match) => (
                <li key={match.citationId} className="legal-match">
                  <h3>{match.title}</h3>
                  <p><strong>Source authority:</strong> {match.authority}</p>
                  <p>
                    <strong>Synthetic source version:</strong> {match.versionLabel}
                    {' · '}Effective {match.effectiveFrom}
                    {match.effectiveTo === null ? ' (no end date recorded)' : ` to ${match.effectiveTo}`}
                  </p>
                  <p><strong>Jurisdiction:</strong> {match.jurisdiction}</p>
                  <blockquote>{match.excerpt}</blockquote>
                  {match.claimStatus === 'supported' && match.claim ? (
                    <div className="legal-supported-claim">
                      <p><strong>Verified synthetic claim:</strong> {match.claim.text}</p>
                      <p>Supported by the cited synthetic source version and passage.</p>
                    </div>
                  ) : result.claimSupport === 'evaluated' ? (
                    <p className="legal-withheld-claim">
                      No supported claim is displayed for this passage; it is withheld or uncertain.
                    </p>
                  ) : null}
                  <p className="legal-citation">
                    Citation: <code>{match.citationId}</code>
                    {' · '}Passage [{match.passageStart}, {match.passageEnd})
                  </p>
                  <p className="legal-source-url">
                    Synthetic source URL (not a verified official resource): <code>{match.officialUrl}</code>
                  </p>
                  <p className="legal-synthetic-badge">SYNTHETIC DEMONSTRATION SOURCE</p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </section>
    </main>
  );
}
