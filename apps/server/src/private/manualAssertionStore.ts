// CP-P9 manual assertions (contract §18 F-09 approved path).
// Encrypted, user-provided values with explicit confirmation; never extracted
// fields/spans, never engine input, never represented as independently verified.
import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { buildExtractionAad, openEnvelope, sealEnvelope, type PrivateKeys } from './crypto';
import { FIELD_KEYS } from './extractionCanonical.mjs';
import { normalizeValue } from './extractionReviewStore';

export type ManualAssertionAction = 'confirm' | 'edit' | 'revoke' | 'delete';

export interface ManualAssertionInput {
  ownerId: string;
  caseId: string;
  documentId: string;
  fieldId: string;
  page: number;
  value: string;
}

export interface ManualAssertionView {
  id: string;
  caseId: string;
  documentId: string;
  fieldId: string;
  page: number;
  value: string;
  confirmationState: 'pending' | 'confirmed' | 'revoked';
  revision: number;
  dataVersion: number;
  source: 'manual_assertion';
  notIndependentlyVerified: true;
  createdAt: number;
  updatedAt: number;
}

export type ManualAssertionResult =
  | { status: 'stored'; assertion: ManualAssertionView }
  | { status: 'deleted' }
  | { status: 'invalid-value' | 'not-found' | 'version-conflict' | 'manual-limit' | 'unavailable'; dataVersion?: number };

export interface ManualAssertionStore {
  create(input: ManualAssertionInput): ManualAssertionResult;
  listConfirmed(input: { ownerId: string; caseId: string; documentId: string }): ManualAssertionView[];
  listConfirmedForCase(input: { ownerId: string; caseId: string }): ManualAssertionView[];
  purgeOwner(ownerId: string): void;
  update(input: {
    ownerId: string;
    caseId: string;
    documentId: string;
    assertionId: string;
    action: ManualAssertionAction;
    expectedDataVersion: number;
    value?: string;
    page?: number;
  }): ManualAssertionResult;
}

interface DocLookup {
  getDocument(ownerId: string, caseId: string, id: string):
    | { id: string; caseId: string; ownerId: string; status: string; sha256: string }
    | null;
}

interface AssertionRow {
  id: string;
  owner_id: string;
  case_id: string;
  document_id: string;
  field_id: string;
  page: number;
  revision: number;
  confirmation_state: 'pending' | 'confirmed' | 'revoked';
  payload: Buffer;
  payload_version: number;
  data_version: number;
  created_at: number;
  updated_at: number;
}

interface ManualPayload {
  schema: 'psc-manual-assertion/1';
  id: string;
  fieldId: string;
  label: string;
  page: number;
  value: string;
  source: 'manual_assertion';
  confirmationState: 'pending' | 'confirmed' | 'revoked';
  revision: number;
  dataVersion: number;
  payloadVersion: 1;
  createdAt: number;
  updatedAt: number;
}

const MAX_ASSERTIONS_PER_DOCUMENT = 200;
const MAX_REVISIONS_PER_DOCUMENT = 2000;
const FIELD_SET = new Set<string>(FIELD_KEYS as readonly string[]);
const PAYLOAD_KEYS = [
  'schema', 'id', 'fieldId', 'label', 'page', 'value', 'source',
  'confirmationState', 'revision', 'dataVersion', 'payloadVersion', 'createdAt', 'updatedAt',
].sort();
const MANUAL_AAD_VERSION = 'manual-assertion-v1';

function integrity(): Error {
  return new Error('manual-assertion-integrity');
}

function assertionId(): string {
  return `man_${randomBytes(16).toString('base64url')}`;
}

function labelFor(fieldId: string): string {
  return fieldId;
}

function validPage(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 50;
}

function validState(value: unknown): value is 'pending' | 'confirmed' | 'revoked' {
  return value === 'pending' || value === 'confirmed' || value === 'revoked';
}

export function createManualAssertionStore(options: {
  db: Database.Database;
  keys: PrivateKeys;
  privateStore: DocLookup;
  now?: () => number;
  maxAssertionsPerDocument?: number;
  maxRevisionsPerDocument?: number;
}): ManualAssertionStore {
  const { db, keys } = options;
  const now = options.now ?? Date.now;
  const maxAssertions = options.maxAssertionsPerDocument ?? MAX_ASSERTIONS_PER_DOCUMENT;
  const maxRevisions = options.maxRevisionsPerDocument ?? MAX_REVISIONS_PER_DOCUMENT;

  const document = (ownerId: string, caseId: string, documentId: string) => {
    const found = options.privateStore.getDocument(ownerId, caseId, documentId);
    return found !== null && found.status === 'ready' ? found : null;
  };

  const aad = (
    row: { ownerId: string; caseId: string; documentId: string; documentSha256: string },
    id: string,
    fieldId: string,
    revision: number,
  ): string =>
    buildExtractionAad({
      kind: 'manual-assertion',
      ownerId: row.ownerId,
      caseId: row.caseId,
      documentId: row.documentId,
      extractionId: id,
      recordId: fieldId,
      revision,
      payloadVersion: 1,
      documentSha256: row.documentSha256,
      extractorVersion: MANUAL_AAD_VERSION,
    });

  const seal = (
    payload: ManualPayload,
    binding: { ownerId: string; caseId: string; documentId: string; documentSha256: string },
  ): Buffer =>
    sealEnvelope(
      keys,
      'extraction',
      aad(binding, payload.id, payload.fieldId, payload.revision),
      Buffer.from(JSON.stringify(payload), 'utf8'),
    );

  const decode = (row: AssertionRow, documentSha256: string): ManualAssertionView => {
    try {
      const value = JSON.parse(
        openEnvelope(
          keys,
          'extraction',
          aad(
            {
              ownerId: row.owner_id,
              caseId: row.case_id,
              documentId: row.document_id,
              documentSha256,
            },
            row.id,
            row.field_id,
            row.revision,
          ),
          row.payload,
        ).toString('utf8'),
      ) as Record<string, unknown>;
      const keysSeen = Object.keys(value).sort();
      if (
        keysSeen.length !== PAYLOAD_KEYS.length ||
        !PAYLOAD_KEYS.every((key, index) => key === keysSeen[index]) ||
        value['schema'] !== 'psc-manual-assertion/1' ||
        value['id'] !== row.id ||
        value['fieldId'] !== row.field_id ||
        value['label'] !== labelFor(row.field_id) ||
        value['page'] !== row.page ||
        value['source'] !== 'manual_assertion' ||
        value['confirmationState'] !== row.confirmation_state ||
        value['revision'] !== row.revision ||
        value['dataVersion'] !== row.data_version ||
        value['payloadVersion'] !== row.payload_version ||
        row.payload_version !== 1 ||
        value['createdAt'] !== row.created_at ||
        value['updatedAt'] !== row.updated_at ||
        typeof value['value'] !== 'string' ||
        normalizeValue(value['value']) !== value['value']
      ) {
        throw integrity();
      }
      return {
        id: row.id,
        caseId: row.case_id,
        documentId: row.document_id,
        fieldId: row.field_id,
        page: row.page,
        value: value['value'],
        confirmationState: row.confirmation_state,
        revision: row.revision,
        dataVersion: row.data_version,
        source: 'manual_assertion',
        notIndependentlyVerified: true,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch {
      throw integrity();
    }
  };

  const listRows = (
    where: string,
    params: unknown[],
  ): ManualAssertionView[] => {
    const rows = db
      .prepare(`SELECT * FROM private_manual_assertions WHERE ${where} AND confirmation_state = 'confirmed'
        ORDER BY created_at ASC, id ASC`)
      .all(...params) as AssertionRow[];
    return rows.map((row) => {
      const found = options.privateStore.getDocument(row.owner_id, row.case_id, row.document_id);
      if (found === null) throw integrity();
      return decode(row, found.sha256);
    });
  };

  const create = (input: ManualAssertionInput): ManualAssertionResult => {
    if (!FIELD_SET.has(input.fieldId)) return { status: 'invalid-value' };
    if (!validPage(input.page)) return { status: 'invalid-value' };
    const value = normalizeValue(input.value);
    if (value === null) return { status: 'invalid-value' };
    const found = document(input.ownerId, input.caseId, input.documentId);
    if (found === null) return { status: 'not-found' };
    const assertionCount = (db.prepare(
      'SELECT COUNT(*) AS n FROM private_manual_assertions WHERE owner_id = ? AND document_id = ?',
    ).get(input.ownerId, input.documentId) as { n: number }).n;
    if (assertionCount >= maxAssertions) return { status: 'manual-limit' };
    const revisionCount = (db.prepare(`SELECT COUNT(*) AS n FROM private_manual_assertion_revisions r
      JOIN private_manual_assertions a ON a.id = r.assertion_id
      WHERE a.owner_id = ? AND a.document_id = ?`).get(input.ownerId, input.documentId) as { n: number }).n;
    if (revisionCount >= maxRevisions) return { status: 'manual-limit' };
    const id = assertionId();
    const at = now();
    const payload: ManualPayload = {
      schema: 'psc-manual-assertion/1',
      id,
      fieldId: input.fieldId,
      label: labelFor(input.fieldId),
      page: input.page,
      value,
      source: 'manual_assertion',
      confirmationState: 'pending',
      revision: 1,
      dataVersion: 1,
      payloadVersion: 1,
      createdAt: at,
      updatedAt: at,
    };
    const envelope = seal(payload, {
      ownerId: input.ownerId,
      caseId: input.caseId,
      documentId: input.documentId,
      documentSha256: found.sha256,
    });
    try {
      db.transaction(() => {
        db.prepare(`INSERT INTO private_manual_assertions
          (id, owner_id, case_id, document_id, field_id, page, revision, confirmation_state, payload, payload_version, data_version, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, 'pending', ?, 1, 1, ?, ?)`)
          .run(id, input.ownerId, input.caseId, input.documentId, input.fieldId, input.page, envelope, at, at);
        db.prepare(`INSERT INTO private_manual_assertion_revisions (assertion_id, revision, payload, created_at)
          VALUES (?, 1, ?, ?)`).run(id, envelope, at);
      })();
    } catch {
      return { status: 'unavailable' };
    }
    const row = db.prepare('SELECT * FROM private_manual_assertions WHERE id = ?').get(id) as AssertionRow;
    return { status: 'stored', assertion: decode(row, found.sha256) };
  };

  const update: ManualAssertionStore['update'] = (input) => {
    const row = db.prepare(`SELECT * FROM private_manual_assertions
      WHERE id = ? AND owner_id = ? AND case_id = ? AND document_id = ?`)
      .get(input.assertionId, input.ownerId, input.caseId, input.documentId) as AssertionRow | undefined;
    if (row === undefined) return { status: 'not-found' };
    if (row.data_version !== input.expectedDataVersion) {
      return { status: 'version-conflict', dataVersion: row.data_version };
    }
    if (input.action === 'delete') {
      try {
        db.prepare('DELETE FROM private_manual_assertions WHERE id = ?').run(row.id);
      } catch {
        return { status: 'unavailable' };
      }
      return { status: 'deleted' };
    }
    const found = document(input.ownerId, input.caseId, input.documentId);
    if (found === null) return { status: 'not-found' };
    // Validate the complete authenticated existing record before constructing
    // any replacement revision; tampered row metadata must fail closed.
    const existing = decode(row, found.sha256);
    let page = existing.page;
    let value = existing.value;
    let state: 'pending' | 'confirmed' | 'revoked';
    if (input.action === 'confirm') {
      state = 'confirmed';
    } else if (input.action === 'revoke') {
      state = 'revoked';
    } else {
      if (input.value === undefined && input.page === undefined) return { status: 'invalid-value' };
      if (input.value !== undefined) {
        const normalized = normalizeValue(input.value);
        if (normalized === null) return { status: 'invalid-value' };
        value = normalized;
      }
      if (input.page !== undefined) {
        if (!validPage(input.page)) return { status: 'invalid-value' };
        page = input.page;
      }
      // An edit invalidates prior confirmation until explicitly reconfirmed.
      state = 'pending';
    }
    const revisionCount = (db.prepare(`SELECT COUNT(*) AS n FROM private_manual_assertion_revisions r
      JOIN private_manual_assertions a ON a.id = r.assertion_id
      WHERE a.owner_id = ? AND a.document_id = ?`).get(input.ownerId, input.documentId) as { n: number }).n;
    if (revisionCount >= maxRevisions) {
      if (input.action === 'revoke') {
        // Revocation must always remove a confirmed assertion from context, even
        // at the storage bound. At capacity, revoke becomes a bounded delete
        // rather than appending a revision (documented semantics).
        try {
          db.prepare('DELETE FROM private_manual_assertions WHERE id = ?').run(row.id);
        } catch {
          return { status: 'unavailable' };
        }
        return { status: 'deleted' };
      }
      return { status: 'manual-limit' };
    }
    const revision = row.revision + 1;
    const at = now();
    const payload: ManualPayload = {
      schema: 'psc-manual-assertion/1',
      id: row.id,
      fieldId: row.field_id,
      label: labelFor(row.field_id),
      page,
      value,
      source: 'manual_assertion',
      confirmationState: state,
      revision,
      dataVersion: row.data_version + 1,
      payloadVersion: 1,
      createdAt: row.created_at,
      updatedAt: at,
    };
    const envelope = seal(payload, {
      ownerId: input.ownerId,
      caseId: input.caseId,
      documentId: input.documentId,
      documentSha256: found.sha256,
    });
    try {
      db.transaction(() => {
        const changed = db.prepare(`UPDATE private_manual_assertions
          SET page = ?, revision = ?, confirmation_state = ?, payload = ?, data_version = data_version + 1, updated_at = ?
          WHERE id = ? AND data_version = ?`)
          .run(page, revision, state, envelope, at, row.id, input.expectedDataVersion).changes;
        if (changed !== 1) throw new Error('version-conflict');
        db.prepare(`INSERT INTO private_manual_assertion_revisions (assertion_id, revision, payload, created_at)
          VALUES (?, ?, ?, ?)`).run(row.id, revision, envelope, at);
      })();
    } catch (error) {
      if ((error as Error).message === 'version-conflict') {
        const current = db.prepare('SELECT data_version FROM private_manual_assertions WHERE id = ?').get(row.id) as { data_version: number } | undefined;
        return { status: 'version-conflict', ...(current === undefined ? {} : { dataVersion: current.data_version }) };
      }
      return { status: 'unavailable' };
    }
    const updated = db.prepare('SELECT * FROM private_manual_assertions WHERE id = ?').get(row.id) as AssertionRow;
    return { status: 'stored', assertion: decode(updated, found.sha256) };
  };

  return {
    create,
    listConfirmed: (input) => listRows('owner_id = ? AND case_id = ? AND document_id = ?', [input.ownerId, input.caseId, input.documentId]),
    listConfirmedForCase: (input) => listRows('owner_id = ? AND case_id = ?', [input.ownerId, input.caseId]),
    purgeOwner: (ownerId) => {
      db.prepare('DELETE FROM private_manual_assertions WHERE owner_id = ?').run(ownerId);
    },
    update,
  };
}

