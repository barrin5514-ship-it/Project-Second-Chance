import { createServer } from 'node:http';
import { loadAvatarConfig, readApiKey } from './config';
import { createApp, LOCAL_ORIGINS } from './app';
import { AttemptRegistry } from './avatar/attemptRegistry';
import { createAuth } from './auth/auth';
import { loadAuthSettings } from './auth/authConfig';
import { initializePrivateStore, loadPrivatePaths } from './private/privateConfig';
import {
  createPrivateRouter,
  createUnavailablePrivateRouter,
} from './private/privateRoutes';
import { PrivateStorageError } from './private/privateStore';
import { createLegalRouter } from './legal/legalRoutes';
import { LegalRetrievalService } from './legal/retrievalService';
import { createLegalSourceRepository } from './legal/sourceRepository';
import { createSyntheticClaimSupportEvaluator } from './legal/syntheticClaims';
import { SYNTHETIC_LEGAL_SOURCES } from './legal/syntheticCorpus';
import {
  createE2EClaimSupportEvaluator,
  E2E_LEGAL_SOURCES,
  e2eLegalFixturesEnabled,
} from './legal/e2eLegalFixtures';

const LOOPBACK_HOST = '127.0.0.1';
const PORT = Number(process.env.PORT ?? 3001);

const config = loadAvatarConfig();

// E2E runs against the real HTTP server but must never contact the provider or
// spend a credit, so the key is forced absent regardless of the local .env.
const e2eNoKey = process.env.PSC_E2E_NO_KEY === '1';
const hasApiKey = e2eNoKey ? false : config.hasApiKey;
if (!hasApiKey) {
  console.warn('[api] No usable NUANCE_API_KEY. Start will answer 503.');
}

const authSettings = loadAuthSettings();
const e2eRelaxedLimits = process.env.PSC_E2E_AUTH_RELAXED === '1';
const auth = createAuth({
  ...authSettings,
  ...(e2eRelaxedLimits
    ? {
        rateLimit: {
          windowMs: 60_000,
          loginPerEmail: 1_000,
          loginPerIp: 1_000,
          registerPerIp: 1_000,
        },
      }
    : {}),
});
let privateStore: ReturnType<typeof initializePrivateStore> | null = null;
let privateRouter = createUnavailablePrivateRouter(auth);
try {
  privateStore = initializePrivateStore({
    db: auth.accountStore.db,
    paths: loadPrivatePaths(),
  });
  privateRouter = createPrivateRouter({ auth, store: privateStore.store });
} catch (error) {
  // Do not expose key/path/database details. Health/auth/Mira stay live;
  // private-document endpoints fail closed with 503.
  const code = error instanceof PrivateStorageError ? error.code : 'unavailable';
  console.error(`[api] Private storage unavailable (${code}); private routes will answer 503.`);
}
// Browser tests may add fictional unsupported/conflicting fixtures, only in
// the isolated no-key E2E mode; the normal server always uses the base corpus.
const e2eLegalFixtures = e2eLegalFixturesEnabled(process.env);
const legalRepository = createLegalSourceRepository(':memory:');
legalRepository.seed(e2eLegalFixtures ? E2E_LEGAL_SOURCES : SYNTHETIC_LEGAL_SOURCES);
const legalRouter = createLegalRouter({
  auth,
  service: new LegalRetrievalService({ repository: legalRepository }),
  claimSupport: e2eLegalFixtures ? createE2EClaimSupportEvaluator() : createSyntheticClaimSupportEvaluator(),
});

const app = createApp({
  hasApiKey,
  readApiKey: () => (e2eNoKey ? null : readApiKey()),
  fetchImpl: globalThis.fetch,
  registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 60_000 }),
  clock: { now: () => Date.now() },
  auth,
  privateDocuments: { router: privateRouter },
  legalRetrieval: { router: legalRouter },
  privateReady: () => privateStore !== null,
});

// Bind loopback only: this prototype is never reachable from another machine.
const server = createServer(app).listen(PORT, LOOPBACK_HOST, () => {
  console.log(`[api] listening on http://${LOOPBACK_HOST}:${PORT}`);
  console.log(`[api] allowed origins: ${LOCAL_ORIGINS.join(', ')}`);
});

function shutdown(): void {
  try {
    privateStore?.store.reconcile();
  } catch (error) {
    // Reconciliation can fail closed when managed storage is unavailable.
    // Report a sanitized code, but still close the database and HTTP server.
    const code = error instanceof PrivateStorageError ? error.code : 'unavailable';
    console.error(`[api] Shutdown storage cleanup unavailable (${code}); closing remaining resources.`);
  }
  auth.close();
  server.close(() => {
    process.exit(0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
