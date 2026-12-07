import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  NewDocument,
  PrivateCase,
  PrivateDocument,
  PrivateStore,
} from '../private/privateStore';
import { demoDocumentById, type DemoDocument } from './demoDocumentCatalog';
import { createDemoDocumentStore } from './demoDocumentStore';

const open: Database.Database[] = [];

function harness() {
  const db = new Database(':memory:');
  open.push(db);
  const fake = new FakePrivateStore();
  return { db, fake, store: createDemoDocumentStore({ db, privateStore: fake as unknown as PrivateStore }) };
}

afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

class FakePrivateStore {
  private counter = 0;
  private readonly cases = new Map<string, PrivateCase>();
  private readonly documents = new Map<string, PrivateDocument>();

  createCase(ownerId: string, input: { label: string; jurisdiction: string | null }): PrivateCase {
    this.counter += 1;
    const value: PrivateCase = {
      id: `case_${this.counter.toString(36).padStart(22, '0')}`,
      ownerId,
      status: 'ready',
      label: input.label,
      jurisdiction: input.jurisdiction,
      createdAt: this.counter,
      updatedAt: this.counter,
    };
    this.cases.set(value.id, value);
    return value;
  }

  getCase(ownerId: string, id: string): PrivateCase | null {
    const value = this.cases.get(id);
    return value !== undefined && value.ownerId === ownerId ? value : null;
  }

  createDocument(ownerId: string, caseId: string, input: NewDocument): PrivateDocument {
    this.counter += 1;
    const value: PrivateDocument = {
      id: `doc_${this.counter.toString(36).padStart(22, '0')}`,
      caseId,
      ownerId,
      status: 'ready',
      originalName: input.originalName,
      mimeType: input.mimeType,
      size: input.bytes.length,
      sha256: input.sha256,
      createdAt: this.counter,
    };
    this.documents.set(value.id, value);
    return value;
  }

  listDocuments(ownerId: string, caseId: string): PrivateDocument[] {
    return [...this.documents.values()].filter(
      (document) => document.ownerId === ownerId && document.caseId === caseId,
    );
  }

  getDocument(ownerId: string, caseId: string, id: string): PrivateDocument | null {
    const value = this.documents.get(id);
    return value !== undefined &&
      value.ownerId === ownerId &&
      value.caseId === caseId &&
      value.status === 'ready'
      ? value
      : null;
  }

  // The progress activity facts may use metadata only. Reading bytes here would
  // be a new byte-read path, so the fake fails the test loudly if it happens.
  openDocument(): never {
    throw new Error('document bytes must not be read for progress activity');
  }
}

function catalog(id: string): DemoDocument {
  const document = demoDocumentById(id);
  expect(document).not.toBeNull();
  return document!;
}

describe('demonstration document open metadata', () => {
  it('lists only this account’s opened catalog documents as metadata, newest open included', () => {
    const h = harness();
    const employment = catalog('demo-pre-adverse-notice');
    const court = catalog('demo-court-hearing-notice');

    expect(h.store.listOpened('usr_a')).toEqual([]);

    const first = h.store.open('usr_a', employment);
    const second = h.store.open('usr_a', court);
    const other = h.store.open('usr_b', employment);

    expect(h.store.listOpened('usr_a')).toEqual([
      { demoId: employment.id, caseId: first.caseId, documentId: first.documentId },
      { demoId: court.id, caseId: second.caseId, documentId: second.documentId },
    ]);
    expect(h.store.listOpened('usr_b')).toEqual([
      { demoId: employment.id, caseId: other.caseId, documentId: other.documentId },
    ]);
    expect(h.store.listOpened('usr_missing')).toEqual([]);
  });

  it('removes the open metadata with the owner and fails closed on tampered rows', () => {
    const h = harness();
    const employment = catalog('demo-pre-adverse-notice');
    h.store.open('usr_a', employment);
    h.store.open('usr_b', employment);

    h.store.purgeOwner('usr_a');
    expect(h.store.listOpened('usr_a')).toEqual([]);
    expect(h.store.listOpened('usr_b')).toHaveLength(1);

    h.db
      .prepare("UPDATE demo_document_opens SET demo_id = '' WHERE owner_id = 'usr_b'")
      .run();
    expect(() => h.store.listOpened('usr_b')).toThrow();
  });
});
