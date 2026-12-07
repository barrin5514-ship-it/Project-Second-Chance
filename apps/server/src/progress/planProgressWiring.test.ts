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

  it('wires activity facts from the existing stores after private storage opens', () => {
    const main = readFileSync('apps/server/src/main.ts', 'utf8');
    const privateBlockEnd = main.indexOf('const progressActivity = createProgressActivityFacts');
    const activity = main.indexOf('createProgressActivityFacts({');
    const router = main.indexOf('const progressRouter = createProgressRouter({');

    expect(privateBlockEnd).toBeGreaterThan(main.indexOf('// CP-P7: the single-process lock'));
    expect(activity).toBeGreaterThan(0);
    expect(main).toContain('demoDocuments: demoDocumentStore');
    expect(main).toContain('extractions: extractionStoreRef, reviews: reviewStoreRef');
    expect(main).toContain('drafts: employmentDraftStore');
    expect(main).toContain('resources: savedResourceStore,');
    expect(main).toContain('progress: progressStore,');
    expect(router).toBeGreaterThan(activity);
    expect(main).toContain('activity: progressActivity,');
  });
});
