import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { assertE2EIsolation } from '../testIsolation';
import { isHostedMode, resolveHostedDataDir } from '../security/hostedConfig';
import type Database from 'better-sqlite3';
import { loadPrivateKeys, type PrivateKeys } from './crypto';
import { createPrivateStore, PrivateStorageError, type PrivateExtractionPurge, type PrivateStore } from './privateStore';

const PROJECT_ROOT = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));

export interface PrivatePaths {
  dataDir: string;
  keyDir: string;
}

export interface ExtractionSettings {
  enabled: boolean;
}

/** CP-P7: extraction is opt-in and disabled in committed production configuration. */
export function loadExtractionSettings(env = process.env): ExtractionSettings {
  return { enabled: env['PSC_EXTRACTION_ENABLED'] === '1' };
}

/** CP-P7/OD-9: single-process lock file inside the managed data directory. */
export function loadExtractionLockPath(dataDir: string): string {
  return join(dataDir, 'extraction.lock.sqlite');
}

export class ExtractionStorageError extends Error {
  constructor(public readonly code: string) {
    super(`extraction-storage-${code}`);
    this.name = 'ExtractionStorageError';
  }
}

export function loadPrivatePaths(root = PROJECT_ROOT, env = process.env): PrivatePaths {
  if (
    (env['PSC_E2E_NO_KEY'] === '1' || env['PSC_E2E_AUTH_RELAXED'] === '1') &&
    !env['PSC_RUNTIME_DIR']
  ) {
    throw new Error('E2E mode requires PSC_RUNTIME_DIR');
  }
  assertE2EIsolation(root, env);
  if (isHostedMode(env)) {
    const hostedDataDir = resolveHostedDataDir(env);
    return {
      dataDir: join(hostedDataDir, 'private'),
      keyDir: join(hostedDataDir, 'keys'),
    };
  }
  const runtimeRoot = env['PSC_RUNTIME_DIR']
    ? resolve(env['PSC_RUNTIME_DIR'])
    : join(root, 'runtime');
  return {
    dataDir: env['PSC_PRIVATE_DATA_DIR'] ?? join(runtimeRoot, 'private'),
    keyDir: env['PSC_PRIVATE_KEY_DIR'] ?? join(runtimeRoot, 'keys'),
  };
}

function tableExists(db: Database.Database, name: string): boolean {
  return (
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !==
    undefined
  );
}

function hasManagedFiles(dir: string): boolean {
  if (!existsSync(dir)) return false;
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (hasManagedFiles(path)) return true;
    } else {
      return true;
    }
  }
  return false;
}

export function storeHasPrivateData(db: Database.Database, dataDir: string): boolean {
  if (tableExists(db, 'private_cases')) {
    const cases = db.prepare('SELECT COUNT(*) AS n FROM private_cases').get() as { n: number };
    if (cases.n > 0) return true;
  }
  if (tableExists(db, 'private_documents')) {
    const docs = db.prepare('SELECT COUNT(*) AS n FROM private_documents').get() as { n: number };
    if (docs.n > 0) return true;
  }
  if (tableExists(db, 'private_key_check')) {
    const check = db.prepare('SELECT COUNT(*) AS n FROM private_key_check').get() as { n: number };
    if (check.n > 0) return true;
  }
  return hasManagedFiles(join(dataDir, 'blobs'));
}

export function initializePrivateStore(options: {
  db: Database.Database;
  paths: PrivatePaths;
  now?: () => number;
  /** CP-P7: required once the extraction schema exists so deletion can purge derived data. */
  extractions?: PrivateExtractionPurge;
}): { store: PrivateStore; keys: PrivateKeys } {
  const hasData = storeHasPrivateData(options.db, options.paths.dataDir);
  let keys: ReturnType<typeof loadPrivateKeys>;
  try {
    keys = loadPrivateKeys(options.paths.keyDir, { allowCreate: !hasData });
  } catch {
    throw new PrivateStorageError('key');
  }
  const store = createPrivateStore({
    db: options.db,
    keys,
    dataDir: options.paths.dataDir,
    now: options.now,
    ...(options.extractions === undefined ? {} : { extractions: options.extractions }),
  });
  store.reconcile();
  return { store, keys };
}
