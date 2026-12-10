import type Database from 'better-sqlite3';
import type { PrivateKeys } from '../private/crypto';
import type { PrivateStore } from '../private/privateStore';
import { CASE_REVIEW_COPY } from './copy';
import { createCorrectionStore, validateCorrectionInput, type CorrectionInput, type CorrectionOverlay, type CorrectionStore } from './corrections';
import {
  CASE_REVIEW_EVENTS,
  CASE_REVIEW_PACK,
  CASE_REVIEW_PACK_DOCUMENTS,
  packDocumentById,
} from './pack';
import {
  CASE_REVIEW_RULE_INPUT,
  duplicateGroupKey,
  evaluateIssues,
  type RuleDocument,
} from './rules';
import { buildReport, renderReportPdf } from './report';
import type {
  CaseReviewDuplicateItem,
  CaseReviewEvent,
  CaseReviewExtractedField,
  CaseReviewInventoryItem,
  CaseReviewIssue,
  CaseReviewLang,
  CaseReviewMissingItem,
  CaseReviewReportPreview,
  CaseReviewView,
} from './types';

/**
 * Account-scoped Case Review service: opens the fictional pack as an ordinary
 * encrypted private case, assembles the reviewed view, stores corrections and
 * report approvals, and renders the digest-bound PDF on request only.
 */

export interface ExtractionFieldLike {
  readonly key: string;
  readonly state: string;
  readonly value?: string | null;
  readonly source?: { readonly page: number } | null;
}

export interface ExtractionRecordLike {
  readonly status: string;
  readonly outcome: {
    readonly fields?: readonly ExtractionFieldLike[];
  };
}

export type CorrectionResult =
  | { readonly status: 'stored'; readonly correction: CorrectionOverlay }
  | { readonly status: 'deleted' }
  | { readonly status: 'not-found' }
  | { readonly status: 'invalid' }
  | { readonly status: 'unavailable' };

export type ApproveResult = 'approved' | 'not-found' | 'digest-mismatch' | 'unavailable';

export type PdfResult =
  | { readonly status: 'ok'; readonly bytes: Buffer }
  | { readonly status: 'not-found' | 'conflict' | 'unavailable' };

export interface CaseReviewStore {
  open(ownerId: string): { caseId: string; created: boolean };
  read(ownerId: string, caseId: string): CaseReviewView | null;
  correct(ownerId: string, caseId: string, eventId: string, input: CorrectionInput): CorrectionResult;
  deleteCorrection(ownerId: string, caseId: string, eventId: string): CorrectionResult;
  preview(ownerId: string, caseId: string, lang: CaseReviewLang): CaseReviewReportPreview | null;
  approve(ownerId: string, caseId: string, digest: string): ApproveResult;
  reportPdf(ownerId: string, caseId: string, lang: CaseReviewLang, digest: string): Promise<PdfResult>;
  purgeCase(ownerId: string, caseId: string): void;
  purgeOwner(ownerId: string): void;
}

export interface CaseReviewStoreOptions {
  readonly db: Database.Database;
  readonly keys: PrivateKeys;
  readonly privateStore: Pick<
    PrivateStore,
    'createCase' | 'getCase' | 'listDocuments' | 'createDocument' | 'getDocument'
  >;
  readonly readExtraction?: (input: {
    ownerId: string;
    caseId: string;
    documentId: string;
  }) => ExtractionRecordLike | null;
  readonly now?: () => number;
}

interface CaseRow {
  case_id: string;
}

interface MappingRow {
  pack_id: string;
  document_id: string;
}

interface ApprovalRow {
  digest: string;
}

export function createCaseReviewStore(options: CaseReviewStoreOptions): CaseReviewStore {
  const { db, keys, privateStore } = options;
  const now = options.now ?? Date.now;
  const corrections = createCorrectionStore({ db, keys, now });

  db.exec(`
    CREATE TABLE IF NOT EXISTS case_review_cases (
      owner_id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      opened_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS case_review_documents (
      owner_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      pack_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, case_id, pack_id)
    );
    CREATE TABLE IF NOT EXISTS case_review_report_approvals (
      owner_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      digest TEXT NOT NULL,
      approved_at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, case_id)
    );
  `);

  const readCase = db.prepare('SELECT case_id FROM case_review_cases WHERE owner_id = ?');
  const writeCase = db.prepare(`
    INSERT INTO case_review_cases (owner_id, case_id, opened_at)
    VALUES (?, ?, ?)
    ON CONFLICT(owner_id) DO UPDATE SET case_id = excluded.case_id, opened_at = excluded.opened_at
  `);
  const readMapping = db.prepare(
    'SELECT pack_id, document_id FROM case_review_documents WHERE owner_id = ? AND case_id = ?',
  );
  const writeMapping = db.prepare(`
    INSERT INTO case_review_documents (owner_id, case_id, pack_id, document_id, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(owner_id, case_id, pack_id) DO UPDATE SET
      document_id = excluded.document_id,
      created_at = excluded.created_at
  `);
  const deleteMappings = db.prepare(
    'DELETE FROM case_review_documents WHERE owner_id = ? AND case_id = ?',
  );
  const deleteApproval = db.prepare(
    'DELETE FROM case_review_report_approvals WHERE owner_id = ? AND case_id = ?',
  );
  const readApproval = db.prepare(
    'SELECT digest FROM case_review_report_approvals WHERE owner_id = ? AND case_id = ?',
  );
  const writeApproval = db.prepare(`
    INSERT INTO case_review_report_approvals (owner_id, case_id, digest, approved_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(owner_id, case_id) DO UPDATE SET
      digest = excluded.digest,
      approved_at = excluded.approved_at
  `);

  function mappedCase(ownerId: string): string | null {
    const row = readCase.get(ownerId) as CaseRow | undefined;
    if (row === undefined) return null;
    const found = privateStore.getCase(ownerId, row.case_id);
    return found !== null && found.status === 'ready' ? found.id : null;
  }

  function ensureDocuments(ownerId: string, caseId: string): void {
    const existing = new Map(
      (readMapping.all(ownerId, caseId) as MappingRow[]).map((row) => [
        row.pack_id,
        row.document_id,
      ]),
    );
    for (const document of CASE_REVIEW_PACK_DOCUMENTS) {
      const priorId = existing.get(document.id);
      if (priorId !== undefined) {
        const found = privateStore.getDocument(ownerId, caseId, priorId);
        if (found !== null && found.status === 'ready' && found.sha256 === document.sha256) {
          continue;
        }
      }
      const created = privateStore.createDocument(ownerId, caseId, {
        originalName: document.originalName,
        mimeType: 'application/pdf',
        bytes: document.bytes,
        sha256: document.sha256,
      });
      writeMapping.run(ownerId, caseId, document.id, created.id, now());
    }
  }

  function open(ownerId: string): { caseId: string; created: boolean } {
    const current = mappedCase(ownerId);
    if (current !== null) {
      ensureDocuments(ownerId, current);
      return { caseId: current, created: false };
    }
    const created = privateStore.createCase(ownerId, {
      label: CASE_REVIEW_COPY.pack.titleEn,
      jurisdiction: null,
    });
    const stale = readCase.get(ownerId) as CaseRow | undefined;
    if (stale !== undefined) {
      // A previous case was deleted; never mix old mappings, corrections or an
      // approval into the new case.
      deleteApproval.run(ownerId, stale.case_id);
      deleteMappings.run(ownerId, stale.case_id);
      corrections.purgeCase(ownerId, stale.case_id);
    }
    writeCase.run(ownerId, created.id, now());
    ensureDocuments(ownerId, created.id);
    return { caseId: created.id, created: true };
  }

  function mappingFor(ownerId: string, caseId: string): Map<string, string> | null {
    if (mappedCase(ownerId) !== caseId) return null;
    const rows = readMapping.all(ownerId, caseId) as MappingRow[];
    const mapping = new Map(rows.map((row) => [row.pack_id, row.document_id]));
    if (mapping.size !== CASE_REVIEW_PACK_DOCUMENTS.length) return null;
    for (const document of CASE_REVIEW_PACK_DOCUMENTS) {
      const documentId = mapping.get(document.id);
      if (documentId === undefined) return null;
      const found = privateStore.getDocument(ownerId, caseId, documentId);
      if (found === null || found.status !== 'ready' || found.sha256 !== document.sha256) {
        return null;
      }
    }
    return mapping;
  }

  function extractedFields(
    ownerId: string,
    caseId: string,
    documentId: string,
  ): readonly CaseReviewExtractedField[] | null {
    const record = options.readExtraction?.({ ownerId, caseId, documentId });
    if (record === undefined || record === null || record.status !== 'ready') return null;
    const fields: CaseReviewExtractedField[] = [];
    for (const field of record.outcome.fields ?? []) {
      if (
        field.state === 'extracted' &&
        typeof field.value === 'string' &&
        field.source !== undefined &&
        field.source !== null &&
        Number.isSafeInteger(field.source.page)
      ) {
        fields.push({ key: field.key, value: field.value, page: field.source.page });
      }
    }
    return fields.length === 0 ? null : fields;
  }

  const mapIssue = (issue: CaseReviewIssue, mapping: Map<string, string>): CaseReviewIssue => ({
    ...issue,
    evidence: issue.evidence.map((item) => ({
      ...item,
      documentId: mapping.get(item.documentId) ?? item.documentId,
    })),
  });

  function duplicateItems(mapping: Map<string, string>): CaseReviewDuplicateItem[] {
    const groups = new Map<string, RuleDocument[]>();
    for (const document of CASE_REVIEW_RULE_INPUT.documents) {
      const key = duplicateGroupKey(document);
      const group = groups.get(key);
      if (group === undefined) groups.set(key, [document]);
      else group.push(document);
    }
    const items: CaseReviewDuplicateItem[] = [];
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const first = group[0]!;
      items.push({
        sha256: first.sha256,
        documentIds: group.map((document) => mapping.get(document.id) ?? document.id),
        titleEn: first.titleEn,
        titleEs: first.titleEs,
      });
    }
    return items;
  }

  function viewOf(ownerId: string, caseId: string): CaseReviewView | null {
    const mapping = mappingFor(ownerId, caseId);
    if (mapping === null) return null;
    const overlays = corrections.listForCase(ownerId, caseId);

    const inventory: CaseReviewInventoryItem[] = CASE_REVIEW_PACK_DOCUMENTS.map((document) => {
      const documentId = mapping.get(document.id)!;
      return {
        id: document.id,
        documentId,
        kind: document.kind,
        titleEn: document.titleEn,
        titleEs: document.titleEs,
        pages: document.pages.length,
        sha256: document.sha256,
        source: 'case-index',
        extracted: extractedFields(ownerId, caseId, documentId),
      };
    });

    const events: CaseReviewEvent[] = CASE_REVIEW_EVENTS.map((event) => {
      const documentId = mapping.get(event.documentId)!;
      const overlay = overlays.get(event.id);
      if (overlay === undefined) return { ...event, documentId };
      return {
        ...event,
        documentId,
        ...(overlay.date === undefined ? {} : { date: overlay.date }),
        ...(overlay.label === undefined
          ? {}
          : { labelEn: overlay.label, labelEs: overlay.label }),
        corrected: { ...overlay, correctedByYou: true },
      };
    });

    const issues = evaluateIssues(CASE_REVIEW_RULE_INPUT).map((issue) => mapIssue(issue, mapping));
    const presentKinds = new Set(CASE_REVIEW_PACK_DOCUMENTS.map((document) => document.kind));
    const missing: CaseReviewMissingItem[] = CASE_REVIEW_RULE_INPUT.expectedRecords
      .filter((record) => !presentKinds.has(record.kind))
      .map((record) => ({
        kind: record.kind,
        labelEn: record.labelEn,
        labelEs: record.labelEs,
      }));
    const duplicates = duplicateItems(mapping);

    return {
      caseId,
      overview: {
        titleEn: CASE_REVIEW_PACK.titleEn,
        titleEs: CASE_REVIEW_PACK.titleEs,
        caseNumber: CASE_REVIEW_PACK.caseNumber,
        courtName: CASE_REVIEW_PACK.courtNameEn,
        courtNameEs: CASE_REVIEW_PACK.courtNameEs,
        partyName: CASE_REVIEW_PACK.partyEn,
        partyNameEs: CASE_REVIEW_PACK.partyEs,
        documentCount: inventory.length,
        eventCount: events.length,
        issueCount: issues.length,
        missingCount: missing.length,
        duplicateCount: duplicates.length,
      },
      inventory,
      events,
      issues,
      missing,
      duplicates,
      limitsEn: CASE_REVIEW_COPY.limitsEn,
      limitsEs: CASE_REVIEW_COPY.limitsEs,
    };
  }

  return {
    open,
    read: (ownerId, caseId) => viewOf(ownerId, caseId),
    correct: (ownerId, caseId, eventId, input) => {
      if (viewOf(ownerId, caseId) === null) return { status: 'not-found' };
      if (!CASE_REVIEW_EVENTS.some((event) => event.id === eventId)) return { status: 'not-found' };
      const validation = validateCorrectionInput(input);
      if (!validation.ok) return { status: 'invalid' };
      try {
        // The report the person approved no longer matches what they have now changed: drop that approval
        // together with the change, so nothing between the two can be downloaded.
        const stored = db.transaction(() => {
          const correction = corrections.upsert(ownerId, caseId, eventId, validation.value);
          deleteApproval.run(ownerId, caseId);
          return correction;
        })();
        return { status: 'stored', correction: stored };
      } catch {
        return { status: 'unavailable' };
      }
    },
    deleteCorrection: (ownerId, caseId, eventId) => {
      if (viewOf(ownerId, caseId) === null) return { status: 'not-found' };
      if (!CASE_REVIEW_EVENTS.some((event) => event.id === eventId)) return { status: 'not-found' };
      try {
        const removed = db.transaction(() => {
          const result = corrections.remove(ownerId, caseId, eventId);
          if (result) deleteApproval.run(ownerId, caseId);
          return result;
        })();
        return removed ? { status: 'deleted' } : { status: 'not-found' };
      } catch {
        return { status: 'unavailable' };
      }
    },
    preview: (ownerId, caseId, lang) => {
      const view = viewOf(ownerId, caseId);
      if (view === null) return null;
      const built = buildReport(view, lang);
      return { digest: built.digest, lang: built.lang, sections: built.sections };
    },
    approve: (ownerId, caseId, digest) => {
      const view = viewOf(ownerId, caseId);
      if (view === null) return 'not-found';
      if (!/^[a-f0-9]{64}$/.test(digest)) return 'digest-mismatch';
      const english = buildReport(view, 'en').digest;
      const spanish = buildReport(view, 'es').digest;
      if (digest !== english && digest !== spanish) return 'digest-mismatch';
      try {
        writeApproval.run(ownerId, caseId, digest, now());
        return 'approved';
      } catch {
        return 'unavailable';
      }
    },
    reportPdf: async (ownerId, caseId, lang, digest) => {
      const view = viewOf(ownerId, caseId);
      if (view === null) return { status: 'not-found' };
      const built = buildReport(view, lang);
      const approval = readApproval.get(ownerId, caseId) as ApprovalRow | undefined;
      if (
        approval === undefined ||
        approval.digest !== digest ||
        built.digest !== digest
      ) {
        return { status: 'conflict' };
      }
      try {
        return { status: 'ok', bytes: await renderReportPdf(built) };
      } catch {
        return { status: 'unavailable' };
      }
    },
    purgeCase(ownerId, caseId) {
      corrections.purgeCase(ownerId, caseId);
      db.prepare(
        'DELETE FROM case_review_report_approvals WHERE owner_id = ? AND case_id = ?',
      ).run(ownerId, caseId);
      db.prepare(
        'DELETE FROM case_review_documents WHERE owner_id = ? AND case_id = ?',
      ).run(ownerId, caseId);
      db.prepare('DELETE FROM case_review_cases WHERE owner_id = ? AND case_id = ?').run(
        ownerId,
        caseId,
      );
    },
    purgeOwner(ownerId) {
      corrections.purgeOwner(ownerId);
      db.prepare('DELETE FROM case_review_report_approvals WHERE owner_id = ?').run(ownerId);
      db.prepare('DELETE FROM case_review_documents WHERE owner_id = ?').run(ownerId);
      db.prepare('DELETE FROM case_review_cases WHERE owner_id = ?').run(ownerId);
    },
  };
}
