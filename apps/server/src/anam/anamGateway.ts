import type { FetchLike } from '../avatar/nuanceGateway';
import type { AnamPersonaSettings } from './anamConfig';

export type AnamMintResult =
  | { readonly ok: true; readonly token: string }
  | {
      readonly ok: false;
      readonly reason: 'provider-refused';
      /** The provider's HTTP status only; its body is never retained. */
      readonly status: number;
      readonly requestTimedOut: false;
    }
  | {
      readonly ok: false;
      readonly reason: 'provider-unavailable' | 'provider-error' | 'provider-malformed';
      readonly requestTimedOut: boolean;
    };

const ENDPOINT = 'https://api.anam.ai/v1/auth/session-token';
/** Must match expiresInSeconds below and the registry ownership extension. */
export const ANAM_TOKEN_TTL_MS = 300_000;
export const ANAM_TOKEN_TTL_SECONDS = ANAM_TOKEN_TTL_MS / 1000;

export interface AnamSessionRequestBody {
  readonly clientLabel: string;
  readonly expiresInSeconds: number;
  readonly maxSessions: number;
  readonly personaConfig: Record<string, unknown>;
  readonly sessionOptions: {
    readonly showAIAvatarDisclosure: true;
    readonly dataRetention: { readonly recording: false; readonly transcripts: false };
  };
}

/** Built separately so tests can assert the fixed request contract. */
export function buildAnamSessionRequestBody(persona: AnamPersonaSettings): AnamSessionRequestBody {
  const personaConfig =
    persona.mode === 'persona' && persona.personaId !== null
      ? { personaId: persona.personaId }
      : {
          name: persona.name,
          avatarId: persona.avatarId,
          avatarModel: persona.avatarModel,
          voiceId: persona.voiceId,
          llmId: persona.llmId,
          systemPrompt: persona.systemPrompt,
          initialMessage: persona.initialMessage,
          skipGreeting: false,
        };
  return {
    clientLabel: 'project-second-chance-classroom',
    expiresInSeconds: ANAM_TOKEN_TTL_SECONDS,
    // The SDK starts the session once. One token start prevents duplicate
    // billable sessions; no retry is attempted by our client.
    maxSessions: 1,
    personaConfig,
    sessionOptions: {
      showAIAvatarDisclosure: true,
      dataRetention: { recording: false, transcripts: false },
    },
  };
}

/**
 * Server-side only. The API key is passed straight to fetch and is never
 * returned, logged, serialised or included in error text.
 */
export async function mintAnamSessionToken(options: {
  apiKey: string;
  persona: AnamPersonaSettings;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  /** Records that a session was refused: the HTTP status only. */
  log?: (line: string) => void;
}): Promise<AnamMintResult> {
  const log = options.log ?? ((line: string) => console.log(line));
  const fetchImpl = options.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const timeoutMs = options.timeoutMs ?? 12_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify(buildAnamSessionRequestBody(options.persona)),
      signal: controller.signal,
    });

    if (!response.ok) {
      // Drain without reading content into any log or response; the status alone is recorded.
      await response.text().catch(() => undefined);
      log(`[api] Anam refused the live session request: HTTP ${response.status}`);
      if (response.status === 402 || response.status === 403 || response.status === 429) {
        // The panel may say plainly that Anam refused, but never include the
        // provider's raw body, token or key.
        return { ok: false, reason: 'provider-refused', status: response.status, requestTimedOut: false };
      }
      return { ok: false, reason: 'provider-error', requestTimedOut: false };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { ok: false, reason: 'provider-malformed', requestTimedOut: false };
    }
    const token = typeof body === 'object' && body !== null ? (body as { sessionToken?: unknown }).sessionToken : undefined;
    if (typeof token !== 'string' || token.length < 20 || token.length > 8192) {
      return { ok: false, reason: 'provider-malformed', requestTimedOut: false };
    }
    return { ok: true, token };
  } catch {
    log('[api] Anam live session request got no usable answer (network or timeout).');
    return {
      ok: false,
      reason: controller.signal.aborted ? 'provider-unavailable' : 'provider-error',
      requestTimedOut: controller.signal.aborted,
    };
  } finally {
    clearTimeout(timer);
  }
}
