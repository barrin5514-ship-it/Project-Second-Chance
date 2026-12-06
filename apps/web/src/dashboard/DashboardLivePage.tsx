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
import { useI18n } from '../i18n/useI18n';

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
  const { t } = useI18n();
  const copy = t.dashboardLive;
  const [state, setState] = useState<LiveState>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState<{ caseId: string; documentId: string } | null>(null);
  const [extraDocuments, setExtraDocuments] = useState<{
    caseId: string;
    documents: PrivateDocument[];
  } | null>(null);
  const [switchError, setSwitchError] = useState(false);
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
        setSwitchError(false);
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
        setSwitchError(false);
      } catch {
        if (request !== caseRequest.current) return;
        setSwitchError(true);
      }
    },
    [deps],
  );

  if (state.kind === 'loading') return <p role="status">{copy.loading}</p>;
  if (state.kind === 'signed-out') {
    return (
      <main className="dash-card">
        <h1>{copy.signedOutHeading}</h1>
        <p>{copy.signedOutBody}</p>
        <a href="/account">{copy.goSignIn}</a>
      </main>
    );
  }
  if (state.kind === 'no-cases') {
    return (
      <main className="dash-card">
        <h1>{copy.noCasesHeading}</h1>
        <p>{copy.noCasesBody}</p>
        <a href="/cases">{copy.goCases}</a>
      </main>
    );
  }
  if (state.kind === 'unavailable') {
    return (
      <main className="dash-card">
        <h1>{copy.unavailableHeading}</h1>
        <p role="alert">{copy.unavailableBody}</p>
        <a href="/dashboard">{copy.openPreview}</a>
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
      <section className="dash-card" aria-label={copy.selectionLabel}>
        <h1>{copy.heading}</h1>
        <p>{copy.intro}</p>
        <label>
          {copy.caseLabel}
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
            {copy.documentLabel}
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
          <p role="status">{copy.noDocuments}</p>
        )}
        {switchError ? (
          <p role="alert" className="review-alert">
            {copy.switchError}
          </p>
        ) : null}
        <p className="dash-sidebar-note">{copy.note}</p>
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
          <a href="/cases">{copy.goCases}</a>
        </p>
      )}
    </div>
  );
}
