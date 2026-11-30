// STUB (RED)
import type { ChildProcess } from 'node:child_process';
import type { ChildOutcome } from './extractionCore.mjs';
import type { SpawnContainedResult } from './extractionContainment';

export type EngineFailure = { status: 'failed'; kind: string; reason: string };
export type EngineOutcome = Exclude<ChildOutcome, { status: 'failed' }> | EngineFailure;
export type ExtractInput = { bytes: Buffer; documentSha256: string; signal?: AbortSignal };
export type SpawnFn = (opts: { nodePath: string; childScript: string }) => SpawnContainedResult | { ok: true; proc: ChildProcess };

export type TestEngineOptions = { spawn?: SpawnFn; childScript?: string; platform?: string; wallTimeoutMs?: number; terminationGraceMs?: number };
export type EngineInstance = {
  extractDocument(input: ExtractInput): Promise<EngineOutcome>;
  state(): { degraded: boolean; inFlight: boolean; settleCalls: number; lateEvents: number };
};

function createEngine(_opts: TestEngineOptions): EngineInstance {
  return {
    extractDocument: async () => ({ status: 'failed', kind: 'unavailable', reason: 'degraded' }),
    state: () => ({ degraded: false, inFlight: false, settleCalls: 0, lateEvents: 0 }),
  };
}

const defaultEngine = createEngine({});
export const extractDocument = (input: ExtractInput) => defaultEngine.extractDocument(input);
export const createExtractionEngineForTest = (opts: TestEngineOptions = {}) => createEngine(opts);
