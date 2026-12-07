/**
 * Account saved legal resources (OD-4). Contract:
 * docs/process/API-CONTRACT-SAVED-RESOURCES-2026-12-06.md. The server is the
 * only store; the browser sends a catalog id and keeps nothing.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeSessionChange } from '../session/sessionSignal';

export interface SavedResource {
  readonly sourceId: string;
  readonly authority: string;
  readonly title: string;
  readonly officialUrl: string;
  /** Directory organisations also carry their Spanish name and, where it differs, page. */
  readonly titleEs?: string;
  readonly officialUrlEs?: string;
  readonly jurisdiction: string;
  /** Approved catalog wording; absent rather than invented when the server sends none. */
  readonly summaryEn?: string;
  readonly summaryEs?: string;
  readonly limitationsEn?: string;
  readonly limitationsEs?: string;
}

class SignedOut extends Error {}
class AccountChanged extends Error {}

/** Names the sign-in that read the list, so a write cannot land elsewhere. */
const SESSION_HEADER = 'X-PSC-Session-Ref';

const PATH = '/api/resources/saved';
/** A stalled request must not leave a button or a list waiting for ever. */
const TIME_LIMIT_MS = 10_000;

function isResource(value: unknown): value is SavedResource {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    ['sourceId', 'authority', 'title', 'jurisdiction'].every((key) => typeof record[key] === 'string') &&
    ['summaryEn', 'summaryEs', 'limitationsEn', 'limitationsEs'].every(
      (key) => record[key] === undefined || typeof record[key] === 'string',
    ) &&
    typeof record['officialUrl'] === 'string' &&
    record['officialUrl'].startsWith('https://') &&
    (record['titleEs'] === undefined || typeof record['titleEs'] === 'string') &&
    (record['officialUrlEs'] === undefined ||
      (typeof record['officialUrlEs'] === 'string' && record['officialUrlEs'].startsWith('https://'))) &&
    record['origin'] === 'authoritative' &&
    record['synthetic'] === false
  );
}

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, { credentials: 'same-origin', signal: AbortSignal.timeout(TIME_LIMIT_MS), ...init });
  if (response.status === 401) throw new SignedOut();
  if (response.status === 409) throw new AccountChanged();
  return response;
}

async function csrfToken(): Promise<string> {
  const response = await call('/api/auth/csrf', { headers: { Accept: 'application/json' } });
  const body = (await response.json()) as { csrfToken?: unknown };
  if (!response.ok || typeof body.csrfToken !== 'string' || body.csrfToken.length === 0) throw new Error('csrf');
  return body.csrfToken;
}

async function list(): Promise<{ resources: SavedResource[]; sessionRef: string | null }> {
  const response = await call(PATH, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('list');
  const body = (await response.json()) as { resources?: unknown };
  if (!Array.isArray(body.resources) || !body.resources.every(isResource)) throw new Error('invalid-list');
  return { resources: body.resources, sessionRef: response.headers.get(SESSION_HEADER) };
}

const bound = (sessionRef: string | null): Record<string, string> =>
  sessionRef === null ? {} : { [SESSION_HEADER]: sessionRef };

async function save(sourceId: string, sessionRef: string | null): Promise<SavedResource> {
  const token = await csrfToken();
  const response = await call(PATH, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': token, ...bound(sessionRef) },
    body: JSON.stringify({ sourceId }),
  });
  if (!response.ok) throw new Error('save');
  const body = (await response.json()) as { resource?: unknown };
  if (!isResource(body.resource) || body.resource.sourceId !== sourceId) throw new Error('invalid-save');
  return body.resource;
}

async function remove(sourceId: string, sessionRef: string | null): Promise<void> {
  const token = await csrfToken();
  const response = await call(`${PATH}/${encodeURIComponent(sourceId)}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json', 'x-csrf-token': token, ...bound(sessionRef) },
  });
  // 404 means it is already not saved, which is what was asked for.
  if (!response.ok && response.status !== 404) throw new Error('remove');
}

export type SavedStatus = 'loading' | 'ready' | 'signed-out' | 'unavailable';

export interface SavedResourcesState {
  readonly status: SavedStatus;
  readonly items: readonly SavedResource[];
  /** The last save or remove did not take effect. */
  readonly failed: boolean;
  /** Ids with a save or remove still in flight. */
  readonly busy: ReadonlySet<string>;
  /** The last change that did take effect, for announcing. */
  readonly changed: 'saved' | 'removed' | null;
  reload(): void;
  save(sourceId: string): void;
  remove(sourceId: string): void;
}

const NONE: ReadonlySet<string> = new Set();

export function useSavedResources(enabled: boolean): SavedResourcesState {
  const [status, setStatus] = useState<SavedStatus>('loading');
  const [items, setItems] = useState<readonly SavedResource[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<ReadonlySet<string>>(NONE);
  const [changed, setChanged] = useState<'saved' | 'removed' | null>(null);
  // Answers that belong to an earlier session or an unmounted page are ignored.
  const generation = useRef(0);
  const inFlight = useRef(new Set<string>());
  const session = useRef<string | null>(null);

  const clear = useCallback(() => {
    generation.current += 1;
    inFlight.current.clear();
    setStatus('loading');
    setItems([]);
    setFailed(false);
    setBusy(NONE);
    setChanged(null);
  }, []);

  const fetchList = useCallback(async () => {
    const current = generation.current;
    try {
      const found = await list();
      if (current !== generation.current) return;
      session.current = found.sessionRef;
      setItems(found.resources);
      setStatus('ready');
    } catch (error) {
      if (current !== generation.current) return;
      setItems([]);
      setStatus(error instanceof SignedOut ? 'signed-out' : 'unavailable');
    }
  }, []);

  const reload = useCallback(() => {
    clear();
    void fetchList();
  }, [clear, fetchList]);

  useEffect(() => {
    if (!enabled) return undefined;
    reload();
    // Another tab may have changed account: forget everything and ask again.
    const unsubscribe = subscribeSessionChange(reload);
    // The session can also end quietly, so re-check when the page is seen again.
    const recheck = () => {
      if (document.visibilityState === 'visible') void fetchList();
    };
    window.addEventListener('focus', recheck);
    window.addEventListener('pageshow', recheck);
    window.addEventListener('pagehide', clear);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', recheck);
      window.removeEventListener('pageshow', recheck);
      window.removeEventListener('pagehide', clear);
      document.removeEventListener('visibilitychange', recheck);
      clear();
    };
  }, [enabled, reload, fetchList, clear]);

  const change = useCallback(
    async (sourceId: string, kind: 'saved' | 'removed', apply: () => Promise<(rows: readonly SavedResource[]) => readonly SavedResource[]>) => {
      if (inFlight.current.has(sourceId)) return;
      const current = generation.current;
      inFlight.current.add(sourceId);
      setBusy(new Set(inFlight.current));
      setFailed(false);
      setChanged(null);
      try {
        const update = await apply();
        if (current !== generation.current) return;
        setItems(update);
        setChanged(kind);
      } catch (error) {
        if (current !== generation.current) return;
        if (error instanceof AccountChanged) {
          reload();
          return;
        }
        if (error instanceof SignedOut) {
          setItems([]);
          setStatus('signed-out');
        } else {
          setFailed(true);
        }
      }
      inFlight.current.delete(sourceId);
      setBusy(new Set(inFlight.current));
    },
    [reload],
  );

  return {
    status,
    items,
    failed,
    busy,
    changed,
    reload,
    save: (sourceId) =>
      void change(sourceId, 'saved', async () => {
        const resource = await save(sourceId, session.current);
        return (rows) => [resource, ...rows.filter((item) => item.sourceId !== sourceId)];
      }),
    remove: (sourceId) =>
      void change(sourceId, 'removed', async () => {
        await remove(sourceId, session.current);
        return (rows) => rows.filter((item) => item.sourceId !== sourceId);
      }),
  };
}
