import type Database from 'better-sqlite3';
import { buildAad, openEnvelope, sealEnvelope, type PrivateKeys } from '../private/crypto';

/**
 * Per-account Case Review corrections. Free text is stored only inside the
 * existing private-store AEAD envelope; the table itself contains no plaintext.
 */

export interface CorrectionInput {
  readonly date?: string;
  readonly label?: string;
  readonly note?: string;
}

export type CorrectionValidation =
  | { readonly ok: true; readonly value: CorrectionInput }
  | { readonly ok: false };

export interface CorrectionOverlay {
  readonly date?: string;
  readonly label?: string;
  readonly note?: string;
  readonly correctedAt: number;
}

export interface CorrectionStore {
  listForCase(ownerId: string, caseId: string): Map<string, CorrectionOverlay>;
  upsert(ownerId: string, caseId: string, eventId: string, value: CorrectionInput): CorrectionOverlay;
  remove(ownerId: string, caseId: string, eventId: string): boolean;
  purgeCase(ownerId: string, caseId: string): void;
  purgeOwner(ownerId: string): void;
}

const ALLOWED_KEYS = new Set(['date', 'label', 'note']);
const MAX_LABEL = 120;
const MAX_NOTE = 500;
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/u;
const BIDI_RE = /[\u202a-\u202e\u2066-\u2069\u200e\u200f]/u;
// Same patterns as the screen (apps/web/src/caseReview/correctionRules.ts): compact, spaced and hyphenated
// nine-digit ID numbers, and 13-19 digit card-like runs with optional spaces or hyphens.
// A separator is a space, hyphen, dot, slash or underscore, up to three in a row ("123 - 45 - 6789", "123.45.6789").
const SSN_RE = /(?<!\d)\d{3}[\s\-./_]{0,3}\d{2}[\s\-./_]{0,3}\d{4}(?!\d)/u;
const CARD_RE = /(?<!\d)(?:\d[\s\-./_]{0,3}){13,19}(?!\d)/u;
// The report draws one word per line at most, so a single word longer than this could only be split mid-word in
// the PDF. It is refused instead, so the printed text is exactly the previewed text.
const MAX_WORD = 40;
// A note may have line breaks. They are stored as single spaces: the report is drawn line by line and a
// stored break could not be drawn. Every other control character is still refused.
const NOTE_CONTROL_RE = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/u;
// Every kind of space, including non-breaking ones, and line breaks, become one ordinary space BEFORE the
// ID-number and card checks, and before storage, so what is checked, stored, previewed and printed is one text.
const WHITESPACE_RUN_RE = /\s+/gu;
// Typographic dashes and quotes the person may paste in become plain ones, so the text they see, approve and
// download is the same. Everything else outside printable ASCII and Latin-1 (what the PDF can draw) is refused.
const DASH_RE = /[\u2010-\u2015\u2212]/gu;
const SINGLE_QUOTE_RE = /[\u2018\u2019\u201a\u201b]/gu;
const DOUBLE_QUOTE_RE = /[\u201c\u201d\u201e\u201f]/gu;
const PRINTABLE_RE = /^[\x20-\x7e\u00a0-\u00ff]*$/u;
// Characters with no visible form, in addition to the control ranges above (soft hyphen is Latin-1 but invisible).
const HIDDEN_RE = /[\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/u;

interface CorrectionRow {
  owner_id: string;
  case_id: string;
  event_id: string;
  payload: Buffer;
  payload_version: number;
  revision: number;
  corrected_at: number;
}

interface CorrectionPayload {
  schema: 'psc-case-review-correction/1';
  eventId: string;
  date: string | null;
  label: string | null;
  note: string | null;
  correctedAt: number;
  revision: number;
}

const PAYLOAD_KEYS = [
  'schema',
  'eventId',
  'date',
  'label',
  'note',
  'correctedAt',
  'revision',
].sort();

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1900 || year > 2100) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isWellFormedText(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return false;
    }
  }
  return true;
}

function safeText(input: string, max: number, multiline = false): string | null {
  if (!isWellFormedText(input)) return null;
  if ((multiline ? NOTE_CONTROL_RE : CONTROL_RE).test(input) || BIDI_RE.test(input) || HIDDEN_RE.test(input)) return null;
  const plain = input.replace(DASH_RE, '-').replace(SINGLE_QUOTE_RE, "'").replace(DOUBLE_QUOTE_RE, '"');
  const value = plain.replace(WHITESPACE_RUN_RE, ' ');
  if (!PRINTABLE_RE.test(value)) return null;
  if (SSN_RE.test(value) || CARD_RE.test(value)) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  if (trimmed.split(' ').some((word) => word.length > MAX_WORD)) return null;
  return trimmed;
}

export function validateCorrectionInput(body: unknown): CorrectionValidation {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false };
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 0) return { ok: false };
  if (keys.some((key) => !ALLOWED_KEYS.has(key))) return { ok: false };

  const value: { date?: string; label?: string; note?: string } = {};
  if (record['date'] !== undefined) {
    if (typeof record['date'] !== 'string') return { ok: false };
    const date = record['date'].trim();
    if (!validDate(date)) return { ok: false };
    value.date = date;
  }
  if (record['label'] !== undefined) {
    if (typeof record['label'] !== 'string') return { ok: false };
    const label = safeText(record['label'], MAX_LABEL);
    if (label === null) return { ok: false };
    value.label = label;
  }
  if (record['note'] !== undefined) {
    if (typeof record['note'] !== 'string') return { ok: false };
    const note = safeText(record['note'], MAX_NOTE, true);
    if (note === null) return { ok: false };
    value.note = note;
  }
  if (Object.keys(value).length === 0) return { ok: false };
  return { ok: true, value };
}

function correctionAad(ownerId: string, caseId: string, eventId: string, revision: number): string {
  return buildAad('metadata', ownerId, caseId, `correction:${eventId}`, revision);
}

function integrity(): Error {
  return new Error('case-review-correction-integrity');
}

export function createCorrectionStore(options: {
  db: Database.Database;
  keys: PrivateKeys;
  now?: () => number;
}): CorrectionStore {
  const { db, keys } = options;
  const now = options.now ?? Date.now;

  db.exec(`
    CREATE TABLE IF NOT EXISTS case_review_corrections (
      owner_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      event_id TEXT NOT NULL,
      payload BLOB NOT NULL,
      payload_version INTEGER NOT NULL,
      revision INTEGER NOT NULL,
      corrected_at INTEGER NOT NULL,
      PRIMARY KEY (owner_id, case_id, event_id)
    );
  `);

  const decode = (row: CorrectionRow): CorrectionOverlay => {
    try {
      const parsed = JSON.parse(
        openEnvelope(
          keys,
          'metadata',
          correctionAad(row.owner_id, row.case_id, row.event_id, row.revision),
          row.payload,
        ).toString('utf8'),
      ) as Record<string, unknown>;
      const seen = Object.keys(parsed).sort();
      const date = parsed['date'];
      const label = parsed['label'];
      const note = parsed['note'];
      if (
        seen.length !== PAYLOAD_KEYS.length ||
        !PAYLOAD_KEYS.every((key, index) => key === seen[index]) ||
        parsed['schema'] !== 'psc-case-review-correction/1' ||
        parsed['eventId'] !== row.event_id ||
        parsed['revision'] !== row.revision ||
        parsed['correctedAt'] !== row.corrected_at ||
        row.payload_version !== 1 ||
        (date !== null && (typeof date !== 'string' || !validDate(date))) ||
        (label !== null && (typeof label !== 'string' || safeText(label, MAX_LABEL) !== label)) ||
        (note !== null && (typeof note !== 'string' || safeText(note, MAX_NOTE) !== note))
      ) {
        throw integrity();
      }
      return {
        ...(date === null ? {} : { date: date as string }),
        ...(label === null ? {} : { label: label as string }),
        ...(note === null ? {} : { note: note as string }),
        correctedAt: row.corrected_at,
      };
    } catch {
      throw integrity();
    }
  };

  function upsert(
    ownerId: string,
    caseId: string,
    eventId: string,
    value: CorrectionInput,
  ): CorrectionOverlay {
    if (typeof eventId !== 'string' || eventId.length === 0 || eventId.length > 120) {
      throw new Error('case-review-correction-invalid-event');
    }
    const existing = db
      .prepare(
        'SELECT revision FROM case_review_corrections WHERE owner_id = ? AND case_id = ? AND event_id = ?',
      )
      .get(ownerId, caseId, eventId) as { revision: number } | undefined;
    const revision = (existing?.revision ?? 0) + 1;
    const correctedAt = now();
    const payload: CorrectionPayload = {
      schema: 'psc-case-review-correction/1',
      eventId,
      date: value.date ?? null,
      label: value.label ?? null,
      note: value.note ?? null,
      correctedAt,
      revision,
    };
    const envelope = sealEnvelope(
      keys,
      'metadata',
      correctionAad(ownerId, caseId, eventId, revision),
      Buffer.from(JSON.stringify(payload), 'utf8'),
    );
    db.prepare(`
      INSERT INTO case_review_corrections
        (owner_id, case_id, event_id, payload, payload_version, revision, corrected_at)
        VALUES (?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(owner_id, case_id, event_id) DO UPDATE SET
        payload = excluded.payload,
        payload_version = excluded.payload_version,
        revision = excluded.revision,
        corrected_at = excluded.corrected_at
    `).run(ownerId, caseId, eventId, envelope, revision, correctedAt);
    return {
      ...(value.date === undefined ? {} : { date: value.date }),
      ...(value.label === undefined ? {} : { label: value.label }),
      ...(value.note === undefined ? {} : { note: value.note }),
      correctedAt,
    };
  }

  return {
    listForCase(ownerId, caseId) {
      const rows = db
        .prepare(
          'SELECT * FROM case_review_corrections WHERE owner_id = ? AND case_id = ? ORDER BY event_id ASC',
        )
        .all(ownerId, caseId) as CorrectionRow[];
      const overlays = new Map<string, CorrectionOverlay>();
      for (const row of rows) overlays.set(row.event_id, decode(row));
      return overlays;
    },
    upsert,
    remove(ownerId, caseId, eventId) {
      const result = db
        .prepare(
          'DELETE FROM case_review_corrections WHERE owner_id = ? AND case_id = ? AND event_id = ?',
        )
        .run(ownerId, caseId, eventId);
      return result.changes > 0;
    },
    purgeCase(ownerId, caseId) {
      db.prepare('DELETE FROM case_review_corrections WHERE owner_id = ? AND case_id = ?').run(
        ownerId,
        caseId,
      );
    },
    purgeOwner(ownerId) {
      db.prepare('DELETE FROM case_review_corrections WHERE owner_id = ?').run(ownerId);
    },
  };
}
