/**
 * MYRA-L1-A2: persisted legal-source repository.
 *
 * This is a server-side, synthetic-only foundation. It does not expose a route,
 * contact an AI provider, touch private cases or migrate the owner runtime.
 * Callers must pass an explicit isolated database path.
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import {
  LegalSourceValidationError,
  SourceRegistry,
  type ApplicableSourceQuery,
  type Jurisdiction,
  type SourceVersionInput,
} from './sourceRegistry';

export class LegalSourceRepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LegalSourceRepositoryError';
  }
}

/** A persisted row failed checksum/identity/synthetic validation. */
export class LegalSourceIntegrityError extends LegalSourceRepositoryError {
  constructor(message: string) {
    super(message);
    this.name = 'LegalSourceIntegrityError';
  }
}

/** A local resource bound was exceeded; the lookup fails closed with no partial result. */
export class LegalSourceBoundError extends LegalSourceRepositoryError {
  constructor(message: string) {
    super(message);
    this.name = 'LegalSourceBoundError';
  }
}

/** Bounds on one applicable lookup, checked before checksum validation. */
export const MAX_APPLICABLE_SOURCES = 500;
export const MAX_APPLICABLE_CONTENT_CHARS = 1_000_000;

export const MAX_TERM_SEARCH_TERMS = 32;
export const MAX_TERM_SEARCH_CANDIDATES = 200;
export const MAX_TERM_SEARCH_TERM_LENGTH = 64;

export interface ApplicableTermQuery extends ApplicableSourceQuery {
  readonly terms: readonly string[];
}

export interface LegalSourceRepository {
  readonly db: Database.Database;
  seed(sources: readonly SourceVersionInput[]): number;
  findApplicable(query: ApplicableSourceQuery): readonly SourceVersionInput[];
  searchApplicableTerms(query: ApplicableTermQuery): readonly SourceVersionInput[];
  getVersion(sourceVersionId: string): SourceVersionInput | undefined;
  all(): readonly SourceVersionInput[];
  close(): void;
}

interface VersionRow {
  source_version_id: string;
  source_id: string;
  authority: string;
  title: string;
  official_url: string;
  jurisdiction: Jurisdiction;
  version_label: string;
  retrieved_at: string;
  reviewed_at: string | null;
  review_status: 'reviewed' | 'pending';
  effective_from: string | null;
  effective_to: string | null;
  content: string;
  excerpt: string;
  checksum: string;
  synthetic: number;
}

const SCHEMA_VERSION = 1;
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS legal_schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS legal_sources (
    source_id TEXT PRIMARY KEY,
    authority TEXT NOT NULL,
    official_url TEXT NOT NULL,
    jurisdiction TEXT NOT NULL CHECK (jurisdiction IN ('GA', 'NE')),
    synthetic INTEGER NOT NULL CHECK (synthetic IN (0, 1))
  );
  CREATE TABLE IF NOT EXISTS legal_source_versions (
    source_version_id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL REFERENCES legal_sources(source_id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    version_label TEXT NOT NULL,
    retrieved_at TEXT NOT NULL,
    reviewed_at TEXT,
    review_status TEXT NOT NULL CHECK (review_status IN ('reviewed', 'pending')),
    effective_from TEXT,
    effective_to TEXT,
    content TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    checksum TEXT NOT NULL,
    UNIQUE (source_id, version_label)
  );
  CREATE INDEX IF NOT EXISTS idx_legal_source_versions_effective
    ON legal_source_versions (review_status, effective_from, effective_to);
`;
const SEARCH_TERM = new RegExp(`^[a-z0-9]{1,${MAX_TERM_SEARCH_TERM_LENGTH}}$`);

/** Defense in depth: validated terms carry no LIKE metacharacters anyway. */
function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

const SEED_VERSION_SQL =
  'INSERT OR IGNORE INTO legal_schema_migrations (version, applied_at) VALUES (?, ?)';

function toVersion(row: VersionRow): SourceVersionInput {
  return {
    sourceId: row.source_id,
    sourceVersionId: row.source_version_id,
    authority: row.authority,
    title: row.title,
    officialUrl: row.official_url,
    jurisdiction: row.jurisdiction,
    versionLabel: row.version_label,
    retrievedAt: row.retrieved_at,
    reviewedAt: row.reviewed_at,
    reviewStatus: row.review_status,
    effectiveFrom: row.effective_from,
    effectiveTo: row.effective_to,
    content: row.content,
    excerpt: row.excerpt,
    checksum: row.checksum,
    synthetic: row.synthetic === 1,
  };
}

export function createLegalSourceRepository(path: string): LegalSourceRepository {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  const existingMigrationTable = db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'legal_schema_migrations'",
  ).get() as { name: string } | undefined;
  if (existingMigrationTable !== undefined) {
    const row = db.prepare('SELECT MAX(version) AS version FROM legal_schema_migrations').get() as
      | { version: number | null }
      | undefined;
    const existingVersion = row?.version ?? 0;
    if (existingVersion > SCHEMA_VERSION) {
      db.close();
      throw new LegalSourceRepositoryError(
        `unsupported legal schema version ${existingVersion}; expected at most ${SCHEMA_VERSION}`,
      );
    }
  }
  // Persistent journal mode is changed only after schema compatibility is known.
  if (path !== ':memory:') db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);
  db.prepare(SEED_VERSION_SQL).run(SCHEMA_VERSION, Date.now());

  const sourceByVersion = db.prepare(
    `SELECT v.source_version_id, v.source_id, s.authority, v.title, s.official_url,
            s.jurisdiction, v.version_label, v.retrieved_at, v.reviewed_at,
            v.review_status, v.effective_from, v.effective_to, v.content, v.excerpt,
            v.checksum, s.synthetic
       FROM legal_source_versions v
       JOIN legal_sources s ON s.source_id = v.source_id
      WHERE v.source_version_id = ?`,
  );
  const allVersions = db.prepare(
    `SELECT v.source_version_id, v.source_id, s.authority, v.title, s.official_url,
            s.jurisdiction, v.version_label, v.retrieved_at, v.reviewed_at,
            v.review_status, v.effective_from, v.effective_to, v.content, v.excerpt,
            v.checksum, s.synthetic
       FROM legal_source_versions v
       JOIN legal_sources s ON s.source_id = v.source_id
      ORDER BY v.source_version_id`,
  );
  // Preflight over the same predicate as applicableVersions: counts at most
  // MAX_APPLICABLE_SOURCES + 1 rows and sums their text sizes without returning them.
  // Sizes are encoded byte lengths, not LENGTH on TEXT, which stops at an embedded NUL
  // and counts an astral character once. A string's UTF-8 (or UTF-16) byte length is
  // never below its JavaScript UTF-16 length, so passing this check bounds the JS payload.
  const applicableSize = db.prepare(
    `SELECT COUNT(*) AS count,
            COALESCE(SUM(LENGTH(CAST(content AS BLOB))), 0)
              + COALESCE(SUM(LENGTH(CAST(excerpt AS BLOB))), 0) AS chars
       FROM (SELECT v.content, v.excerpt
               FROM legal_source_versions v
               JOIN legal_sources s ON s.source_id = v.source_id
              WHERE s.jurisdiction = ?
                AND v.review_status = 'reviewed'
                AND v.effective_from IS NOT NULL
                AND v.effective_from <= ?
                AND (v.effective_to IS NULL OR v.effective_to >= ?)
              LIMIT ?)`,
  );
  const applicableVersions = db.prepare(
    `SELECT v.source_version_id, v.source_id, s.authority, v.title, s.official_url,
            s.jurisdiction, v.version_label, v.retrieved_at, v.reviewed_at,
            v.review_status, v.effective_from, v.effective_to, v.content, v.excerpt,
            v.checksum, s.synthetic
       FROM legal_source_versions v
       JOIN legal_sources s ON s.source_id = v.source_id
      WHERE s.jurisdiction = ?
        AND v.review_status = 'reviewed'
        AND v.effective_from IS NOT NULL
        AND v.effective_from <= ?
        AND (v.effective_to IS NULL OR v.effective_to >= ?)
      ORDER BY v.effective_from DESC, v.version_label DESC, v.source_version_id ASC
      LIMIT ?`,
  );
  const applicableTermVersions = db.prepare(
    `SELECT v.source_version_id, v.source_id, s.authority, v.title, s.official_url,
            s.jurisdiction, v.version_label, v.retrieved_at, v.reviewed_at,
            v.review_status, v.effective_from, v.effective_to, v.content, v.excerpt,
            v.checksum, s.synthetic
       FROM legal_source_versions v
       JOIN legal_sources s ON s.source_id = v.source_id
      WHERE s.jurisdiction = ?
        AND v.review_status = 'reviewed'
        AND v.effective_from IS NOT NULL
        AND v.effective_from <= ?
        AND (v.effective_to IS NULL OR v.effective_to >= ?)
        AND EXISTS (
          SELECT 1 FROM json_each(?) AS term
           WHERE v.content LIKE term.value ESCAPE '\\'
        )
      ORDER BY v.effective_from DESC, v.version_label DESC, v.source_version_id ASC
      LIMIT ?`,
  );
  const insertSource = db.prepare(
    `INSERT OR IGNORE INTO legal_sources
       (source_id, authority, official_url, jurisdiction, synthetic)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const readSource = db.prepare('SELECT * FROM legal_sources WHERE source_id = ?');
  const insertVersion = db.prepare(
    `INSERT INTO legal_source_versions
       (source_version_id, source_id, title, version_label, retrieved_at, reviewed_at,
        review_status, effective_from, effective_to, content, excerpt, checksum)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  function validated(rows: VersionRow[]): readonly SourceVersionInput[] {
    const versions = rows.map(toVersion);
    try {
      // Construction validates every checksum and identity invariant.
      new SourceRegistry(versions);
    } catch (error) {
      if (error instanceof LegalSourceValidationError) {
        throw new LegalSourceIntegrityError(`persisted source validation failed: ${error.message}`);
      }
      throw error;
    }
    if (versions.some((version) => version.synthetic !== true)) {
      throw new LegalSourceIntegrityError('persisted non-synthetic source is outside MYRA-L1 scope');
    }
    return versions;
  }

  function checkApplicableBounds(count: number, chars: number): void {
    if (count > MAX_APPLICABLE_SOURCES) {
      throw new LegalSourceBoundError('applicable source bound exceeded');
    }
    if (chars > MAX_APPLICABLE_CONTENT_CHARS) {
      throw new LegalSourceBoundError('applicable content bound exceeded');
    }
  }

  // One read transaction gives the preflight and the row read the same snapshot,
  // so oversized payloads are rejected before any content or excerpt is returned.
  const applicableSnapshot = db.transaction((query: ApplicableSourceQuery): VersionRow[] => {
    const size = applicableSize.get(
      query.jurisdiction,
      query.asOf,
      query.asOf,
      MAX_APPLICABLE_SOURCES + 1,
    ) as { count: number; chars: number };
    checkApplicableBounds(size.count, size.chars);
    const rows = applicableVersions.all(
      query.jurisdiction,
      query.asOf,
      query.asOf,
      MAX_APPLICABLE_SOURCES + 1,
    ) as VersionRow[];
    // Recheck in UTF-16 units, the declared unit of the bound, before hashing.
    let chars = 0;
    for (const row of rows) chars += row.content.length + row.excerpt.length;
    checkApplicableBounds(rows.length, chars);
    return rows;
  });

  function validTerms(terms: unknown): readonly string[] {
    if (!Array.isArray(terms) || terms.length < 1 || terms.length > MAX_TERM_SEARCH_TERMS) {
      throw new LegalSourceRepositoryError(`terms must contain 1 to ${MAX_TERM_SEARCH_TERMS} entries`);
    }
    for (const term of terms) {
      if (typeof term !== 'string' || !SEARCH_TERM.test(term)) {
        throw new LegalSourceRepositoryError('terms must be lowercase alphanumeric tokens');
      }
    }
    return terms as readonly string[];
  }

  function validQuery(query: ApplicableSourceQuery): void {
    if (query.jurisdiction !== 'GA' && query.jurisdiction !== 'NE') {
      throw new LegalSourceRepositoryError('jurisdiction must be GA or NE');
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(query.asOf);
    if (match === null) throw new LegalSourceRepositoryError('asOf must be a valid date');
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (
      date.getUTCFullYear() !== Number(match[1]) ||
      date.getUTCMonth() !== Number(match[2]) - 1 ||
      date.getUTCDate() !== Number(match[3])
    ) {
      throw new LegalSourceRepositoryError('asOf must be a valid date');
    }
  }

  return {
    db,

    seed(sources) {
      for (const source of sources) {
        if (source.synthetic !== true) {
          throw new LegalSourceRepositoryError('only synthetic legal sources may be seeded in MYRA-L1');
        }
      }
      // Validate the complete batch before opening a transaction.
      new SourceRegistry(sources);
      const run = db.transaction((batch: readonly SourceVersionInput[]) => {
        let inserted = 0;
        for (const version of batch) {
          insertSource.run(
            version.sourceId,
            version.authority,
            version.officialUrl,
            version.jurisdiction,
            version.synthetic ? 1 : 0,
          );
          const source = readSource.get(version.sourceId) as
            | { source_id: string; authority: string; official_url: string; jurisdiction: string; synthetic: number }
            | undefined;
          if (
            source === undefined ||
            source.authority !== version.authority ||
            source.official_url !== version.officialUrl ||
            source.jurisdiction !== version.jurisdiction ||
            source.synthetic !== (version.synthetic ? 1 : 0)
          ) {
            throw new LegalSourceRepositoryError(`source identity conflict: ${version.sourceId}`);
          }
          try {
            insertVersion.run(
              version.sourceVersionId,
              version.sourceId,
              version.title,
              version.versionLabel,
              version.retrievedAt,
              version.reviewedAt ?? null,
              version.reviewStatus,
              version.effectiveFrom,
              version.effectiveTo,
              version.content,
              version.excerpt,
              version.checksum,
            );
          } catch (error) {
            const code = typeof error === 'object' && error !== null
              ? (error as { code?: unknown }).code
              : undefined;
            if (code === 'SQLITE_CONSTRAINT_PRIMARYKEY' || code === 'SQLITE_CONSTRAINT_UNIQUE') {
              throw new LegalSourceRepositoryError(`duplicate source version: ${version.sourceVersionId}`);
            }
            throw error;
          }
          inserted += 1;
        }
        return inserted;
      });
      try {
        return run(sources);
      } catch (error) {
        if (error instanceof LegalSourceRepositoryError) throw error;
        throw new LegalSourceRepositoryError(
          `seed transaction failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },

    findApplicable(query) {
      validQuery(query);
      try {
        return validated(applicableSnapshot(query));
      } catch (error) {
        if (error instanceof LegalSourceRepositoryError) throw error;
        throw new LegalSourceRepositoryError(
          `applicable lookup failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },

    searchApplicableTerms(query) {
      validQuery(query);
      const terms = validTerms(query.terms);
      let rows: VersionRow[];
      try {
        // Terms travel as one bound JSON parameter; the SQL text is fixed.
        rows = applicableTermVersions.all(
          query.jurisdiction,
          query.asOf,
          query.asOf,
          JSON.stringify(terms.map(likePattern)),
          MAX_TERM_SEARCH_CANDIDATES + 1,
        ) as VersionRow[];
      } catch (error) {
        throw new LegalSourceRepositoryError(
          `term lookup failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      if (rows.length > MAX_TERM_SEARCH_CANDIDATES) {
        throw new LegalSourceRepositoryError('term search candidate bound exceeded');
      }
      return validated(rows);
    },

    getVersion(sourceVersionId) {
      const row = sourceByVersion.get(sourceVersionId) as VersionRow | undefined;
      if (row === undefined) return undefined;
      try {
        const stored = new SourceRegistry([toVersion(row)]).getVersion(sourceVersionId);
        if (stored === undefined || stored.synthetic !== true) {
          throw new LegalSourceIntegrityError('persisted non-synthetic source is outside MYRA-L1 scope');
        }
        return stored;
      } catch (error) {
        if (error instanceof LegalSourceValidationError) {
          throw new LegalSourceIntegrityError(`persisted source validation failed: ${error.message}`);
        }
        throw error;
      }
    },

    all() {
      return validated(allVersions.all() as VersionRow[]);
    },

    close() {
      db.close();
    },
  };
}
