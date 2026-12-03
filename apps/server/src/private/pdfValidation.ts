import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

export const PDF_VALIDATION_TIMEOUT_MS = 3_000;
export const PDF_WORKER_TERMINATION_GRACE_MS = 250;
export const PDF_WORKER_MEMORY_MB = 64;
/** Bound on simultaneously tracked parser workers so a stuck worker cannot cause unbounded replacements. */
export const PDF_MAX_ACTIVE_WORKERS = 4;

const activeWorkers = new Set<Worker>();

/** Diagnostics only: number of parser workers that have not acknowledged cleanup. */
export function activePdfWorkerCount(): number {
  return activeWorkers.size;
}

export class PdfValidationError extends Error {
  constructor(readonly reason: 'invalid' | 'timeout' | 'unavailable') {
    super(reason === 'timeout' ? 'pdf-validation-timeout' : 'invalid-upload');
    this.name = 'PdfValidationError';
  }
}

export interface PdfValidationResult {
  pages: number;
}

/** Parse a PDF in a memory-capped worker with a hard wall-clock deadline. */
export async function validatePdfInWorker(
  buffer: Buffer,
  options: { timeoutMs?: number } = {},
): Promise<PdfValidationResult> {
  const timeoutMs = options.timeoutMs ?? PDF_VALIDATION_TIMEOUT_MS;
  const workerPath = new URL('./pdfValidationWorker.mjs', import.meta.url);

  return new Promise<PdfValidationResult>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (activeWorkers.size >= PDF_MAX_ACTIVE_WORKERS) {
      reject(new PdfValidationError('unavailable'));
      return;
    }
    const worker = new Worker(fileURLToPath(workerPath), {
      workerData: { bytes: new Uint8Array(buffer) },
      resourceLimits: {
        maxOldGenerationSizeMb: PDF_WORKER_MEMORY_MB,
        maxYoungGenerationSizeMb: 16,
        codeRangeSizeMb: 16,
      },
    });
    activeWorkers.add(worker);
    worker.once('exit', () => activeWorkers.delete(worker));

    const finish = (error: PdfValidationError | null, result?: PdfValidationResult): void => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      // Termination is bounded. A worker stuck in synchronous native parsing
      // must not keep this Promise (and the test/upload slot) unsettled forever.
      void boundedTerminate(worker, PDF_WORKER_TERMINATION_GRACE_MS).then(() => {
        if (error !== null) reject(error);
        else if (result !== undefined) resolve(result);
        else reject(new PdfValidationError('unavailable'));
      });
    };

    timer = setTimeout(() => finish(new PdfValidationError('timeout')), timeoutMs);
    worker.once('message', (value: unknown) => {
      if (
        typeof value === 'object' &&
        value !== null &&
        (value as { ok?: unknown }).ok === true &&
        typeof (value as { pages?: unknown }).pages === 'number'
      ) {
        finish(null, { pages: (value as { pages: number }).pages });
        return;
      }
      finish(new PdfValidationError('invalid'));
    });
    worker.once('error', () => finish(new PdfValidationError('invalid')));
    worker.once('exit', () => {
      if (!settled) finish(new PdfValidationError('invalid'));
    });
  });
}

/** Bounds worker termination so a native/synchronous parser hang cannot block forever. */
export async function boundedTerminate(
  worker: { terminate(): Promise<number>; unref(): void },
  graceMs: number,
): Promise<'terminated' | 'bounded' | 'failed'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const bounded = new Promise<'bounded'>((resolveBounded) => {
    timer = setTimeout(() => {
      worker.unref();
      resolveBounded('bounded');
    }, graceMs);
    timer.unref?.();
  });
  try {
    return await Promise.race([
      worker.terminate().then(() => 'terminated' as const).catch(() => {
        worker.unref();
        return 'failed' as const;
      }),
      bounded,
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
