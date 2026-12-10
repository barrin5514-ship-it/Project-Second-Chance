/** CR-14: an empty column must not read as though the app searched a file and failed. */
import { describe, expect, it } from 'vitest';

import { CASE_REVIEW_COPY } from './caseReviewCopy';

describe('an empty case number or court', () => {
  it('is shown as not recorded, in both languages', () => {
    expect(CASE_REVIEW_COPY.en.notRead).toBe('Not recorded');
    expect(CASE_REVIEW_COPY.es.notRead).toBe('No registrado');
  });
});
