/**
 * Fictional demonstration documents a signed-in person can open. The server
 * owns the catalog and stores the chosen one in that account; nothing here can
 * add a person's own file.
 */
import { accountClient } from '../account/accountClient';
import { asReviewClient, createExtractionApiClient, type SessionIdentity } from './extractionApiClient';
import type { ExtractionReviewClient } from './extractionClient';

export type DemoDocumentKind = 'employment-notice' | 'court-notice' | 'appointment-notice';

export interface DemoDocumentChoice {
  id: string;
  kind: DemoDocumentKind;
  titleEn: string;
  titleEs: string;
  summaryEn: string;
  summaryEs: string;
}

export interface OpenedDemoDocument extends DemoDocumentChoice {
  client: ExtractionReviewClient;
  caseId: string;
  documentId: string;
}

export interface DemoDocumentSource {
  documents: readonly DemoDocumentChoice[];
  open(id: string): Promise<OpenedDemoDocument>;
}

export interface DemoDocumentDeps {
  fetch: typeof fetch;
  csrf: () => Promise<string>;
}

const SESSION_HEADER = 'X-PSC-Session-Ref';
const LIST = '/api/demo-documents';
const CASE_ID = /^case_[A-Za-z0-9_-]{22}$/;
const DOCUMENT_ID = /^doc_[A-Za-z0-9_-]{22}$/;
const KINDS: readonly string[] = ['employment-notice', 'court-notice', 'appointment-notice'];
const TEXT_FIELDS = ['titleEn', 'titleEs', 'summaryEn', 'summaryEs'] as const;

const browserDeps: DemoDocumentDeps = {
  fetch: (input, init) => fetch(input, init),
  csrf: () => accountClient.csrf(),
};

function choiceFrom(value: unknown): DemoDocumentChoice | null {
  const item = value as Partial<Record<string, unknown>> | null;
  if (item === null || typeof item !== 'object') return null;
  if (typeof item['id'] !== 'string' || !/^[a-z0-9-]{1,64}$/.test(item['id'])) return null;
  if (typeof item['kind'] !== 'string' || !KINDS.includes(item['kind'])) return null;
  if (TEXT_FIELDS.some((field) => typeof item[field] !== 'string' || item[field] === '')) return null;
  const { id, kind, titleEn, titleEs, summaryEn, summaryEs } = item as unknown as DemoDocumentChoice;
  return { id, kind, titleEn, titleEs, summaryEn, summaryEs };
}

async function signedInIdentity(deps: DemoDocumentDeps): Promise<SessionIdentity | null> {
  const response = await deps.fetch('/api/auth/me', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { user?: { id?: unknown } };
  const sessionRef = response.headers.get(SESSION_HEADER);
  return typeof body.user?.id === 'string' && sessionRef !== null ? { id: body.user.id, sessionRef } : null;
}

/** Null whenever documents cannot be offered; the on-page sample is used then. */
export async function loadDemoDocumentSource(
  deps: DemoDocumentDeps = browserDeps,
): Promise<DemoDocumentSource | null> {
  try {
    const identity = await signedInIdentity(deps);
    if (identity === null) return null;
    const response = await deps.fetch(LIST, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', [SESSION_HEADER]: identity.sessionRef },
    });
    if (!response.ok || response.headers.get(SESSION_HEADER) !== identity.sessionRef) return null;
    const listed = ((await response.json()) as { documents?: unknown }).documents;
    if (!Array.isArray(listed)) return null;
    const documents = listed.map(choiceFrom).filter((item): item is DemoDocumentChoice => item !== null);
    if (documents.length === 0) return null;
    return { documents, open: (id) => openDocument(deps, identity, documents, id) };
  } catch {
    return null;
  }
}

async function openDocument(
  deps: DemoDocumentDeps,
  identity: SessionIdentity,
  documents: readonly DemoDocumentChoice[],
  id: string,
): Promise<OpenedDemoDocument> {
  const choice = documents.find((item) => item.id === id);
  if (choice === undefined) throw new Error('not-listed');
  const response = await deps.fetch(`${LIST}/${choice.id}/open`, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json', 'x-csrf-token': await deps.csrf(), [SESSION_HEADER]: identity.sessionRef },
  });
  if (!response.ok || response.headers.get(SESSION_HEADER) !== identity.sessionRef) throw new Error('not-opened');
  const { caseId, documentId } = (await response.json()) as { caseId?: unknown; documentId?: unknown };
  if (typeof caseId !== 'string' || !CASE_ID.test(caseId)) throw new Error('not-opened');
  if (typeof documentId !== 'string' || !DOCUMENT_ID.test(documentId)) throw new Error('not-opened');
  const client = asReviewClient(
    createExtractionApiClient({
      fetch: deps.fetch,
      csrf: deps.csrf,
      session: () => identity,
      documentLabel: choice.titleEn,
    }),
  );
  return { ...choice, client, caseId, documentId };
}
