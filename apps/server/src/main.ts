import { createServer } from 'node:http';
import { join } from 'node:path';
import { loadAvatarConfig, readApiKey } from './config';
import { loadAnamConfig, readAnamApiKey } from './anam/anamConfig';
import { createAnamService } from './anam/anamService';
import {
  createAnamUsageStore,
  type AnamUsageStore,
} from './anam/anamUsageStore';
import { createApp, LOCAL_ORIGINS } from './app';
import { AttemptRegistry } from './avatar/attemptRegistry';
import { createAuth } from './auth/auth';
import { loadAuthSettings } from './auth/authConfig';
import { loadGoogleOAuthSettings, readGoogleOAuthEnvironment } from './auth/googleConfig';
import { initializePrivateStore, loadExtractionLockPath, loadExtractionSettings, loadPrivatePaths } from './private/privateConfig';
import { migrateExtractionSchema } from './private/extractionMigration';
import { createExtractionStore, type ExtractionStore } from './private/extractionStore';
import { createExtractionReviewStore } from './private/extractionReviewStore';
import { createManualAssertionStore } from './private/manualAssertionStore';
import { createExtractionEngine } from './private/extractionEngine';
import {
  createExtractionAbortRegistry,
  createExtractionRouter,
  createUnavailableExtractionRouter,
  type ExtractionAbortRegistry,
} from './private/extractionRoutes';
import {
  createExtractionDeadlineScheduler,
  type ExtractionDeadlineScheduler,
} from './private/extractionScheduler';
import {
  acquireExtractionProcessLock,
  type ExtractionLockHandle,
} from './private/extractionProcessLock';
import {
  createPrivateRouter,
  createUnavailablePrivateRouter,
} from './private/privateRoutes';
import { PrivateStorageError } from './private/privateStore';
import { createMyraConsentStore } from './myra/myraConsentStore';
import { createMyraContextReader } from './myra/myraContext';
import { createMyraLegalRetriever } from './myra/myraLegal';
import { createMyraRouter } from './myra/myraRoutes';
import { createMockConversationProvider } from './myra/conversationProvider';
import { createAccountLifecycleStore } from './account/accountLifecycleStore';
import { createAccountDeletionService } from './account/accountDeletionService';
import { createAccountPurge } from './account/accountPurge';
import { createAccountRouter } from './account/accountRoutes';
import { createRecoveryExpiryService } from './account/recoveryExpiryService';
import { createDeletionLedger, loadOrCreateLedgerKey } from './account/deletionLedger';
import { createLegalRouter } from './legal/legalRoutes';
import { createAuthoritativeLegalRouter } from './legal/authoritativeRoutes';
import { createSavedResourceStore } from './resources/savedResourceStore';
import { createSavedResourcesRouter } from './resources/savedResourcesRoutes';
import {
  isDemoDocumentSha256,
} from './demoDocuments/demoDocumentCatalog';
import {
  createDemoDocumentStore,
  type DemoDocumentStore,
} from './demoDocuments/demoDocumentStore';
import { createDemoDocumentsRouter } from './demoDocuments/demoDocumentRoutes';
import { createCaseReviewStore, type CaseReviewStore } from './caseReview/store';
import { createCaseReviewRouter } from './caseReview/routes';
import { createProgressStore } from './progress/progressStore';
import { createProgressRouter } from './progress/progressRoutes';
import { createProgressActivityFacts } from './progress/progressActivity';
import {
  createEmploymentDraftStore,
  type EmploymentDraftStore,
  purgeDraftTables,
} from './drafts/employmentDraftStore';
import { createEmploymentDraftRouter } from './drafts/employmentDraftRoutes';
import { AuthoritativeLegalService } from './legal/authoritativeRetrieval';
import { assertAuthoritativeCatalog } from './legal/authoritativeCorpus';
import { Router } from 'express';
import { LegalRetrievalService } from './legal/retrievalService';
import { createLegalSourceRepository } from './legal/sourceRepository';
import { createSyntheticClaimSupportEvaluator } from './legal/syntheticClaims';
import { SYNTHETIC_LEGAL_SOURCES } from './legal/syntheticCorpus';
import { createE2EClaimSupportEvaluator, E2E_LEGAL_SOURCES, e2eLegalFixturesEnabled } from './legal/e2eLegalFixtures';
import type { RequestHandler } from 'express';
import {
  isEmailAllowed,
  loadHostedRuntime,
  prepareHostedDataDirs,
  resolveListenTarget,
} from './security/hostedConfig';
import { createHostedAccessPolicy } from './security/accessPolicy';

const hostedRuntime = loadHostedRuntime(process.env);
if (hostedRuntime.kind === 'invalid') {
  console.error(`[api] Hosted mode startup refused: ${hostedRuntime.reason}.`);
  process.exit(1);
}
const hosted = hostedRuntime.kind === 'hosted' ? hostedRuntime.config : null;
if (hosted !== null) {
  try {
    prepareHostedDataDirs(hosted.dataDir);
  } catch {
    console.error('[api] Hosted mode startup refused: data-directory-unavailable.');
    process.exit(1);
  }
}
if (hosted !== null && hosted.webRoot === null) {
  console.warn('[api] Hosted mode web app not served: web-build-missing.');
}
const accessPolicy = hosted === null ? null : createHostedAccessPolicy(hosted.publicOrigin);
// Loopback only in local mode; hosted mode binds 0.0.0.0 on $PORT for Render.
const listenTarget = resolveListenTarget(process.env);

// Hosted mode never reads the owner's local .env file.
const config = hosted === null ? loadAvatarConfig() : { hasApiKey: false };
// E2E runs against the real HTTP server but must never contact the provider or
// spend a credit. Compute this before any provider credential/config is read.
const e2eNoKey = process.env.PSC_E2E_NO_KEY === '1';

// Anam is a separate, owner-authorized live provider. The API key is read
// server-side only (ANAM_API_KEY or ANAM_ENV_PATH) and held inside the service
// closure; it is never logged or sent to the browser. E2E no-provider mode must
// not read the credential at all.
const anamConfig = loadAnamConfig({ allowKeyRead: !e2eNoKey });
const anamService = createAnamService({
  config: anamConfig,
  apiKey: e2eNoKey ? null : readAnamApiKey(),
  fetchImpl: globalThis.fetch,
  timeoutMs: 12_000,
});
// Trace which provider mode is actually active without logging the API key.
// Personal identifiers are not needed here; persona/avatar truth is checked by
// the Anam token's personaId and the owner's Anam Lab configuration.
if (!e2eNoKey) {
  if (anamConfig.configurationError === 'missing-saved-persona') {
    console.error(
      '[api] Anam owner env file is configured but no saved persona was loaded. Stock fallback is disabled; live Myra will answer 503.',
    );
  } else {
    console.info(
      `[api] Anam live avatar mode: ${
        anamConfig.persona.mode === 'persona'
          ? 'saved persona'
          : 'EPHEMERAL STOCK FALLBACK (not Mina/Dana)'
      }`,
    );
  }
}

const hasNuanceApiKey = e2eNoKey || hosted !== null ? false : config.hasApiKey;
if (!e2eNoKey && !anamConfig.hasApiKey) {
  console.warn('[api] No usable ANAM_API_KEY. Live Myra will answer 503 until configured.');
}
if (!hasNuanceApiKey) {
  console.warn('[api] No usable NUANCE_API_KEY. The historical avatar route will answer 503.');
}

// Durable live-Anam usage is a record only; it never gates a start.
let anamUsage: AnamUsageStore | null = null;
try {
  const anamPaths = loadPrivatePaths();
  anamUsage = createAnamUsageStore({
    databasePath: join(anamPaths.dataDir, 'anam-usage.sqlite'),
  });
} catch {
  console.error('[api] Anam usage ledger unavailable; the start will continue without a usage record.');
}

// The owner directive of 2026-12-13: no application-imposed usage limits. Any
// PSC_ANAM_TEMP_* / PSC_ANAM_DAILY_SECONDS / PSC_ANAM_MONTHLY_SECONDS values
// left in a start script are ignored; Anam's provider limits apply.
console.info('[api] App-side live-avatar usage limits are off; Anam provider limits apply.');

let authSettings: ReturnType<typeof loadAuthSettings>;
try {
  authSettings = loadAuthSettings();
} catch (error) {
  if (hosted !== null) {
    const category =
      error instanceof Error && /^hosted-session-secret-[a-z-]+$/.test(error.message)
        ? error.message
        : 'auth-configuration-unavailable';
    console.error(`[api] Hosted mode startup refused: ${category}.`);
    process.exit(1);
  }
  throw error;
}
// Google is off unless the required environment values are present and the
// callback is one of the approved loopback URIs (local) or exactly the public
// origin callback (hosted). Only a reason category is logged; no configured
// value is ever printed.
const googleOAuth = loadGoogleOAuthSettings(
  readGoogleOAuthEnvironment(),
  undefined,
  hosted === null ? {} : { hostedOrigin: hosted.publicOrigin },
);
const e2eRelaxedLimits = process.env.PSC_E2E_AUTH_RELAXED === '1';
const auth = createAuth({
  ...authSettings,
  listenPort: listenTarget.port,
  ...(accessPolicy === null ? {} : { accessPolicy }),
  ...(googleOAuth.enabled && googleOAuth.settings !== null
    ? {
        google: {
          settings: googleOAuth.settings,
          ...(hosted === null ? {} : { allowedEmails: hosted.allowedEmails }),
        },
      }
    : {}),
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
let demoDocumentStore: DemoDocumentStore | null = null;
let caseReviewStore: CaseReviewStore | null = null;
let privateRouter = createUnavailablePrivateRouter(auth);
let extractionRouter: ReturnType<typeof createExtractionRouter> | null = null;
let extractionScheduler: ExtractionDeadlineScheduler | null = null;
let extractionLock: ExtractionLockHandle | null = null;
let startupReconcileRetry: ReturnType<typeof setTimeout> | null = null;
let deletionLedger: ReturnType<typeof createDeletionLedger> | null = null;
let extractionPurgeBridge: Pick<ExtractionStore, 'purgeDocument' | 'purgeCase'> | null = null;
let extractionAbortRegistry: ExtractionAbortRegistry | null = null;
let extractionStoreRef: ExtractionStore | null = null;
let reviewStoreRef: ReturnType<typeof createExtractionReviewStore> | null = null;
let manualAssertionsRef: ReturnType<typeof createManualAssertionStore> | null = null;
const accountLifecycle = createAccountLifecycleStore(auth.accountStore.db);
const myraConsent = createMyraConsentStore(auth.accountStore.db);
const savedResourceStore = createSavedResourceStore(auth.accountStore.db);
const savedResourcesRouter = createSavedResourcesRouter({ auth, store: savedResourceStore });
// The catalog list only needs auth; opening needs the encrypted private store.
// The delegating store keeps the route mounted and fail-closed with a generic
// 503 if private storage could not initialize.
// Set once extraction is wired and switched on; until then no document is offered.
let demoDocumentsReadable = false;
const demoDocumentsRouter = createDemoDocumentsRouter({
  auth,
  available: () => demoDocumentsReadable,
  store: {
    open: (ownerId, document) => {
      if (demoDocumentStore === null) throw new PrivateStorageError('unavailable');
      return demoDocumentStore.open(ownerId, document);
    },
    listOpened: (ownerId) => demoDocumentStore?.listOpened(ownerId) ?? [],
    purgeOwner: (ownerId) => {
      demoDocumentStore?.purgeOwner(ownerId);
    },
  },
});
// The fictional Case Review pack is independent of extraction activation. It
// reuses the encrypted private store and fails closed with a generic 503 while
// that store is unavailable.
const caseReviewRouter = createCaseReviewRouter({
  auth,
  service: () => caseReviewStore,
});
// Progress is SQLite-only and is opened before private storage, so the same
// store (including plan-progress purge) exists on the normal and degraded
// startup paths. Account purge is wired to it after the private-storage block.
const progressStore = createProgressStore(auth.accountStore.db);
let employmentDraftStore: EmploymentDraftStore | null = null;
const accountActiveGuard: RequestHandler = (req, res, next) => {
  const ownerId = typeof req.user?.id === 'string' ? req.user.id : null;
  if (ownerId === null) {
    next();
    return;
  }
  try {
    if (accountLifecycle.get(ownerId).state === 'active') {
      next();
      return;
    }
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ error: 'unavailable' });
    return;
  }
  auth.rejectUnauthorized(req, res);
};
try {
  // CP-P7: the single-process lock is taken before any destructive private
  // reconciliation, and is a runtime lock file inside the managed data directory
  // (OD-9). SQLite's transactional row is the stale-recovery-safe lock mechanism.
  const extractionSettings = loadExtractionSettings();
  const privatePaths = loadPrivatePaths();
  try {
    const ledgerKey = loadOrCreateLedgerKey(privatePaths.keyDir, { allowCreate: true });
    deletionLedger = createDeletionLedger(auth.accountStore.db, ledgerKey);
  } catch {
    console.error('[api] Deletion ledger unavailable; deletion and recovery are disabled.');
  }
  extractionLock = acquireExtractionProcessLock(loadExtractionLockPath(privatePaths.dataDir));
  privateStore = initializePrivateStore({
    db: auth.accountStore.db,
    paths: privatePaths,
    // CP-P7: once the extraction schema exists, document/case deletion must
    // purge derived extraction data through the same store. The bridge is
    // assigned immediately after extraction store creation during startup.
    extractions: {
      purgeDocument: (input) => {
        if (extractionPurgeBridge === null) throw new Error('extraction-purge-unavailable');
        extractionPurgeBridge.purgeDocument(input);
      },
      purgeCase: (input) => {
        if (extractionPurgeBridge === null) throw new Error('extraction-purge-unavailable');
        extractionPurgeBridge.purgeCase(input);
      },
    },
  });
  demoDocumentStore = createDemoDocumentStore({
    db: auth.accountStore.db,
    privateStore: privateStore.store,
  });
  // Case Review uses the reviewed fictional pack and the same encrypted private
  // documents. Extracted inventory fields are read from the extraction store
  // when it becomes available; the pack itself never depends on extraction.
  caseReviewStore = createCaseReviewStore({
    db: auth.accountStore.db,
    keys: privateStore.keys,
    privateStore: privateStore.store,
    readExtraction: (input) => {
      const record = extractionStoreRef?.readLatest(input) ?? null;
      if (record === null) return null;
      return {
        status: record.status,
        outcome: record.outcome as unknown as {
          fields?: readonly {
            key: string;
            state: string;
            value?: string | null;
            source?: { page: number } | null;
          }[];
        },
      };
    },
  });
  privateRouter = createPrivateRouter({
    auth,
    store: privateStore.store,
    extractionLifecycle: {
      documentDeleted: (ownerId, caseId, documentId) => {
        extractionAbortRegistry?.abortDocument(ownerId, caseId, documentId);
      },
      caseDeleted: (ownerId, caseId) => {
        extractionAbortRegistry?.abortCase(ownerId, caseId);
        // A deleted private case must not leave Case Review corrections,
        // mappings or an approval behind.
        caseReviewStore?.purgeCase(ownerId, caseId);
      },
    },
  });
  // The draft store reuses the private master key and established AEAD envelope.
  // It is only available when private storage initialized successfully.
  employmentDraftStore = createEmploymentDraftStore({
    db: auth.accountStore.db,
    keys: privateStore.keys,
  });
  // CP-P7: extraction wiring is opt-in (flag default off), single-process, and
  // always reconciles/sweeps at startup even while the feature is inactive.
  migrateExtractionSchema(auth.accountStore.db);
  const extractionStore = createExtractionStore({
    db: auth.accountStore.db,
    keys: privateStore.keys,
    privateStore: privateStore.store,
  });
  extractionStoreRef = extractionStore;
  const reviewStore = createExtractionReviewStore({
    db: auth.accountStore.db,
    keys: privateStore.keys,
    privateStore: privateStore.store,
    extractionStore,
  });
  reviewStoreRef = reviewStore;
  const manualAssertions = createManualAssertionStore({
    db: auth.accountStore.db,
    keys: privateStore.keys,
    privateStore: privateStore.store,
  });
  manualAssertionsRef = manualAssertions;
  const registry = createExtractionAbortRegistry();
  extractionAbortRegistry = registry;
  let startupDegraded = false;
  const scheduler = createExtractionDeadlineScheduler({
    store: extractionStore,
    onFailure: () => {
      // Sanitized only: never log deadlines, document ids or content.
      console.error('[api] Extraction deadline maintenance degraded; retry scheduled.');
    },
  });
  const scheduleStartupRetry = (): void => {
    startupReconcileRetry = setTimeout(() => {
      startupReconcileRetry = null;
      try {
        extractionStore.reconcile();
        startupDegraded = false;
        scheduler.reschedule();
      } catch {
        // Sanitized: reconciliation failure is disclosed via capability/log only.
        console.error('[api] Extraction reconciliation retry degraded; rescheduled.');
        if (startupDegraded) scheduleStartupRetry();
      }
    }, 60_000);
  };
  try {
    extractionStore.reconcile();
  } catch {
    // Keep routing/scheduler alive in degraded mode and retry reconciliation
    // operationally; the failure is disclosed and new starts stay fail-closed.
    console.error('[api] Extraction startup reconciliation degraded; retry scheduled.');
    startupDegraded = true;
    scheduleStartupRetry();
  }
  scheduler.start();
  extractionScheduler = scheduler;
  extractionPurgeBridge = extractionStore;
  extractionRouter = createExtractionRouter({
    auth,
    store: privateStore.store,
    extractionStore,
    reviewStore,
    manualAssertions,
    engine: createExtractionEngine(),
    registry,
    enabled: extractionSettings.enabled,
    platform: process.platform,
    // Only the exact server-bundled fictional catalog plaintext is eligible.
    extractionAllowed: isDemoDocumentSha256,
    retentionDegraded: () => startupDegraded || scheduler.state().degraded,
    onInvalidationChanged: () => scheduler.reschedule(),
  });
  // Hosted mode offers the fixed fictional demo documents on a fresh boot even
  // though extraction itself stays fail-closed (disabled / platform-unsupported).
  demoDocumentsReadable = extractionSettings.enabled || hosted !== null;
} catch (error) {
  // Do not expose key/path/database details. Health/auth/Mira stay live;
  // private/extraction endpoints fail closed with 503.
  const code = error instanceof PrivateStorageError ? error.code : 'unavailable';
  if (privateStore === null) {
    console.error(`[api] Private storage unavailable (${code}); private routes will answer 503.`);
    extractionRouter = null;
  } else {
    // Private document reads/uploads remain, but extraction is degraded and
    // disclosed; deletion stays fail-closed without the purge bridge.
    console.error(`[api] Extraction unavailable (${code}); extraction routes are degraded.`);
    extractionRouter = createUnavailableExtractionRouter(auth);
  }
  extractionScheduler = null;
  extractionPurgeBridge = null;
  extractionAbortRegistry = null;
  if (startupReconcileRetry !== null) {
    clearTimeout(startupReconcileRetry);
    startupReconcileRetry = null;
  }
  // Keep the single-process lock while this live private store can still be
  // mutated. If private storage itself failed, release it immediately.
  if (privateStore === null) {
    try {
      extractionLock?.release();
    } catch {
      // Leave the lock file for stale-lock recovery on the next start.
    }
    extractionLock = null;
  }
}

/**
 * Progress activity is derived from stores the server already holds. A missing
 * or degraded store is simply unavailable to the facts (false), so the progress
 * routes keep serving explicit state instead of failing the read. Extraction
 * facts stay absent while extraction is disabled, because no new review can be
 * completed then.
 */
const progressActivity = createProgressActivityFacts({
  ...(demoDocumentStore === null ? {} : { demoDocuments: demoDocumentStore }),
  ...(demoDocumentsReadable && extractionStoreRef !== null && reviewStoreRef !== null
    ? { extractions: extractionStoreRef, reviews: reviewStoreRef }
    : {}),
  ...(employmentDraftStore === null ? {} : { drafts: employmentDraftStore }),
  resources: savedResourceStore,
  progress: progressStore,
});
const progressRouter = createProgressRouter({
  auth,
  store: progressStore,
  activity: progressActivity,
});

/**
 * Progress is always available (SQLite only). If private storage failed, the
 * draft router stays mounted after the same auth/Origin/CSRF checks but every
 * operation fails closed with 503; it never pretends a draft is absent.
 */
const unavailableDraftStore: EmploymentDraftStore = {
  read() {
    throw new Error('employment-draft-unavailable');
  },
  saveIfVersion() {
    throw new Error('employment-draft-unavailable');
  },
  approve() {
    throw new Error('employment-draft-unavailable');
  },
  withdrawApproval() {
    throw new Error('employment-draft-unavailable');
  },
  remove() {
    throw new Error('employment-draft-unavailable');
  },
  purgeOwner() {
    // No draft store was opened, so there are no rows this process can purge.
  },
};
const employmentDraftRouter = createEmploymentDraftRouter({
  auth,
  store: employmentDraftStore ?? unavailableDraftStore,
});
/**
 * Purge remains wired even if the draft store failed after private storage
 * opened, so account deletion cannot orphan an existing draft row.
 */
const employmentDraftPurge: Pick<EmploymentDraftStore, 'purgeOwner'> =
  employmentDraftStore ?? {
    purgeOwner(ownerId) {
      purgeDraftTables(auth.accountStore.db, ownerId);
    },
  };

// Browser tests may add fictional unsupported/conflicting fixtures, only in
// the isolated no-key E2E mode; the normal server always uses the base corpus.
const e2eLegalFixtures = e2eLegalFixturesEnabled(process.env);
const legalRepository = createLegalSourceRepository(':memory:');
legalRepository.seed(e2eLegalFixtures ? E2E_LEGAL_SOURCES : SYNTHETIC_LEGAL_SOURCES);
const legalService = new LegalRetrievalService({ repository: legalRepository });
const claimSupport = e2eLegalFixtures ? createE2EClaimSupportEvaluator() : createSyntheticClaimSupportEvaluator();
const legalRouter = createLegalRouter({
  auth,
  service: legalService,
  claimSupport,
});
// Authoritative official-source retrieval is a separate, clearly labelled path;
// it never reads the synthetic corpus and fails closed if the curated catalog
// is malformed.
assertAuthoritativeCatalog();
const officialLegalRouter = createAuthoritativeLegalRouter({
  auth,
  service: new AuthoritativeLegalService(),
});
const legalRouters = Router();
legalRouters.use(legalRouter);
legalRouters.use(officialLegalRouter);
const myraRouter =
  privateStore !== null && extractionStoreRef !== null && reviewStoreRef !== null
    ? createMyraRouter({
        auth,
        consent: myraConsent,
        readContext: createMyraContextReader({
          store: privateStore.store,
          extractionStore: extractionStoreRef,
          reviewStore: reviewStoreRef,
          ...(manualAssertionsRef === null ? {} : { manualAssertions: manualAssertionsRef }),
          documentAllowed: isDemoDocumentSha256,
        }),
        legal: createMyraLegalRetriever({ service: legalService, claimSupport }),
        conversation: createMockConversationProvider(),
      })
    : null;

const accountPurge =
  privateStore !== null
    ? createAccountPurge({
        privateStore: privateStore.store,
        ...(manualAssertionsRef === null ? {} : { manualAssertions: manualAssertionsRef }),
        savedResources: savedResourceStore,
        progress: progressStore,
        employmentDraft: employmentDraftPurge,
        demoDocuments: {
          purgeOwner: (ownerId) => {
            demoDocumentStore?.purgeOwner(ownerId);
          },
        },
        caseReview: {
          purgeOwner: (ownerId) => {
            caseReviewStore?.purgeOwner(ownerId);
          },
        },
        accounts: auth.accountStore,
        cleanupOperationalRows: (ownerId) => {
          auth.accountStore.db
            .prepare('DELETE FROM private_extraction_rate_windows WHERE owner_id = ?')
            .run(ownerId);
          auth.accountStore.db
            .prepare('DELETE FROM private_extraction_reservations WHERE owner_id = ?')
            .run(ownerId);
        },
      })
    : null;
const accountDeletion =
  privateStore !== null && accountPurge !== null && deletionLedger !== null
    ? createAccountDeletionService({
        beginDeletion: (input) => accountLifecycle.beginDeletion(input),
        markDeleted: (ownerId) => accountLifecycle.markDeleted(ownerId),
        disableAccount: (ownerId) => {
          if (!auth.accountStore.disable(ownerId)) throw new Error('account-disable-failed');
        },
        markRevocationComplete: (ownerId) => {
          if (accountLifecycle.markRevocationComplete(ownerId) === null) throw new Error('revocation-marker-failed');
        },
        destroyAllSessions: (ownerId) => auth.sessionStore.destroyAllForUser(ownerId),
        revokeMyraPermission: (ownerId) => myraConsent.revoke(ownerId),
        cancelPendingOperations: (ownerId) => {
          for (const item of privateStore.store.listCases(ownerId)) {
            extractionAbortRegistry?.abortCase(ownerId, item.id);
          }
        },
        purgeAccountData: (ownerId) => {
          if (accountPurge === null) throw new Error('account-purge-unavailable');
          accountPurge.purgeOwnerData(ownerId);
        },
        recordLedger: (ownerId, event) => deletionLedger!.record(ownerId, event),
      })
    : null;
const accountRouter = accountDeletion === null
  ? null
  : createAccountRouter({
      auth,
      deletion: accountDeletion,
      findAccount: (ownerId) => {
        const account = auth.accountStore.findById(ownerId);
        return account === null ? null : {
          id: account.id,
          passwordHash: account.passwordHash,
          passwordSet: account.passwordSet,
          disabledAt: account.disabledAt,
        };
      },
    });

const recoveryExpiry =
  privateStore !== null && accountPurge !== null && deletionLedger !== null
    ? createRecoveryExpiryService({
        listPurgeWork: (at, limit) => accountLifecycle.listPurgeWork(at, limit),
        beginExpiredPurge: (ownerId, at) => accountLifecycle.beginExpiredPurge(ownerId, at),
        revokeAccess: (ownerId) => {
          auth.sessionStore.destroyAllForUser(ownerId);
          myraConsent.revoke(ownerId);
          for (const item of privateStore.store.listCases(ownerId)) {
            extractionAbortRegistry?.abortCase(ownerId, item.id);
          }
        },
        purgeAccountData: (ownerId) => accountPurge.purgeOwnerData(ownerId),
        markDeleted: (ownerId) => accountLifecycle.markDeleted(ownerId),
        recordPurgeAttempt: (ownerId, at) => accountLifecycle.recordPurgeAttempt(ownerId, at),
        recordLedger: (ownerId, event) => deletionLedger!.record(ownerId, event),
      })
    : null;

const app = createApp({
  ...(accessPolicy === null ? {} : { accessPolicy, webRoot: hosted?.webRoot ?? null }),
  listenPort: listenTarget.port,
  hasApiKey: hasNuanceApiKey,
  readApiKey: () => (hosted !== null || e2eNoKey ? null : readApiKey()),
  fetchImpl: globalThis.fetch,
  // Token-start ownership must outlive the issued session token's validity.
  // Anam tokens are valid for up to 300 seconds, so keep the one-attempt slot
  // at least that long instead of the previous 60-second deadline.
  // A 3-second cooldown after a confirmed stop prevents a double-click restart.
  registry: new AttemptRegistry({ clock: { now: () => Date.now() }, tokenTtlMs: 300_000, restartCooldownMs: 3_000 }),
  clock: { now: () => Date.now() },
  anam: {
    available: anamService.available,
    // A live conversation is for a signed-in account only.
    requireSignIn: true,
    ...(hosted === null
      ? {}
      : {
          isAccountAllowed: (user: Express.User) =>
            isEmailAllowed(user.email, hosted.allowedEmails),
        }),
    providerSessionSeconds: anamService.providerSessionSeconds,
    mint: (endUserId) => anamService.mint(endUserId),
  },
  ...(anamUsage === null ? {} : { anamUsage }),
  auth,
  privateDocuments: { router: privateRouter },
  ...(extractionRouter === null ? {} : { extraction: { router: extractionRouter } }),
  legalRetrieval: { router: legalRouters },
  ...(myraRouter === null ? {} : { myraGuidance: { router: myraRouter } }),
  savedResources: { router: savedResourcesRouter },
  demoDocuments: { router: demoDocumentsRouter },
  caseReview: { router: caseReviewRouter },
  progress: { router: progressRouter },
  employmentDraft: { router: employmentDraftRouter },
  accountLifecycle: {
    activeGuard: accountActiveGuard,
    ...(accountRouter === null ? {} : { router: accountRouter }),
  },
  privateReady: () => privateStore !== null,
});

const server = createServer(app).listen(listenTarget.port, listenTarget.host, () => {
  console.log(`[api] listening on http://${listenTarget.host}:${listenTarget.port}`);
  if (hosted !== null) {
    console.log('[api] hosted mode enabled (public origin configured).');
  } else {
    console.log(`[api] allowed origins: ${LOCAL_ORIGINS.join(', ')}`);
  }
});
let recoveryExpiryTimer: NodeJS.Timeout | null = null;
if (recoveryExpiry !== null) {
  const sweep = (): void => {
    try {
      const result = recoveryExpiry.run(Date.now(), 50);
      if (result.discoveryFailed || result.failed > 0) {
        console.error(`[api] Account lifecycle cleanup degraded: ${result.failed} account(s) pending retry.`);
      }
    } catch {
      console.error('[api] Account lifecycle cleanup unavailable; retry scheduled.');
    }
  };
  sweep();
  recoveryExpiryTimer = setInterval(sweep, 60_000);
  recoveryExpiryTimer.unref();
}

function shutdown(): void {
  if (recoveryExpiryTimer !== null) {
    clearInterval(recoveryExpiryTimer);
    recoveryExpiryTimer = null;
  }
  if (startupReconcileRetry !== null) {
    clearTimeout(startupReconcileRetry);
    startupReconcileRetry = null;
  }
  try {
    extractionScheduler?.stop();
  } catch {
    // Shutdown must continue even if a timer cleanup fails.
  }
  // Destructive private reconciliation happens while the single-process lock is
  // still held; release only after private storage is quiescent.
  try {
    privateStore?.store.reconcile();
  } catch (error) {
    // Reconciliation can fail closed when managed storage is unavailable.
    // Report a sanitized code, but still close the database and HTTP server.
    const code = error instanceof PrivateStorageError ? error.code : 'unavailable';
    console.error(`[api] Shutdown storage cleanup unavailable (${code}); closing remaining resources.`);
  }
  try {
    extractionLock?.release();
  } catch {
    // Lock release failure must not prevent closing the server.
  }
  extractionLock = null;
  try {
    anamUsage?.close();
  } catch {
    // Shutdown must continue even if the ledger cannot be closed.
  }
  anamUsage = null;
  auth.close();
  server.close(() => {
    process.exit(0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
