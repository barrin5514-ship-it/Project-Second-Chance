/**
 * The provider's own conversation length, sent with the token grant. The app
 * only uses it to time Myra's natural spoken warnings; it never ends a call.
 * The server validates the configured value; this is the browser's safe
 * fallback when the grant carries nothing usable.
 */
export const DEFAULT_PROVIDER_SESSION_SECONDS = 300;
export const MIN_PROVIDER_SESSION_SECONDS = 60;
export const MAX_PROVIDER_SESSION_SECONDS = 7200;

export function normalizeProviderSessionSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return DEFAULT_PROVIDER_SESSION_SECONDS;
  if (value < MIN_PROVIDER_SESSION_SECONDS || value > MAX_PROVIDER_SESSION_SECONDS) {
    return DEFAULT_PROVIDER_SESSION_SECONDS;
  }
  return value;
}

/** The warning points, counted from CONNECTION_ESTABLISHED. */
export const MINUTE_WARNING_BEFORE_SECONDS = 60;
export const FINAL_WARNING_BEFORE_SECONDS = 15;
