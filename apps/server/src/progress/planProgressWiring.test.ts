import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('plan progress startup wiring', () => {
  it('opens plan progress outside the private-storage block so account purge works when startup is degraded', () => {
    const main = readFileSync('apps/server/src/main.ts', 'utf8');
    const progressStore = main.indexOf('const progressStore = createProgressStore');
    const privateStartup = main.indexOf('// CP-P7: the single-process lock');

    expect(progressStore).toBeGreaterThan(0);
    expect(privateStartup).toBeGreaterThan(progressStore);
    expect(main).toContain('progress: progressStore,');
  });
});
