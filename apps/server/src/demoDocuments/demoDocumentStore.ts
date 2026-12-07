import type Database from 'better-sqlite3';
import type { DemoDocument } from './demoDocumentCatalog';
import type { PrivateStore } from '../private/privateStore';

export interface DemoOpenResult {
  readonly caseId: string;
  readonly documentId: string;
}

/** Metadata only: which catalog demonstrations this account opened. */
export interface DemoOpenRecord {
  readonly demoId: string;
  readonly caseId: string;
  readonly documentId: string;
}

export interface DemoDocumentStore {
  /**
   * Store the catalog bytes through the same encrypted private-store path as an
   * upload. Returns the reserved demonstration case and the document; replaying
   * the same catalog id returns the same ids unless the person deleted them.
   */
  open(ownerId: string, document: DemoDocument): DemoOpenResult;
  /** Account-scoped open metadata; never reads document bytes or plaintext. */
  listOpened(ownerId: string): DemoOpenRecord[];
  /** Remove server-owned mapping rows before the private cases are deleted. */
  purgeOwner(ownerId: string): void;
}

export const DEMO_CASE_LABEL = 'Demonstration documents (fictional)';

interface CaseMappingRow {
  case_id: string;
}

interface OpenMappingRow {
  case_id: string;
  document_id: string;
}

interface OpenRecordRow {
  demo_id: string;
  case_id: string;
  document_id: string;
}

/**
 * The mapping tables are server-owned metadata only. Document bytes and
 * metadata remain in the encrypted private store; these rows just remember
 * which private case is reserved for demonstrations and which catalog id maps
 * to which stored document. They never contain document content.
 */
export function createDemoDocumentStore(options: {
  db: Database.Database;
  privateStore: PrivateStore;
}): DemoDocumentStore {
  const { db, privateStore } = options;

  db.exec(`
    CREATE TABLE IF NOT EXISTS demo_document_cases (
      owner_id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS demo_document_opens (
      owner_id TEXT NOT NULL,
      demo_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      opened_at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, demo_id)
    );
  `);

  const readCase = db.prepare(
    'SELECT case_id FROM demo_document_cases WHERE owner_id = ?',
  );
  const writeCase = db.prepare(`
    INSERT INTO demo_document_cases (owner_id, case_id, created_at)
    VALUES (?, ?, ?)
    ON CONFLICT(owner_id) DO UPDATE SET case_id = excluded.case_id, created_at = excluded.created_at
  `);
  const readOpen = db.prepare(
    'SELECT case_id, document_id FROM demo_document_opens WHERE owner_id = ? AND demo_id = ?',
  );
  const readOpens = db.prepare(
    `SELECT demo_id, case_id, document_id FROM demo_document_opens
      WHERE owner_id = ?
      ORDER BY opened_at ASC, rowid ASC`,
  );
  const writeOpen = db.prepare(`
    INSERT INTO demo_document_opens (owner_id, demo_id, case_id, document_id, opened_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(owner_id, demo_id) DO UPDATE SET
      case_id = excluded.case_id,
      document_id = excluded.document_id,
      opened_at = excluded.opened_at
  `);
  const deleteOpens = db.prepare('DELETE FROM demo_document_opens WHERE owner_id = ?');
  const deleteCases = db.prepare('DELETE FROM demo_document_cases WHERE owner_id = ?');

  function open(ownerId: string, document: DemoDocument): DemoOpenResult {
    const mappedCaseId =
      (readCase.get(ownerId) as CaseMappingRow | undefined)?.case_id ?? null;
    const currentCase = mappedCaseId === null ? null : privateStore.getCase(ownerId, mappedCaseId);
    let caseId: string;
    if (currentCase === null || currentCase.status !== 'ready') {
      const created = privateStore.createCase(ownerId, {
        label: DEMO_CASE_LABEL,
        jurisdiction: null,
      });
      caseId = created.id;
      writeCase.run(ownerId, caseId, Date.now());
    } else {
      caseId = currentCase.id;
    }

    const prior = readOpen.get(ownerId, document.id) as OpenMappingRow | undefined;
    if (prior !== undefined && prior.case_id === caseId) {
      const found = privateStore.getDocument(ownerId, caseId, prior.document_id);
      if (
        found !== null &&
        found.status === 'ready' &&
        found.sha256 === document.sha256
      ) {
        return { caseId, documentId: found.id };
      }
    }

    // A mapping can be lost without the document disappearing (for example a
    // partial purge). Reuse an identical plaintext in the reserved case instead
    // of storing a second copy.
    const sameHash = privateStore
      .listDocuments(ownerId, caseId)
      .find((candidate) => candidate.status === 'ready' && candidate.sha256 === document.sha256);
    const documentId =
      sameHash?.id ??
      privateStore.createDocument(ownerId, caseId, {
        originalName: document.originalName,
        mimeType: 'application/pdf',
        bytes: document.bytes,
        sha256: document.sha256,
      }).id;

    writeOpen.run(ownerId, document.id, caseId, documentId, Date.now());
    return { caseId, documentId };
  }

  function listOpened(ownerId: string): DemoOpenRecord[] {
    return (readOpens.all(ownerId) as OpenRecordRow[]).map((row) => {
      // Mapping rows are server-owned. A malformed row is tampered data, and
      // the activity facts that consume it must fail closed rather than infer
      // an open from it.
      if (
        typeof row.demo_id !== 'string' ||
        row.demo_id.length === 0 ||
        typeof row.case_id !== 'string' ||
        row.case_id.length === 0 ||
        typeof row.document_id !== 'string' ||
        row.document_id.length === 0
      ) {
        throw new Error('demo-document-integrity');
      }
      return { demoId: row.demo_id, caseId: row.case_id, documentId: row.document_id };
    });
  }

  function purgeOwner(ownerId: string): void {
    db.transaction(() => {
      deleteOpens.run(ownerId);
      deleteCases.run(ownerId);
    })();
  }

  return { open, listOpened, purgeOwner };
}
