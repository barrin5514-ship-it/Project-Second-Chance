import {
  isLoopbackHost,
  originAllowedForBootstrap,
  originAllowedForPost,
} from '../avatar/sessionGuard';
import { LOCAL_ORIGINS } from './localOrigins';

/**
 * One request-boundary policy shared by the app and auth routers. Local mode
 * keeps the existing loopback origins and non-secure local cookie. Hosted mode
 * accepts only the configured exact public origin and its host.
 */
export interface AccessPolicy {
  readonly mode: 'local' | 'hosted';
  readonly allowedOrigins: readonly string[];
  readonly publicOrigin: string | null;
  isAllowedHost(host: string | undefined): boolean;
  isAllowedOriginForBootstrap(origin: string | undefined): boolean;
  isAllowedOriginForPost(origin: string | undefined): boolean;
  readonly cookieSecure: boolean;
  readonly trustProxy: false | 1;
  readonly hsts: boolean;
  readonly serveWebApp: boolean;
}

export const LOCAL_ACCESS_POLICY: AccessPolicy = Object.freeze({
  mode: 'local',
  allowedOrigins: LOCAL_ORIGINS,
  publicOrigin: null,
  isAllowedHost: isLoopbackHost,
  isAllowedOriginForBootstrap: (origin: string | undefined) =>
    originAllowedForBootstrap(origin, LOCAL_ORIGINS),
  isAllowedOriginForPost: (origin: string | undefined) =>
    originAllowedForPost(origin, LOCAL_ORIGINS),
  cookieSecure: false,
  trustProxy: false,
  hsts: false,
  serveWebApp: false,
});

export function createHostedAccessPolicy(publicOrigin: string): AccessPolicy {
  const url = new URL(publicOrigin);
  const expectedHost = url.host.toLowerCase();
  // Accept the equivalent explicit :443 Host header for the default https port.
  const explicitDefaultPortHost =
    url.port === '' ? `${url.hostname.toLowerCase()}:443` : null;
  const allowedOrigins = [publicOrigin] as const;
  return Object.freeze({
    mode: 'hosted',
    allowedOrigins,
    publicOrigin,
    isAllowedHost: (host: string | undefined) => {
      if (typeof host !== 'string') return false;
      const normalized = host.toLowerCase();
      return (
        normalized === expectedHost ||
        (explicitDefaultPortHost !== null && normalized === explicitDefaultPortHost)
      );
    },
    isAllowedOriginForBootstrap: (origin: string | undefined) =>
      originAllowedForBootstrap(origin, allowedOrigins),
    isAllowedOriginForPost: (origin: string | undefined) =>
      originAllowedForPost(origin, allowedOrigins),
    cookieSecure: true,
    trustProxy: 1,
    hsts: true,
    serveWebApp: true,
  });
}
