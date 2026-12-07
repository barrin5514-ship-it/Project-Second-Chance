import { useEffect, useRef, useState } from 'react';
import type { AccountUser } from '../account/accountClient';
import {
  CasesRequestError,
  casesClient,
  type CasesClient,
  type PrivateCase,
  type PrivateDocument,
} from './casesClient';
import type { Messages } from '../i18n/messages/en';
import { format, useI18n } from '../i18n/useI18n';
import WithEmail from '../i18n/WithEmail';
import './cases.css';

interface CasesPageProps {
  client?: CasesClient;
}

type MessageKey = keyof Messages['cases']['messages'];
/** Messages are catalog keys so they follow a later language change. */
type Message = { kind: 'status' | 'error'; key: MessageKey } | null;

function needsAuthoritativeCheck(error: unknown): boolean {
  return (
    error instanceof CasesRequestError &&
    (error.status === 401 || error.status === 403 || error.status === 404)
  );
}

function isAmbiguousMutation(error: unknown): boolean {
  return (
    error instanceof CasesRequestError &&
    // A busy file check refuses before anything is stored, so its outcome is known.
    error.code !== 'validation-busy' &&
    (error.status === 0 || error.status === 408 || error.status >= 500)
  );
}

function errorText(error: unknown): MessageKey {
  if (error instanceof CasesRequestError) {
    if (error.status === 429) return error.code === 'too-many-uploads' ? 'tooManyUploads' : 'rateLimited';
    if (error.status === 413) return 'tooLarge';
    if (error.code === 'validation-busy') return 'validationBusy';
    if (error.code === 'invalid-upload' || error.code === 'invalid-request') return 'invalid';
    if (error.status === 0) return 'timeout';
    if (error.status === 403) return 'forbidden';
    if (error.status >= 500) return 'unavailable';
  }
  return 'generic';
}

export default function CasesPage({ client = casesClient }: CasesPageProps): JSX.Element {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [cases, setCases] = useState<PrivateCase[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // null until the selected case's documents have actually loaded.
  const [documents, setDocuments] = useState<PrivateDocument[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [label, setLabel] = useState('');
  const [jurisdiction, setJurisdiction] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editJurisdiction, setEditJurisdiction] = useState('');
  const [confirmCase, setConfirmCase] = useState(false);
  const [confirmDocument, setConfirmDocument] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileInputVersion, setFileInputVersion] = useState(0);
  const requestId = useRef(0);
  const { t } = useI18n();
  const copy = t.cases;
  // The current selection, readable from requests that finish later.
  const selectedRef = useRef<string | null>(null);

  /** Select a case (or none) and reset everything that belonged to the last one. */
  function selectCase(item: PrivateCase | null): void {
    selectedRef.current = item?.id ?? null;
    setSelectedId(item?.id ?? null);
    setDocuments(null);
    setEditLabel(item?.label ?? '');
    setEditJurisdiction(item?.jurisdiction ?? '');
    setFile(null);
    setFileInputVersion((version) => version + 1);
    setConfirmCase(false);
    setConfirmDocument(null);
  }

  function endSession(): void {
    requestId.current += 1;
    selectCase(null);
    setUser(null);
    setCsrfToken(null);
    setCases([]);
    setLabel('');
    setJurisdiction('');
    setBusy(null);
    setMessage(null);
  }

  async function refreshCases(
    active: () => boolean,
    expectedAccountId: string,
  ): Promise<void> {
    const snapshot = await client.listCasesWithProvenance();
    if (!active()) return;
    if (snapshot.accountId !== expectedAccountId) {
      endSession();
      return;
    }
    setCases(snapshot.cases);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    Promise.all([client.csrf(), client.me()]).then(
      async ([token, currentUser]) => {
        if (!active) return;
        setCsrfToken(token);
        setUser(currentUser);
        if (currentUser !== null) {
          try {
            await refreshCases(() => active, currentUser.id);
          } catch (error) {
            if (!active) return;
            if (error instanceof CasesRequestError && error.status === 401) {
              setUser(null);
              setCsrfToken(null);
            } else {
              setLoadError(true);
            }
          }
        }
        if (active) setLoading(false);
      },
      () => {
        if (!active) return;
        setLoading(false);
        setLoadError(true);
      },
    );
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [client]);

  const selected = cases.find((item) => item.id === selectedId) ?? null;

  async function openCase(item: PrivateCase): Promise<void> {
    selectCase(item);
    setMessage(null);
    try {
      const nextDocuments = await client.listDocuments(item.id);
      if (selectedRef.current === item.id) setDocuments(nextDocuments);
    } catch (error) {
      if (selectedRef.current === item.id) await handleError(error, requestId.current);
    }
  }

  async function listVerifiedCases(expectedAccountId: string): Promise<PrivateCase[] | null> {
    const snapshot = await client.listCasesWithProvenance();
    return snapshot.accountId === expectedAccountId ? snapshot.cases : null;
  }

  async function reconcileMismatchedIdentity(request: number): Promise<void> {
    try {
      const current = await client.me();
      if (requestId.current !== request) return;
      if (current === null || current.id !== user?.id) endSession();
    } catch {
      // Keep the known view; the next protected action will reconcile.
    }
  }

  async function reloadSelected(id: string): Promise<boolean> {
    const request = requestId.current;
    const expectedAccountId = user?.id;
    if (expectedAccountId === undefined) return false;
    try {
      const nextCases = await listVerifiedCases(expectedAccountId);
      if (requestId.current !== request) return false;
      if (nextCases === null) {
        await reconcileMismatchedIdentity(request);
        return false;
      }
      setCases(nextCases);
      const nextDocuments = await client.listDocuments(id);
      if (requestId.current !== request) return false;
      if (selectedRef.current === id) setDocuments(nextDocuments);
      return true;
    } catch (error) {
      if (requestId.current !== request) return false;
      // A refresh can itself discover that the session ended or changed. That
      // is authoritative evidence even though the write already succeeded, so
      // reconcile identity instead of leaving private content visible.
      if (needsAuthoritativeCheck(error)) await reconcileMismatchedIdentity(request);
      // The mutation may already have succeeded. Do not turn a refresh failure
      // into a write failure; callers report a confirmed-but-unverified state
      // when identity is unchanged.
      return false;
    }
  }

  /** A failed delete can leave work half done: show what the server now holds. */
  async function showServerState(
    current: number,
    options: { renderCases?: boolean } = {},
  ): Promise<void> {
    const renderCases = options.renderCases ?? true;
    const id = selectedRef.current;
    try {
      const snapshot = await client.listCasesWithProvenance();
      const nextCases = snapshot.cases;
      if (requestId.current !== current) return;
      // Refreshed private state must belong to the identity currently shown.
      // A session change during an ambiguous operation must not render the new
      // account's cases under the old identity.
      const authoritative = await client.me();
      if (requestId.current !== current) return;
      if (authoritative === null || authoritative.id !== user?.id) {
        endSession();
        return;
      }
      if (snapshot.accountId !== authoritative.id) {
        endSession();
        return;
      }
      if (renderCases) setCases(nextCases);
      if (id !== null) {
        const nextDocuments = await client.listDocuments(id);
        if (requestId.current === current && selectedRef.current === id) {
          setDocuments(nextDocuments);
        }
      }
    } catch (error) {
      if (requestId.current !== current) return;
      if (error instanceof CasesRequestError && error.status === 401) endSession();
      // The originating action's error message stays; the next action retries.
    }
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (csrfToken === null) {
      setMessage({ kind: 'error', key: 'notReady' });
      return;
    }
    const current = ++requestId.current;
    setBusy('create-case');
    setMessage(null);
    try {
      const created = await client.createCase(
        label.trim(),
        jurisdiction.trim() === '' ? null : jurisdiction.trim(),
        csrfToken,
      );
      if (requestId.current !== current) return;
      setLabel('');
      setJurisdiction('');
      selectCase(created);
      const refreshed = await reloadSelected(created.id);
      if (requestId.current !== current) return;
      setMessage(
        refreshed
          ? { kind: 'status', key: 'created' }
          : {
              kind: 'error',
              key: 'createdUnverified'
            },
      );
    } catch (error) {
      if (requestId.current !== current) return;
      if (isAmbiguousMutation(error)) {
        await showServerState(current, { renderCases: false });
        if (requestId.current !== current) return;
        setMessage({
          kind: 'error',
          key: 'createUncertain'
        });
        return;
      }
      await handleError(error, current);
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleEdit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (csrfToken === null || selected === null) return;
    const current = ++requestId.current;
    setBusy('edit-case');
    setMessage(null);
    try {
      await client.updateCase(
        selected.id,
        editLabel.trim(),
        editJurisdiction.trim() === '' ? null : editJurisdiction.trim(),
        csrfToken,
      );
      if (requestId.current !== current) return;
      const refreshed = await reloadSelected(selected.id);
      if (requestId.current !== current) return;
      if (selectedRef.current === selected.id) {
        setMessage(
          refreshed
            ? { kind: 'status', key: 'saved' }
            : {
                kind: 'error',
                key: 'savedUnverified'
              },
        );
      }
    } catch (error) {
      if (requestId.current !== current) return;
      await handleError(error, current);
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleDeleteCase(): Promise<void> {
    if (csrfToken === null || selected === null) return;
    const current = ++requestId.current;
    setBusy('delete-case');
    setMessage(null);
    try {
      await client.deleteCase(selected.id, csrfToken);
      if (requestId.current !== current) return;
      const expectedAccountId = user?.id;
      let nextCases: PrivateCase[] | null = null;
      try {
        if (expectedAccountId !== undefined) {
          nextCases = await listVerifiedCases(expectedAccountId);
        }
      } catch {
        nextCases = null;
      }
      if (requestId.current !== current) return;
      if (nextCases !== null) setCases(nextCases);
      if (nextCases === null) {
        await reconcileMismatchedIdentity(current);
        if (requestId.current !== current) return;
      }
      if (selectedRef.current === selected.id) selectCase(null);
      if (selectedRef.current === null) {
        setMessage(
          nextCases === null
            ? {
                kind: 'error',
                key: 'deletedUnverified'
              }
            : { kind: 'status', key: 'deleted' },
        );
      }
    } catch (error) {
      if (requestId.current !== current) return;
      await handleError(error, current);
      await showServerState(current);
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (csrfToken === null || selected === null || file === null) return;
    const current = ++requestId.current;
    setBusy('upload');
    setMessage(null);
    try {
      await client.uploadDocument(selected.id, file, csrfToken);
      if (requestId.current !== current) return;
      if (selectedRef.current === selected.id) {
        setFile(null);
        setFileInputVersion((version) => version + 1);
      }
      const refreshed = await reloadSelected(selected.id);
      if (requestId.current !== current) return;
      if (selectedRef.current === selected.id) {
        setMessage(
          refreshed
            ? { kind: 'status', key: 'uploaded' }
            : {
                kind: 'error',
                key: 'uploadedUnverified'
              },
        );
      }
    } catch (error) {
      if (requestId.current !== current) return;
      if (isAmbiguousMutation(error)) {
        const stillSelected = selectedRef.current === selected.id;
        await showServerState(current, { renderCases: false });
        if (requestId.current !== current) return;
        if (stillSelected && selectedRef.current === selected.id) {
          setFile(null);
          setFileInputVersion((version) => version + 1);
          setMessage({
            kind: 'error',
            key: 'uploadUncertain'
          });
        }
        return;
      }
      // A definite upload error belongs to the case that initiated it; do not
      // show its message under another case. Identity reconciliation still runs.
      const sameCase = selectedRef.current === selected.id;
      await handleError(error, current, { suppressMessage: !sameCase });
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleDownload(document: PrivateDocument): Promise<void> {
    if (selected === null) return;
    const current = ++requestId.current;
    setBusy(`download-${document.id}`);
    setMessage(null);
    try {
      const result = await client.downloadDocument(selected.id, document.id);
      if (requestId.current !== current) return;
      const url = URL.createObjectURL(result.blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      anchor.rel = 'noopener';
      anchor.click();
      // Keep the object URL alive while the browser consumes the download;
      // revoking immediately can truncate the file in Chromium.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (selectedRef.current === selected.id) {
        setMessage({ kind: 'status', key: 'downloadReady' });
      }
    } catch (error) {
      if (requestId.current !== current) return;
      await handleError(error, current);
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleDeleteDocument(document: PrivateDocument): Promise<void> {
    if (csrfToken === null || selected === null) return;
    const current = ++requestId.current;
    setBusy(`delete-document-${document.id}`);
    setMessage(null);
    try {
      await client.deleteDocument(selected.id, document.id, csrfToken);
      if (requestId.current !== current) return;
      setConfirmDocument(null);
      // The deletion is confirmed; remove it from local display even if the
      // subsequent refresh cannot be verified.
      if (selectedRef.current === selected.id) {
        setDocuments((previous) =>
          previous === null ? previous : previous.filter((item) => item.id !== document.id),
        );
      }
      const refreshed = await reloadSelected(selected.id);
      if (requestId.current !== current) return;
      if (selectedRef.current === selected.id) {
        setMessage(
          refreshed
            ? { kind: 'status', key: 'documentDeleted' }
            : {
                kind: 'error',
                key: 'documentDeletedUnverified'
              },
        );
      }
    } catch (error) {
      if (requestId.current !== current) return;
      await handleError(error, current);
      await showServerState(current);
    } finally {
      if (requestId.current === current) setBusy(null);
    }
  }

  async function handleError(
    error: unknown,
    current: number,
    options: { suppressMessage?: boolean } = {},
  ): Promise<void> {
    if (needsAuthoritativeCheck(error)) {
      try {
        const currentUser = await client.me();
        if (requestId.current !== current) return;
        if (currentUser === null || currentUser.id !== user?.id) {
          endSession();
          return;
        }
      } catch {
        // Keep identity and report uncertainty when reconciliation is unavailable.
      }
    }
    if (options.suppressMessage) return;
    if (requestId.current !== current) return;
    setMessage({ kind: 'error', key: errorText(error) });
  }

  if (loading) {
    return (
      <main id="cases-main" className="cases-page" tabIndex={-1}>
      <a className="psc-skip-link" href="#cases-main">{copy.skipToMain}</a>
        <p role="status">{copy.loading}</p>
      </main>
    );
  }

  if (loadError) {
    return (
      <main id="cases-main" className="cases-page" tabIndex={-1}>
      <a className="psc-skip-link" href="#cases-main">{copy.skipToMain}</a>
        <h1>{copy.heading}</h1>
        <p role="alert">{copy.loadError}</p>
        <a href="/account">{copy.returnToAccount}</a>
      </main>
    );
  }

  if (user === null) {
    return (
      <main id="cases-main" className="cases-page" tabIndex={-1}>
      <a className="psc-skip-link" href="#cases-main">{copy.skipToMain}</a>
        <p className="cases-banner">{copy.signedOutBanner}</p>
        <h1>{copy.heading}</h1>
        <p role="alert">{copy.signedOut}</p>
        <p>
          <a href="/account">{copy.signIn}</a>
        </p>
      </main>
    );
  }

  return (
    <main id="cases-main" className="cases-page" tabIndex={-1}>
      <a className="psc-skip-link" href="#cases-content">{copy.skipToMain}</a>
      <header>
        <p className="cases-banner">{copy.banner}</p>
        <h1>{copy.heading}</h1>
        <p>
          <WithEmail template={copy.intro} email={user.email} />
        </p>
        <p>
          <a href="/account">{copy.backToAccount}</a>
        </p>
      </header>

      <div id="cases-content" tabIndex={-1}>
      {message !== null ? (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`cases-message cases-message--${message.kind}`}
        >
          {copy.messages[message.key]}
        </p>
      ) : null}

      <section className="cases-panel" aria-labelledby="case-list-heading">
        <h2 id="case-list-heading">{copy.listHeading}</h2>
        {cases.length === 0 ? <p>{copy.empty}</p> : null}
        <ul className="cases-list">
          {cases.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={item.id === selectedId ? 'cases-selected' : undefined}
                onClick={() => void openCase(item)}
              >
                {item.label}
                {item.jurisdiction === null ? '' : ` — ${item.jurisdiction}`}
                {item.status === 'ready' ? '' : copy.caseUnavailable}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="cases-panel" aria-labelledby="create-case-heading">
        <h2 id="create-case-heading">{copy.createHeading}</h2>
        <form onSubmit={(event) => void handleCreate(event)}>
          <label htmlFor="case-label">{copy.labelField}</label>
          <input
            id="case-label"
            maxLength={120}
            required
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
          <label htmlFor="case-jurisdiction">{copy.jurisdictionField}</label>
          <input
            id="case-jurisdiction"
            maxLength={80}
            value={jurisdiction}
            onChange={(event) => setJurisdiction(event.target.value)}
          />
          <button type="submit" disabled={busy !== null || label.trim() === ''}>
            {busy === 'create-case' ? copy.creating : copy.create}
          </button>
        </form>
      </section>

      {selected !== null ? (
        <section className="cases-panel" aria-labelledby="case-detail-heading">
          <h2 id="case-detail-heading">{format(copy.detailHeading, { label: selected.label })}</h2>
          {selected.status === 'ready' ? null : (
            <p>{copy.deletionIncomplete}</p>
          )}
          <form onSubmit={(event) => void handleEdit(event)}>
            <label htmlFor="edit-case-label">{copy.editLabel}</label>
            <input
              id="edit-case-label"
              maxLength={120}
              value={editLabel}
              onChange={(event) => setEditLabel(event.target.value)}
            />
            <label htmlFor="edit-case-jurisdiction">{copy.editJurisdiction}</label>
            <input
              id="edit-case-jurisdiction"
              maxLength={80}
              value={editJurisdiction}
              onChange={(event) => setEditJurisdiction(event.target.value)}
            />
            <button
              type="submit"
              disabled={busy !== null || editLabel.trim() === ''}
            >
              {busy === 'edit-case' ? copy.saving : copy.save}
            </button>
          </form>

          <h3>{copy.documentsHeading}</h3>
          {documents?.length === 0 ? <p>{copy.noDocuments}</p> : null}
          <ul className="documents-list">
            {documents?.map((document) => (
              <li key={document.id}>
                <span>
                  {document.originalName} — {document.mimeType} — {format(copy.bytes, { size: document.size })}
                  {document.status === 'ready' ? '' : copy.documentUnavailable}
                </span>
                <button
                  type="button"
                  disabled={
                    busy !== null || document.status !== 'ready' || selected.status !== 'ready'
                  }
                  onClick={() => void handleDownload(document)}
                >
                  {busy === `download-${document.id}` ? copy.preparing : copy.download}
                </button>
                {confirmDocument === document.id ? (
                  <span>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleDeleteDocument(document)}
                    >
                      {copy.confirmDeleteDocument}
                    </button>
                    <button type="button" onClick={() => setConfirmDocument(null)}>
                      {copy.cancel}
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmDocument(document.id)}>
                    {copy.deleteDocument}
                  </button>
                )}
              </li>
            ))}
          </ul>

          <form onSubmit={(event) => void handleUpload(event)}>
            <label htmlFor="document-file">{copy.uploadLabel}</label>
            <input
              key={fileInputVersion}
              id="document-file"
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <button type="submit" disabled={busy !== null || file === null}>
              {busy === 'upload' ? copy.uploading : copy.upload}
            </button>
          </form>

          {confirmCase ? (
            <p>
              <button type="button" disabled={busy !== null} onClick={() => void handleDeleteCase()}>
                {busy === 'delete-case' ? copy.deleting : copy.confirmDeleteCase}
              </button>
              <button type="button" onClick={() => setConfirmCase(false)}>
                {copy.cancel}
              </button>
            </p>
          ) : (
            <button type="button" onClick={() => setConfirmCase(true)}>
              {copy.deleteCase}
            </button>
          )}
        </section>
      ) : null}

      <footer className="cases-footer">
        <p>{copy.footer}</p>
      </footer>
      </div>
    </main>
  );
}
