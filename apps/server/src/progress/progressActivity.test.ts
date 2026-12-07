import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createEmploymentDraftStore, type EmploymentDraftStore } from '../drafts/employmentDraftStore';
import { loadPrivateKeys } from '../private/crypto';
import type { StoredExtraction } from '../private/extractionStore';
import type { ReviewAction } from '../private/extractionReviewStore';
import {
  createProgressActivityFacts,
  type OpenedDemoDocument,
  type ProgressActivityDependencies,
  type ProgressActivityFacts,
} from './progressActivity';

const OWNER = 'usr_a';
const OTHER = 'usr_b';
const CASE = `case_${'a'.repeat(22)}`;
const DOC = `doc_${'a'.repeat(22)}`;
const COURT_DOC = `doc_${'b'.repeat(22)}`;

const EMPLOYMENT_ROW: OpenedDemoDocument = {
  demoId: 'demo-pre-adverse-notice',
  caseId: CASE,
  documentId: DOC,
};

const COURT_ROW: OpenedDemoDocument = {
  demoId: 'demo-court-hearing-notice',
  caseId: CASE,
  documentId: COURT_DOC,
};

function facts(overrides: Partial<ProgressActivityDependencies> = {}): ProgressActivityFacts {
  return createProgressActivityFacts(overrides);
}

function storedExtraction(overrides: Partial<StoredExtraction> = {}): StoredExtraction {
  return {
    id: 'ext_1',
    ownerId: OWNER,
    caseId: CASE,
    documentId: DOC,
    extractorVersion: 'test-extractor',
    status: 'ready',
    retryable: false,
    dataVersion: 1,
    outcome: {
      status: 'ready',
      completeness: 'complete',
      extractorVersion: 'test-extractor',
      documentSha256: 'a'.repeat(64),
      pageCount: 1,
      pages: [],
      fields: [
        {
          id: 'f-1-0-5-document-type',
          key: 'document-type',
          state: 'extracted',
          value: 'notice',
          transform: null,
          source: { page: 1, start: 0, end: 5, excerpt: 'notice' },
        },
        {
          id: 'u-case-number',
          key: 'case-number',
          state: 'unknown',
          value: null,
          transform: null,
          source: null,
          unknownReason: 'not-found',
        },
      ],
      warnings: [],
      limits: {} as never,
    } as StoredExtraction['outcome'],
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

function reviewReader(actions: Record<string, ReviewAction>) {
  return {
    readAll: () => ({
      latest: new Map(
        Object.entries(actions).map(([fieldId, action]) => [
          fieldId,
          {
            action,
            value: null,
            revision: 2,
            reviewedAt: 1,
            original: {
              state: 'extracted' as const,
              unknownReason: null,
              source: { page: 1, start: 0, end: 5 },
            },
            previousRevision: null,
          },
        ]),
      ),
      counts: new Map(),
    }),
  };
}

const openDocuments = (rows: OpenedDemoDocument[]) => ({
  listOpened: (ownerId: string) => (ownerId === OWNER ? rows : []),
});

describe('progress activity facts — opened demonstrations', () => {
  it('reports documentOpened only for the signed-in account having an opened demonstration', () => {
    const activity = facts({ demoDocuments: openDocuments([EMPLOYMENT_ROW]) });

    expect(activity.documentOpened(OWNER)).toBe(true);
    expect(activity.documentOpened(OTHER)).toBe(false);
  });

  it('fails closed when the demonstration-document store is missing or throws', () => {
    expect(facts().documentOpened(OWNER)).toBe(false);
    expect(
      facts({
        demoDocuments: {
          listOpened() {
            throw new Error('store-down');
          },
        },
      }).documentOpened(OWNER),
    ).toBe(false);
  });

  it('reports an opened employment document only for this account and the catalog employment kind', () => {
    const employment = facts({ demoDocuments: openDocuments([EMPLOYMENT_ROW]) });
    const court = facts({ demoDocuments: openDocuments([COURT_ROW]) });
    const unknownCatalog = facts({
      demoDocuments: openDocuments([{ ...EMPLOYMENT_ROW, demoId: 'invented-demo' }]),
    });

    expect(employment.openedEmploymentDocument(OWNER, DOC)).toBe(true);
    expect(employment.openedEmploymentDocument(OTHER, DOC)).toBe(false);
    expect(employment.openedEmploymentDocument(OWNER, COURT_DOC)).toBe(false);
    expect(court.openedEmploymentDocument(OWNER, COURT_DOC)).toBe(false);
    expect(unknownCatalog.openedEmploymentDocument(OWNER, DOC)).toBe(false);
    expect(
      facts({
        demoDocuments: {
          listOpened() {
            throw new Error('store-down');
          },
        },
      }).openedEmploymentDocument(OWNER, DOC),
    ).toBe(false);
  });
});

describe('progress activity facts — review completion', () => {
  function reviewFacts(
    actions: Record<string, ReviewAction>,
    overrides: Partial<ProgressActivityDependencies> = {},
  ): ProgressActivityFacts {
    return facts({
      demoDocuments: openDocuments([EMPLOYMENT_ROW]),
      extractions: { readLatest: () => storedExtraction() },
      reviews: reviewReader(actions),
      ...overrides,
    });
  }

  it('is true only when every found detail was confirmed or corrected by this account', () => {
    expect(
      reviewFacts({ 'f-1-0-5-document-type': 'confirm' }).reviewComplete(OWNER, DOC),
    ).toBe(true);
    expect(
      reviewFacts({ 'f-1-0-5-document-type': 'correct' }).reviewComplete(OWNER, DOC),
    ).toBe(true);
    // An unknown field is not a found detail, so it does not block completion.
    expect(
      reviewFacts({ 'f-1-0-5-document-type': 'confirm', 'u-case-number': 'confirm' }).reviewComplete(
        OWNER,
        DOC,
      ),
    ).toBe(true);
  });

  it('is false when a found detail is unreviewed, reverted or marked unknown', () => {
    expect(reviewFacts({}).reviewComplete(OWNER, DOC)).toBe(false);
    expect(
      reviewFacts({ 'f-1-0-5-document-type': 'revert' }).reviewComplete(OWNER, DOC),
    ).toBe(false);
    expect(
      reviewFacts({ 'f-1-0-5-document-type': 'mark-unknown' }).reviewComplete(OWNER, DOC),
    ).toBe(false);
  });

  it('is false when the latest extraction is not ready or found no detail', () => {
    expect(
      reviewFacts(
        { 'f-1-0-5-document-type': 'confirm' },
        { extractions: { readLatest: () => storedExtraction({ status: 'failed' }) } },
      ).reviewComplete(OWNER, DOC),
    ).toBe(false);

    const outcome = storedExtraction().outcome as { fields: Array<{ state: string }> };
    const noFound: StoredExtraction = storedExtraction({
      outcome: {
        ...(storedExtraction().outcome as object),
        fields: outcome.fields.map((field) =>
          field.state === 'extracted' ? { ...field, state: 'unknown' } : field,
        ),
      } as StoredExtraction['outcome'],
    });
    expect(
      reviewFacts(
        { 'f-1-0-5-document-type': 'confirm' },
        { extractions: { readLatest: () => noFound } },
      ).reviewComplete(OWNER, DOC),
    ).toBe(false);
  });

  it('is false for another account document id, an unknown catalog id or a missing review history', () => {
    const activity = reviewFacts({ 'f-1-0-5-document-type': 'confirm' });
    expect(activity.reviewComplete(OTHER, DOC)).toBe(false);

    expect(
      facts({
        demoDocuments: openDocuments([{ ...EMPLOYMENT_ROW, demoId: 'invented-demo' }]),
        extractions: { readLatest: () => storedExtraction() },
        reviews: reviewReader({ 'f-1-0-5-document-type': 'confirm' }),
      }).reviewComplete(OWNER, DOC),
    ).toBe(false);

    expect(
      reviewFacts(
        { 'f-1-0-5-document-type': 'confirm' },
        { reviews: { readAll: () => null } },
      ).reviewComplete(OWNER, DOC),
    ).toBe(false);
  });

  it('fails closed when the extraction or review store is missing or throws', () => {
    const openOnly = facts({ demoDocuments: openDocuments([EMPLOYMENT_ROW]) });
    expect(openOnly.reviewComplete(OWNER, DOC)).toBe(false);

    expect(
      reviewFacts(
        { 'f-1-0-5-document-type': 'confirm' },
        {
          extractions: {
            readLatest() {
              throw new Error('extraction-down');
            },
          },
        },
      ).reviewComplete(OWNER, DOC),
    ).toBe(false);

    expect(
      reviewFacts(
        { 'f-1-0-5-document-type': 'confirm' },
        {
          reviews: {
            readAll() {
              throw new Error('review-down');
            },
          },
        },
      ).reviewComplete(OWNER, DOC),
    ).toBe(false);
  });

  it('reports review completion for any of the account’s opened documents', () => {
    const both = facts({
      demoDocuments: openDocuments([EMPLOYMENT_ROW, COURT_ROW]),
      extractions: {
        readLatest: ({ documentId }) =>
          documentId === COURT_DOC
            ? storedExtraction({ documentId: COURT_DOC })
            : storedExtraction(),
      },
      reviews: reviewReader({ 'f-1-0-5-document-type': 'confirm' }),
    });

    expect(both.reviewCompleteAnyOpened(OWNER)).toBe(true);
    expect(both.reviewCompleteAnyOpened(OTHER)).toBe(false);
    expect(
      facts({
        demoDocuments: openDocuments([EMPLOYMENT_ROW]),
        extractions: { readLatest: () => storedExtraction() },
        reviews: reviewReader({}),
      }).reviewCompleteAnyOpened(OWNER),
    ).toBe(false);
  });
});

describe('progress activity facts — draft approval', () => {
  const open: Array<{ db: Database.Database; dir: string; store: EmploymentDraftStore }> = [];

  function draftHarness(): EmploymentDraftStore {
    const dir = mkdtempSync(join(tmpdir(), 'psc-activity-draft-'));
    const keys = loadPrivateKeys(join(dir, 'keys'), { allowCreate: true });
    const db = new Database(join(dir, 'auth.sqlite'));
    const store = createEmploymentDraftStore({ db, keys });
    open.push({ db, dir, store });
    return store;
  }

  afterEach(() => {
    for (const item of open.splice(0)) {
      try {
        item.db.close();
      } catch {
        // already closed
      }
      rmSync(item.dir, { recursive: true, force: true });
    }
  });

  it('is true only while the current draft text is approved and disappears on withdrawal or a text change', () => {
    const store = draftHarness();
    const activity = facts({ drafts: store });
    expect(activity.draftApproved(OWNER)).toBe(false);

    const saved = store.saveIfVersion(OWNER, 'A fictional response text.', null, 1);
    expect(saved.kind).toBe('saved');
    if (saved.kind !== 'saved') throw new Error('save failed');
    // A saved draft is not approved until the person approves the current text.
    expect(activity.draftApproved(OWNER)).toBe(false);

    const approval = store.approve(OWNER, saved.draft.version, saved.draft.approval.revision, 2);
    expect(approval.kind).toBe('approved');
    expect(activity.draftApproved(OWNER)).toBe(true);
    expect(activity.draftApproved(OTHER)).toBe(false);

    expect(store.withdrawApproval(OWNER).kind).toBe('withdrawn');
    expect(activity.draftApproved(OWNER)).toBe(false);

    // A new approval is bound to the exact current text.
    const current = store.read(OWNER)!;
    expect(store.approve(OWNER, current.version, current.approval.revision, 3).kind).toBe('approved');
    expect(activity.draftApproved(OWNER)).toBe(true);

    const changed = store.saveIfVersion(OWNER, 'Different fictional response text.', current.version, 4);
    expect(changed.kind).toBe('saved');
    expect(activity.draftApproved(OWNER)).toBe(false);
  });

  it('fails closed when the draft store is missing or throws', () => {
    expect(facts().draftApproved(OWNER)).toBe(false);
    expect(
      facts({
        drafts: {
          read() {
            throw new Error('draft-down');
          },
        },
      }).draftApproved(OWNER),
    ).toBe(false);
  });
});

describe('progress activity facts — resources and explicit plan ticks', () => {
  it('uses at least one saved resource and fails closed', () => {
    expect(
      facts({ resources: { list: () => [{ sourceId: 'syn-ga-source-v1', savedAt: 1 }] } }).resourceSaved(
        OWNER,
      ),
    ).toBe(true);
    expect(facts({ resources: { list: () => [] } }).resourceSaved(OWNER)).toBe(false);
    expect(facts().resourceSaved(OWNER)).toBe(false);
    expect(
      facts({
        resources: {
          list() {
            throw new Error('resource-down');
          },
        },
      }).resourceSaved(OWNER),
    ).toBe(false);
  });

  it('uses at least one explicit done plan tick, not a not-done correction, and fails closed', () => {
    expect(facts({ progress: { hasDonePlanStep: () => true } }).planTickDone(OWNER)).toBe(true);
    expect(facts({ progress: { hasDonePlanStep: () => false } }).planTickDone(OWNER)).toBe(false);
    expect(facts().planTickDone(OWNER)).toBe(false);
    expect(
      facts({
        progress: {
          hasDonePlanStep() {
            throw new Error('plan-down');
          },
        },
      }).planTickDone(OWNER),
    ).toBe(false);
  });
});
