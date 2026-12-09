/**
 * Length of one live conversation. The server (ANAM_MAX_SESSION_SECONDS, default
 * and ceiling 270) is the source of truth and sends the value with every token.
 * These are only the browser's safe fallback and bounds. Anam's Starter plan
 * ends any conversation at 300 s without warning, so the app ends its own at
 * 4:30 and warns 30 s before.
 */
export const DEFAULT_SESSION_SECONDS = 270;
export const MIN_SESSION_SECONDS = 30;

/** The cap the server sent, or the default when it sent nothing usable. */
export function normalizeSessionSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_SESSION_SECONDS;
  return Math.min(DEFAULT_SESSION_SECONDS, Math.max(MIN_SESSION_SECONDS, Math.floor(value)));
}

/** How long before the end the polite "about 30 seconds left" notice appears. */
export function warningLeadSeconds(capSeconds: number): number {
  return Math.min(30, Math.floor(capSeconds / 3));
}

/** m:ss, for example 4:30. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}
