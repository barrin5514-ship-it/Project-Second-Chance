import type { FetchLike } from '../avatar/nuanceGateway';
import type { AnamConfig } from './anamConfig';
import { mintAnamSessionToken, type AnamMintResult } from './anamGateway';

export interface AnamService {
  readonly available: boolean;
  /** The provider's session length, for the browser's spoken warnings only. */
  readonly providerSessionSeconds: number;
  mint(endUserId: string): Promise<AnamMintResult>;
}

/**
 * Closes over the API key so route dependencies never receive it. The key is
 * read once at startup from the environment or the owner-provided env file.
 */
export function createAnamService(options: {
  config: AnamConfig;
  apiKey: string | null;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}): AnamService {
  const key = options.apiKey;
  const available = key !== null && options.config.hasApiKey && options.config.configurationError === null;
  return {
    available,
    providerSessionSeconds: options.config.providerSessionSeconds,
    mint: async (endUserId: string) => {
      if (key === null || !available) {
        return { ok: false, reason: 'provider-unavailable', requestTimedOut: false };
      }
      // endUserId is reserved for provider-side correlation; the current
      // token contract does not send it. Keep the parameter explicit so the
      // call site cannot accidentally pass user data.
      void endUserId;
      return mintAnamSessionToken({
        apiKey: key,
        persona: options.config.persona,
        ...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
        ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
      });
    },
  };
}
