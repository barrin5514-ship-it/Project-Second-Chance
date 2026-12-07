import { describe, expect, it } from 'vitest';
import { createMyraContextReader } from './myraContext';

const OWNER = 'usr_myra_context';
const CASE = 'case_AAAAAAAAAAAAAAAAAAAAAA';
const DOC = 'doc_BBBBBBBBBBBBBBBBBBBBBB';

function build(options: {
  reviews?: Record<string, { action: 'confirm' | 'correct' | 'revert' | 'mark-unknown'; value: string | null }>;
  documentAllowed?: (sha256: string) => boolean;
} = {}) {
  return createMyraContextReader({
    store: {
      getCase: (ownerId: string, caseId: string) =>
        ownerId === OWNER && caseId === CASE ? { id: CASE, ownerId: OWNER, status: 'ready' } : null,
      listDocuments: () =>
        [
          { id: DOC, caseId: CASE, ownerId: OWNER, status: 'ready', createdAt: 1 },
          { id: 'doc_deleted', caseId: CASE, ownerId: OWNER, status: 'deleted', createdAt: 2 },
        ] as never[],
    } as never,
    extractionStore: {
      readLatest: () => ({
        id: 'ext_CCCCCCCCCCCCCCCCCCCCCC',
        status: 'ready',
        outcome: {
          status: 'ready',
          fields: [
            {
              id: 'f-1-0-10-organization-name',
              key: 'organization-name',
              state: 'extracted',
              value: 'Example Widgets Co. (fictional)',
              source: { page: 1, start: 0, end: 10 },
            },
            {
              id: 'f-1-10-20-court-name',
              key: 'court-name',
              state: 'extracted',
              value: 'Example County Court',
              source: { page: 1, start: 10, end: 20 },
            },
            {
              id: 'u-case-number',
              key: 'case-number',
              state: 'unknown',
              value: null,
              source: null,
            },
          ],
        },
      }) as never,
    } as never,
    reviewStore: {
      readAll: () => ({
        latest: new Map(
          Object.entries(
            options.reviews ?? {
              'f-1-0-10-organization-name': { action: 'confirm', value: 'Example Widgets Co. (fictional)' },
              'f-1-10-20-court-name': { action: 'correct', value: 'Corrected Fictional Court' },
            },
          ),
        ),
      }) as never,
    } as never,
    // This unit test exercises review assembly, not the catalog hash gate.
    documentAllowed: options.documentAllowed ?? (() => true),
    manualAssertions: {
      listConfirmed: () => [
        {
          id: 'man_DDDDDDDDDDDDDDDDDDDDDD',
          fieldId: 'document-type',
          page: 2,
          value: 'Typed manually',
          confirmationState: 'confirmed',
          revision: 1,
          dataVersion: 1,
          source: 'manual_assertion',
          notIndependentlyVerified: true,
        },
      ],
    } as never,
  });
}

describe('Myra confirmed-context reader', () => {
  it('returns only confirmed/corrected fields and confirmed manual assertions', () => {
    const read = build();
    const context = read(OWNER, CASE);
    expect(context?.entries).toHaveLength(3);
    expect(context?.entries[0]).toMatchObject({
      key: 'organization-name',
      basis: 'user-confirmed',
      page: 1,
      source: 'document',
    });
    expect(context?.entries[1]).toMatchObject({
      key: 'court-name',
      basis: 'user-corrected',
      page: null,
      value: 'Corrected Fictional Court',
    });
    expect(context?.entries[2]).toMatchObject({
      key: 'document-type',
      basis: 'manual-assertion',
      source: 'manual_assertion',
      notIndependentlyVerified: true,
    });
  });

  it('does not return unreviewed/reverted/unknown or foreign/deleted documents', () => {
    const read = build({
      reviews: {
        'f-1-0-10-organization-name': { action: 'revert', value: null },
        'f-1-10-20-court-name': { action: 'mark-unknown', value: null },
      },
    });
    const context = read(OWNER, CASE);
    expect(context?.entries).toHaveLength(1);
    expect(context?.entries[0]?.basis).toBe('manual-assertion');
    expect(read('usr_other', CASE)).toBeNull();
    expect(read(OWNER, 'case_ZZZZZZZZZZZZZZZZZZZZZZ')).toBeNull();
  });

  it('omits documents that are not eligible for extraction, even if legacy extraction rows exist', () => {
    const read = build({ documentAllowed: () => false });
    expect(read(OWNER, CASE)).toEqual({ caseId: CASE, entries: [], truncated: false });
  });

  it('fails closed when the eligibility gate throws', () => {
    const read = build({
      documentAllowed: () => {
        throw new Error('gate unavailable');
      },
    });
    expect(read(OWNER, CASE)).toEqual({ caseId: CASE, entries: [], truncated: false });
  });
});
