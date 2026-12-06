/**
 * CP-P10 live dashboard route: connects the UI to the verified local API for a
 * signed-in owner's own case/document. Synthetic-only deployment; no real
 * records or network outside loopback, except the optional explicit live Anam
 * avatar session.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DashboardApp from './DashboardApp';
import {
  asReviewClient,
  createExtractionApiClient,
  type SessionIdentity,
} from './extractionApiClient';
import { accountClient, type AccountClient } from '../account/accountClient';
import { casesClient, type CasesClient, type PrivateCase, type PrivateDocument } from '../cases/casesClient';
import type { ExtractionReviewClient } from './extractionClient';

export interface DashboardLiveDeps {
  account: Pick<AccountClient, 'me' | 'csrf'>;
  cases: Pick<CasesClient, 'listCases' | 'listDocuments'>;
  identity: () => Promise<SessionIdentity | null>;
  createReviewClient: (identity: SessionIdentity, documentLabel: string) => ExtractionReviewClient;
}

export async function loadLiveSessionIdentity(fetchImpl: typeof fetch = fetch): Promise<SessionIdentity | null> {
  const response = await fetchImpl('/api/auth/me', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('session-unavailable');
  const body = (await response.json()) as { user?: { id?: unknown } };
  const sessionRef = response.headers.get('X-PSC-Session-Ref');
  if (typeof body.user?.id !== 'string' || sessionRef === null) return null;
  return { id: body.user.id, sessionRef };
}

export function liveDeps(): DashboardLiveDeps {
  return {
    account: accountClient,
    cases: casesClient,
    identity: () => loadLiveSessionIdentity(fetch),
    createReviewClient: (identity, documentLabel) =>
      asReviewClient(
        createExtractionApiClient({
          // Bind the Window method: a bare `globalThis.fetch` reference throws
          // "Illegal invocation" in browsers when the client calls it.
          fetch: (input, init) => fetch(input, init),
          csrf: () => accountClient.csrf(),
          session: () => identity,
          documentLabel,
        }),
      ),
  };
}

type LiveState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'unavailable' }
  | { kind: 'no-cases' }
  | {
      kind: 'ready';
      identity: SessionIdentity;
      cases: PrivateCase[];
      caseId: string;
      documents: PrivateDocument[];
      documentId: string;
    };

export default function DashboardLivePage({ deps: injectedDeps }: { deps?: DashboardLiveDeps }): JSX.Element {
  // A default dependency object must be stable; recreating it on every render
  // would restart the load effect and tear down the review client repeatedly.
  const deps = useMemo(() => injectedDeps ?? liveDeps(), [injectedDeps]);
  const [state, setState] = useState<LiveState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState<{ caseId: string; documentId: string } | null>(null);
  const [extraDocuments, setExtraDocuments] = useState<{
    caseId: string;
    documents: PrivateDocument[];
  } | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const loadRequest = useRef(0);
  const caseRequest = useRef(0);
  const revalidating = useRef(false);

  useEffect(() => {
    const request = ++loadRequest.current;
    let current = true;
    void (async () => {
      try {
        const user = await deps.account.me();
        if (!current || request !== loadRequest.current) return;
        if (user === null) {
          setState({ kind: 'signed-out' });
          return;
        }
        const identity = await deps.identity();
        if (!current || request !== loadRequest.current) return;
        if (identity === null) {
          setState({ kind: 'signed-out' });
          return;
        }
        const cases = await deps.cases.listCases();
        if (!current || request !== loadRequest.current) return;
        if (cases.length === 0) {
          setState({ kind: 'no-cases' });
          return;
        }
        const firstCase = cases[0]!;
        const documents = await deps.cases.listDocuments(firstCase.id);
        if (!current || request !== loadRequest.current) return;
        const firstDocument = documents[0];
        setExtraDocuments(null);
        setSwitchError(null);
        setState({
          kind: 'ready',
          identity,
          cases,
          caseId: firstCase.id,
          documents,
          documentId: firstDocument?.id ?? '',
        });
        setSelection({ caseId: firstCase.id, documentId: firstDocument?.id ?? '' });
      } catch {
        if (current && request === loadRequest.current) setState({ kind: 'unavailable' });
      }
    })();
    return () => {
      current = false;
      loadRequest.current += 1;
    };
  }, [deps, reloadKey]);

  // Revalidate the signed-in session on focus/visibility and periodically. A
  // session that signed out or changed must never leave prior-session content,
  // a warning or a destructive retry button on screen.
  useEffect(() => {
    if (state.kind !== 'ready') return;
    const check = async () => {
      if (revalidating.current) return;
      revalidating.current = true;
      try {
        const user = await deps.account.me();
        const identity = await deps.identity();
        if (
          user === null ||
          identity === null ||
          identity.id !== state.identity.id ||
          identity.sessionRef !== state.identity.sessionRef
        ) {
          loadRequest.current += 1;
          caseRequest.current += 1;
          setSelection(null);
          setExtraDocuments(null);
          setState({ kind: 'signed-out' });
        }
      } catch {
        loadRequest.current += 1;
        caseRequest.current += 1;
        setSelection(null);
        setExtraDocuments(null);
        setState({ kind: 'unavailable' });
      } finally {
        revalidating.current = false;
      }
    };
    const onFocus = () => void check();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => void check(), 60_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [deps, state]);

  const switchCase = useCallback(
    async (caseId: string) => {
      const request = ++caseRequest.current;
      try {
        const documents = await deps.cases.listDocuments(caseId);
        if (request !== caseRequest.current) return;
        setExtraDocuments({ caseId, documents });
        setSelection({ caseId, documentId: documents[0]?.id ?? '' });
        setSwitchError(null);
      } catch {
        if (request !== caseRequest.current) return;
        setSwitchError('Myra could not open that case. Your previous selection is unchanged.');
      }
    },
    [deps],
  );

  if (state.kind === 'loading') return <p role="status">Loading your local dashboard…</p>;
  if (state.kind === 'signed-out') {
    return (
      <main className="dash-card">
        <h1>Sign in to open the live dashboard</h1>
        <p>This dashboard reads only your own synthetic local cases.</p>
        <a href="/account">Go to sign in</a>
      </main>
    );
  }
  if (state.kind === 'no-cases') {
    return (
      <main className="dash-card">
        <h1>No cases yet</h1>
        <p>Create a synthetic case and upload a synthetic document first.</p>
        <a href="/cases">Go to cases</a>
      </main>
    );
  }
  if (state.kind === 'unavailable') {
    return (
      <main className="dash-card">
        <h1>Live dashboard unavailable</h1>
        <p role="alert">The local API could not be reached. Nothing was changed.</p>
        <a href="/dashboard">Open the UI-only preview</a>
      </main>
    );
  }

  const active = selection ?? { caseId: state.caseId, documentId: state.documentId };
  const documents =
    extraDocuments !== null && extraDocuments.caseId === active.caseId
      ? extraDocuments.documents
      : active.caseId === state.caseId
        ? state.documents
        : [];
  const selectedDocument = documents.find((item) => item.id === active.documentId) ?? documents[0];

  return (
    <div className="dash-live">
      <section className="dash-card" aria-label="Live case and document selection">
        <h1>Live document review (local, synthetic)</h1>
        <p>
          Signed in as a local synthetic account. Records are read from the local API for this case only.
        </p>
        <label>
          Case
          <select value={active.caseId} onChange={(event) => void switchCase(event.target.value)}>
            {state.cases.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        {documents.length > 0 ? (
          <label>
            Document
            <select
              value={active.documentId}
              onChange={(event) => setSelection({ caseId: active.caseId, documentId: event.target.value })}
            >
              {documents.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.originalName}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p role="status">
            No documents in this case. Upload a synthetic document to this case first.
          </p>
        )}
        {switchError !== null ? (
          <p role="alert" className="review-alert">
            {switchError}
          </p>
        ) : null}
        <p className="dash-sidebar-note">
          Local synthetic data only. No legal advice, filing or automatic external transmission. The optional live
          Anam avatar sends microphone audio only after you explicitly consent and press Start.
        </p>
      </section>
      {selectedDocument !== undefined ? (
        <DashboardApp
          client={deps.createReviewClient(state.identity, selectedDocument.originalName)}
          initialView="review"
          caseId={active.caseId}
          documentId={selectedDocument.id}
        />
      ) : (
        <p className="dash-sidebar-note">
          <a href="/cases">Go to cases</a>
        </p>
      )}
    </div>
  );
}
