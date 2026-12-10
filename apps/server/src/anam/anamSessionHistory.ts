/**
 * Read-only list of the account's Anam sessions, used to count included minutes
 * as the provider records them. The key only ever goes to Anam; nothing here
 * logs it, and any doubt about the answer is reported as null, never as a
 * smaller total.
 */
export interface AnamSessionRecord {
  readonly createdAt: number;
  /** Length in seconds, or null while the provider reports it unfinished. */
  readonly seconds: number | null;
}

const ENDPOINT = 'https://api.anam.ai/v1/sessions';
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

function toRecord(entry: unknown): AnamSessionRecord | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const { createdAt, endTime, sessionLengthMs } = entry as Record<string, unknown>;
  const created = typeof createdAt === 'string' ? Date.parse(createdAt) : Number.NaN;
  if (!Number.isFinite(created)) return null;
  // Finished only with a readable end after the start and a sensible length.
  const end = typeof endTime === 'string' ? Date.parse(endTime) : Number.NaN;
  const ended =
    Number.isFinite(end) && end >= created && typeof sessionLengthMs === 'number' &&
    Number.isFinite(sessionLengthMs) && sessionLengthMs >= 0;
  return { createdAt: created, seconds: ended ? Math.ceil(sessionLengthMs / 1000) : null };
}

export async function listAnamSessions(options: {
  apiKey: string;
  since: number;
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
}): Promise<AnamSessionRecord[] | null> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const signal = AbortSignal.timeout(options.timeoutMs ?? 10_000);
  const records: AnamSessionRecord[] = [];
  try {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const query = new URLSearchParams({
        from: new Date(options.since).toISOString(),
        perPage: String(PAGE_SIZE),
        page: String(page),
      });
      const response = await fetchImpl(`${ENDPOINT}?${query.toString()}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${options.apiKey}` },
        signal,
      });
      if (!response.ok) return null;
      const body = (await response.json()) as { data?: unknown; meta?: { lastPage?: unknown } };
      const lastPage = body.meta?.lastPage;
      if (!Array.isArray(body.data) || typeof lastPage !== 'number' || lastPage > MAX_PAGES) return null;
      for (const entry of body.data) {
        const record = toRecord(entry);
        if (record === null) return null;
        records.push(record);
      }
      if (page >= lastPage) return records;
    }
    return null;
  } catch {
    return null;
  }
}
