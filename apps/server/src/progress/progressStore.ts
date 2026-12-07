import type Database from 'better-sqlite3';

export const PROGRESS_STEP_IDS = [
  'get-started',
  'review-documents',
  'build-plan',
  'address-records',
  'next-steps',
] as const;

export type ProgressStepId = (typeof PROGRESS_STEP_IDS)[number];

export const PROGRESS_STATES = ['not-started', 'in-progress', 'completed'] as const;

export type ProgressState = (typeof PROGRESS_STATES)[number];

/**
 * Fixed allow-list for the personalized action plan. It must contain exactly
 * the step ids `apps/web/src/dashboard/planSteps.ts` can produce: the three
 * general steps, one `check-details`, `find-<FieldKey>` for each of the eight
 * field keys, `read-pages`, `compare-dates`, and the five review-load states.
 */
export const PLAN_STEP_IDS = [
  'keep-original',
  'court-records',
  'qualified-help',
  'check-details',
  'find-document-type',
  'find-pre-adverse-notice-marker',
  'find-adverse-notice-marker',
  'find-case-number',
  'find-court-name',
  'find-organization-name',
  'find-stated-date',
  'find-quoted-passage',
  'read-pages',
  'compare-dates',
  'start-review',
  'rerun-review',
  'read-yourself',
  'manual-entry',
  'review-unavailable',
  'prepare-reply',
  'save-resource',
  'send-reply',
  'attend-court',
] as const;

export type PlanStepId = (typeof PLAN_STEP_IDS)[number];

export const PLAN_SAMPLE_SUBJECT = 'sample' as const;

export const MAX_PLAN_SUBJECTS = 20;

const PLAN_SUBJECT_PATTERN = /^doc_[A-Za-z0-9_-]{22}$/;

/** The account already has the maximum number of stored plan subjects. */
export class PlanProgressLimitError extends Error {
  constructor() {
    super('plan-limit-reached');
    this.name = 'PlanProgressLimitError';
  }
}

export function isPlanSubject(value: unknown): value is string {
  return value === PLAN_SAMPLE_SUBJECT || (typeof value === 'string' && PLAN_SUBJECT_PATTERN.test(value));
}

export function isPlanStepId(value: unknown): value is PlanStepId {
  return typeof value === 'string' && (PLAN_STEP_IDS as readonly string[]).includes(value);
}

export const RESUME_WALKTHROUGH = 'employment-notice' as const;

export const RESUME_DOCUMENT_IDS = ['fictional-notice-001'] as const;

export type ResumeDocumentId = (typeof RESUME_DOCUMENT_IDS)[number];

export const RESUME_MIN_STEP = 1;
export const RESUME_MAX_STEP = 5;

export interface ProgressStep {
  readonly stepId: ProgressStepId;
  readonly state: ProgressState;
}

export interface ResumePosition {
  readonly walkthrough: typeof RESUME_WALKTHROUGH;
  readonly step: number;
  readonly documentId: ResumeDocumentId;
}

export interface ProgressSnapshot {
  readonly steps: ProgressStep[];
  readonly resume: ResumePosition | null;
}

/** Explicit plan ticks and explicit not-done corrections are stored separately. */
export interface PlanProgressLists {
  readonly done: PlanStepId[];
  readonly notDone: PlanStepId[];
}

export interface ProgressStore {
  read(ownerId: string): ProgressSnapshot;
  /** Dashboard step ids the person explicitly set (including explicit not-started). */
  explicitStepIds(ownerId: string): ProgressStepId[];
  setStep(ownerId: string, stepId: ProgressStepId, state: ProgressState, at?: number): ProgressSnapshot;
  setResume(ownerId: string, resume: ResumePosition, at?: number): ProgressSnapshot;
  readPlan(ownerId: string, subject: string): PlanStepId[];
  readPlanProgress(ownerId: string, subject: string): PlanProgressLists;
  /** True when any subject has at least one explicit done tick. */
  hasDonePlanStep(ownerId: string): boolean;
  setPlanStep(
    ownerId: string,
    subject: string,
    stepId: PlanStepId,
    done: boolean,
    at?: number,
  ): PlanStepId[];
  purgeOwner(ownerId: string): void;
}

const STEP_IDS: ReadonlySet<string> = new Set(PROGRESS_STEP_IDS);
const STATES: ReadonlySet<string> = new Set(PROGRESS_STATES);
const DOCUMENT_IDS: ReadonlySet<string> = new Set(RESUME_DOCUMENT_IDS);

export function isProgressStepId(value: unknown): value is ProgressStepId {
  return typeof value === 'string' && STEP_IDS.has(value);
}

export function isProgressState(value: unknown): value is ProgressState {
  return typeof value === 'string' && STATES.has(value);
}

export function isResumeDocumentId(value: unknown): value is ResumeDocumentId {
  return typeof value === 'string' && DOCUMENT_IDS.has(value);
}

export function isResumeStep(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= RESUME_MIN_STEP &&
    value <= RESUME_MAX_STEP
  );
}

/** Stored values outside the fixed enums are tampered data, never coerced. */
function integrityFailure(): Error {
  return new Error('progress-integrity-failure');
}

interface StepRow {
  step_id: string;
  state: string;
}

interface ResumeRow {
  walkthrough: string;
  step: number;
  document_id: string;
}

interface PlanStepRow {
  step_id: string;
  done: number;
}

interface PlanSubjectCountRow {
  count: number;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS dashboard_progress (
    owner_id TEXT NOT NULL,
    step_id TEXT NOT NULL,
    state TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (owner_id, step_id)
  );
  CREATE TABLE IF NOT EXISTS dashboard_resume_position (
    owner_id TEXT PRIMARY KEY,
    walkthrough TEXT NOT NULL,
    step INTEGER NOT NULL,
    document_id TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS dashboard_plan_progress (
    owner_id TEXT NOT NULL,
    subject TEXT NOT NULL,
    step_id TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (owner_id, subject, step_id)
  );
`;

interface SchemaColumn {
  readonly name: string;
}

/**
 * The plan table predates explicit not-done corrections. Existing rows are
 * ticks, so they migrate to done = 1; the added column gives "the person said
 * this is not done" its own durable row instead of deleting it.
 */
function migratePlanSchema(db: Database.Database): void {
  const columns = db.prepare('PRAGMA table_info(dashboard_plan_progress)').all() as SchemaColumn[];
  if (!columns.some((column) => column.name === 'done')) {
    db.exec(
      'ALTER TABLE dashboard_plan_progress ADD COLUMN done INTEGER NOT NULL DEFAULT 1',
    );
  }
  // A partially migrated/nullable column would otherwise make every old row
  // fail the done(0|1) integrity check. Old rows were ticks.
  db.exec('UPDATE dashboard_plan_progress SET done = 1 WHERE done IS NULL');
}

export function createProgressStore(
  db: Database.Database,
  now: () => number = Date.now,
): ProgressStore {
  db.exec(SCHEMA);
  migratePlanSchema(db);
  const selectSteps = db.prepare(
    'SELECT step_id, state FROM dashboard_progress WHERE owner_id = ?',
  );
  const selectResume = db.prepare(
    'SELECT walkthrough, step, document_id FROM dashboard_resume_position WHERE owner_id = ?',
  );
  const upsertStep = db.prepare(`
    INSERT INTO dashboard_progress (owner_id, step_id, state, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (owner_id, step_id)
    DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at
  `);
  const upsertResume = db.prepare(`
    INSERT INTO dashboard_resume_position (owner_id, walkthrough, step, document_id, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (owner_id)
    DO UPDATE SET
      walkthrough = excluded.walkthrough,
      step = excluded.step,
      document_id = excluded.document_id,
      updated_at = excluded.updated_at
  `);
  const selectPlanSteps = db.prepare(
    'SELECT step_id, done FROM dashboard_plan_progress WHERE owner_id = ? AND subject = ?',
  );
  const selectAllPlanSteps = db.prepare(
    'SELECT step_id, done FROM dashboard_plan_progress WHERE owner_id = ?',
  );
  const selectPlanStep = db.prepare(
    'SELECT 1 AS present FROM dashboard_plan_progress WHERE owner_id = ? AND subject = ? AND step_id = ?',
  );
  const selectPlanSubject = db.prepare(
    'SELECT 1 AS present FROM dashboard_plan_progress WHERE owner_id = ? AND subject = ? LIMIT 1',
  );
  const countPlanSubjects = db.prepare(
    'SELECT COUNT(DISTINCT subject) AS count FROM dashboard_plan_progress WHERE owner_id = ?',
  );
  const upsertPlanStep = db.prepare(`
    INSERT INTO dashboard_plan_progress (owner_id, subject, step_id, done, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (owner_id, subject, step_id)
    DO UPDATE SET done = excluded.done, updated_at = excluded.updated_at
  `);
  const removeSteps = db.prepare('DELETE FROM dashboard_progress WHERE owner_id = ?');
  const removeResume = db.prepare('DELETE FROM dashboard_resume_position WHERE owner_id = ?');
  const removePlan = db.prepare('DELETE FROM dashboard_plan_progress WHERE owner_id = ?');
  const writePlanStep = db.transaction(
    (ownerId: string, subject: string, stepId: PlanStepId, done: boolean, at: number): void => {
      // A correction is a stored row too, so it creates a subject and counts
      // toward the same fixed limit as a done tick.
      if (
        selectPlanStep.get(ownerId, subject, stepId) === undefined &&
        selectPlanSubject.get(ownerId, subject) === undefined
      ) {
        const stored = countPlanSubjects.get(ownerId) as PlanSubjectCountRow;
        if (stored.count >= MAX_PLAN_SUBJECTS) throw new PlanProgressLimitError();
      }
      upsertPlanStep.run(ownerId, subject, stepId, done ? 1 : 0, at);
    },
  );

  function planRows(ownerId: string, subject: string): PlanStepRow[] {
    if (!isPlanSubject(subject)) throw integrityFailure();
    return selectPlanSteps.all(ownerId, subject) as PlanStepRow[];
  }

  /** Validates every stored row before exposing either explicit list. */
  function readPlanProgress(ownerId: string, subject: string): PlanProgressLists {
    const done = new Set<PlanStepId>();
    const notDone = new Set<PlanStepId>();
    for (const row of planRows(ownerId, subject)) {
      if (!isPlanStepId(row.step_id) || (row.done !== 0 && row.done !== 1)) {
        throw integrityFailure();
      }
      (row.done === 1 ? done : notDone).add(row.step_id);
    }
    return {
      done: PLAN_STEP_IDS.filter((stepId) => done.has(stepId)),
      notDone: PLAN_STEP_IDS.filter((stepId) => notDone.has(stepId)),
    };
  }

  function readPlan(ownerId: string, subject: string): PlanStepId[] {
    return readPlanProgress(ownerId, subject).done;
  }

  function hasDonePlanStep(ownerId: string): boolean {
    for (const row of selectAllPlanSteps.all(ownerId) as PlanStepRow[]) {
      if (!isPlanStepId(row.step_id) || (row.done !== 0 && row.done !== 1)) {
        throw integrityFailure();
      }
      if (row.done === 1) return true;
    }
    return false;
  }

  function explicitStepIds(ownerId: string): ProgressStepId[] {
    const explicit = new Set<ProgressStepId>();
    for (const row of selectSteps.all(ownerId) as StepRow[]) {
      if (!isProgressStepId(row.step_id) || !isProgressState(row.state)) {
        throw integrityFailure();
      }
      explicit.add(row.step_id);
    }
    return PROGRESS_STEP_IDS.filter((stepId) => explicit.has(stepId));
  }

  function read(ownerId: string): ProgressSnapshot {
    const states = new Map<ProgressStepId, ProgressState>();
    for (const row of selectSteps.all(ownerId) as StepRow[]) {
      if (!isProgressStepId(row.step_id) || !isProgressState(row.state)) {
        throw integrityFailure();
      }
      states.set(row.step_id, row.state);
    }

    let resume: ResumePosition | null = null;
    const resumeRow = selectResume.get(ownerId) as ResumeRow | undefined;
    if (resumeRow !== undefined) {
      if (
        resumeRow.walkthrough !== RESUME_WALKTHROUGH ||
        !isResumeStep(resumeRow.step) ||
        !isResumeDocumentId(resumeRow.document_id)
      ) {
        throw integrityFailure();
      }
      resume = {
        walkthrough: RESUME_WALKTHROUGH,
        step: resumeRow.step,
        documentId: resumeRow.document_id,
      };
    }

    return {
      steps: PROGRESS_STEP_IDS.map((stepId) => ({
        stepId,
        state: states.get(stepId) ?? 'not-started',
      })),
      resume,
    };
  }

  return {
    read,
    explicitStepIds,
    readPlan,
    readPlanProgress,
    hasDonePlanStep,
    setPlanStep(ownerId, subject, stepId, done, at = now()) {
      if (!isPlanSubject(subject) || !isPlanStepId(stepId) || typeof done !== 'boolean') {
        throw integrityFailure();
      }
      // Validate the subject's stored rows before writing, so tampered data
      // fails closed without adding a new row first.
      readPlan(ownerId, subject);
      writePlanStep(ownerId, subject, stepId, done, at);
      return readPlan(ownerId, subject);
    },
    setStep(ownerId, stepId, state, at = now()) {
      if (!isProgressStepId(stepId) || !isProgressState(state)) throw integrityFailure();
      upsertStep.run(ownerId, stepId, state, at);
      return read(ownerId);
    },
    setResume(ownerId, resume, at = now()) {
      if (
        resume.walkthrough !== RESUME_WALKTHROUGH ||
        !isResumeStep(resume.step) ||
        !isResumeDocumentId(resume.documentId)
      ) {
        throw integrityFailure();
      }
      upsertResume.run(ownerId, RESUME_WALKTHROUGH, resume.step, resume.documentId, at);
      return read(ownerId);
    },
    purgeOwner(ownerId) {
      db.transaction(() => {
        removeSteps.run(ownerId);
        removeResume.run(ownerId);
        removePlan.run(ownerId);
      })();
    },
  };
}
