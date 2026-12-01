// CP-P7 real-engine integration on Windows (contract §19.11/CP-P7).
// Synthetically generated PDF only; no provider, network, real records or owner runtime.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createExtractionEngine } from './extractionEngine';
import { helveticaDoc } from './testFixtures/extractionFixtures';

describe('CP-P7 production extraction engine integration', () => {
  it.runIf(process.platform === 'win32')(
    'extracts a synthetic PDF with the production engine and returns ready fields',
    async () => {
      const bytes = await helveticaDoc([
        ['Synthetic pre-adverse action notice'],
        ['Date: 2026-06-01'],
        ['Synthetic organization: Example Fictional Services'],
      ]);
      const documentSha256 = createHash('sha256').update(bytes).digest('hex');
      const outcome = await createExtractionEngine().extractDocument({
        bytes,
        documentSha256,
      });
      expect(outcome.status).toBe('ready');
      if (outcome.status !== 'ready') throw new Error('synthetic fixture must be ready');
      expect(outcome.pageCount as number).toBeGreaterThanOrEqual(1);
      const fields = outcome.fields as Array<{ state: string; source?: { page?: number } }>;
      expect(fields.length).toBeGreaterThan(0);
      const extracted = fields.filter((field) => field.state === 'extracted');
      expect(extracted.length).toBeGreaterThan(0);
      expect(extracted.every((field) => (field.source?.page ?? 0) >= 1)).toBe(true);
    },
    60_000,
  );
});
