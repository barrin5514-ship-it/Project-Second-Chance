/**
 * Anam's Starter plan ends any conversation at 5 minutes (300 s) and gives no
 * warning. The app ends its own sessions at 4:30 so it, not the provider, makes
 * the ending. The server is the single source of truth for this value: it is
 * reserved in the usage ledger and returned to the browser with every token.
 * Kept in a leaf module (no Node-only imports) so app.ts can use it anywhere.
 */
export const ANAM_MAX_SESSION_SECONDS = 270;
export const ANAM_MIN_SESSION_SECONDS = 30;
