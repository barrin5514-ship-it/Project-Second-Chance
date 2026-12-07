export interface MyraCitationView {
  readonly citationId: string;
  readonly authority: string;
  readonly title: string;
  readonly jurisdiction: 'GA' | 'NE';
  readonly versionLabel: string;
  readonly claim: string;
  readonly synthetic: true;
}

export interface MyraReply {
  readonly text: string;
  readonly citations: readonly MyraCitationView[];
  readonly uncertainty: readonly string[];
  readonly usedConfirmedEntries: number;
  readonly consentGranted: boolean;
  readonly fallback: 'none' | 'no-supported-legal-source' | 'legal-source-unavailable' | 'no-confirmed-details';
  readonly synthetic: true;
  readonly mode: 'local-deterministic-synthetic';
}

export interface MyraClient {
  getConsent(): Promise<boolean | null>;
  grantConsent(): Promise<boolean>;
  revokeConsent(): Promise<boolean>;
  guidance(input: { caseId?: string; query: string; jurisdiction: 'GA' | 'NE' }): Promise<MyraReply | null>;
  sessionReference(): Promise<string | null>;
}

const FALLBACK = new Set(['none', 'no-supported-legal-source', 'legal-source-unavailable', 'no-confirmed-details']);
const LIMIT = 5000;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown, max = LIMIT): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= max ? value : null;
}

function citation(value: unknown): MyraCitationView | null {
  const item = record(value);
  if (item === null || item['synthetic'] !== true) return null;
  const citationId = text(item['citationId'], 200);
  const authority = text(item['authority'], 300);
  const title = text(item['title'], 300);
  const versionLabel = text(item['versionLabel'], 100);
  const claim = text(item['claim'], 1000);
  const jurisdiction = item['jurisdiction'];
  if (citationId === null || authority === null || title === null || versionLabel === null || claim === null) return null;
  if (jurisdiction !== 'GA' && jurisdiction !== 'NE') return null;
  return { citationId, authority, title, jurisdiction, versionLabel, claim, synthetic: true };
}

function reply(value: unknown): MyraReply | null {
  const item = record(value);
  if (item === null || item['synthetic'] !== true || item['mode'] !== 'local-deterministic-synthetic') return null;
  const body = text(item['text']);
  const fallback = item['fallback'];
  const used = item['usedConfirmedEntries'];
  const consentGranted = item['consentGranted'];
  const uncertainty = item['uncertainty'];
  const citations = item['citations'];
  if (body === null || typeof fallback !== 'string' || !FALLBACK.has(fallback)) return null;
  if (typeof used !== 'number' || !Number.isSafeInteger(used) || used < 0 || used > 50) return null;
  if (typeof consentGranted !== 'boolean' || !Array.isArray(uncertainty) || !Array.isArray(citations)) return null;
  if (uncertainty.length > 20 || citations.length > 3) return null;
  const uncertaintyText = uncertainty.map((entry) => text(entry, 500));
  if (uncertaintyText.some((entry) => entry === null)) return null;
  const citationViews = citations.map(citation);
  if (citationViews.some((entry) => entry === null)) return null;
  return {
    text: body,
    citations: citationViews as MyraCitationView[],
    uncertainty: uncertaintyText as string[],
    usedConfirmedEntries: used,
    consentGranted,
    fallback: fallback as MyraReply['fallback'],
    synthetic: true,
    mode: 'local-deterministic-synthetic',
  };
}

export function createMyraClient(deps: { fetch: typeof fetch; csrf: () => Promise<string> }): MyraClient {
  const request = async (path: string, init: RequestInit = {}): Promise<Response> =>
    deps.fetch(path, { ...init, credentials: 'same-origin', cache: 'no-store' });

  const consent = async (method: 'GET' | 'POST' | 'DELETE'): Promise<boolean | null> => {
    try {
      const headers = new Headers({ Accept: 'application/json' });
      if (method !== 'GET') headers.set('x-csrf-token', await deps.csrf());
      const response = await request('/api/myra/consent', { method, headers });
      if (!response.ok) return null;
      const body = record(await response.json());
      return typeof body?.['documentGuidance'] === 'boolean' ? body['documentGuidance'] : null;
    } catch {
      return null;
    }
  };

  return {
    getConsent: () => consent('GET'),
    grantConsent: async () => (await consent('POST')) === true,
    revokeConsent: async () => (await consent('DELETE')) === false,
    async sessionReference() {
      try {
        const response = await request('/api/auth/me', { method: 'GET', headers: { Accept: 'application/json' } });
        // Only a header is needed, but an unread body leaves the request open.
        await response.text().catch(() => undefined);
        if (!response.ok) return null;
        const value = response.headers.get('x-psc-session-ref');
        return value === null || value.length === 0 ? null : value;
      } catch {
        return null;
      }
    },
    async guidance(input) {
      try {
        const headers = new Headers({ Accept: 'application/json', 'Content-Type': 'application/json' });
        headers.set('x-csrf-token', await deps.csrf());
        const response = await request('/api/myra/guidance', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            query: input.query,
            jurisdiction: input.jurisdiction,
            ...(input.caseId === undefined ? {} : { caseId: input.caseId }),
          }),
        });
        if (!response.ok) return null;
        return reply(await response.json());
      } catch {
        return null;
      }
    },
  };
}
