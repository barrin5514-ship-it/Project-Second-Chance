import { describe, expect, it, vi } from 'vitest';
import { boundedTerminate } from './pdfValidation';

describe('bounded PDF worker termination', () => {
  it('returns bounded rather than hanging when terminate never resolves', async () => {
    const worker = { terminate: vi.fn(() => new Promise<number>(() => {})), unref: vi.fn() };
    const started = Date.now();
    await expect(boundedTerminate(worker, 50)).resolves.toBe('bounded');
    expect(Date.now() - started).toBeLessThan(1000);
    expect(worker.unref).toHaveBeenCalled();
  });

  it('returns terminated when the worker acknowledges termination', async () => {
    const worker = { terminate: vi.fn(async () => 0), unref: vi.fn() };
    await expect(boundedTerminate(worker, 100)).resolves.toBe('terminated');
  });

  it('returns failed when termination rejects and unrefs the worker', async () => {
    const worker = { terminate: vi.fn(async () => { throw new Error('terminate failed'); }), unref: vi.fn() };
    await expect(boundedTerminate(worker, 100)).resolves.toBe('failed');
    expect(worker.unref).toHaveBeenCalled();
  });
});
