import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createProgressStore,
  PROGRESS_STEP_IDS,
  type ProgressStore,
} from './progressStore';

const open: Database.Database[] = [];

function harness(now: () => number = () => 1_000): { db: Database.Database; store: ProgressStore } {
  const db = new Database(':memory:');
  open.push(db);
  return { db, store: createProgressStore(db, now) };
}

afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

describe('progress store', () => {
  it('returns all five steps not-started and no resume for a new account', () => {
    const { store } = harness();

    const snapshot = store.read('usr_a');

    expect(snapshot.steps).toEqual(
      PROGRESS_STEP_IDS.map((stepId) => ({ stepId, state: 'not-started' })),
    );
    expect(snapshot.resume).toBeNull();
  });

  it('persists only the explicitly updated step, leaving every other step and the resume unchanged', () => {
    const { store } = harness();

    store.setResume('usr_a', { walkthrough: 'employment-notice', step: 4, documentId: 'fictional-notice-001' }, 1_000);
    const first = store.setStep('usr_a', 'review-documents', 'completed', 1_001);

    expect(first.steps).toEqual([
      { stepId: 'get-started', state: 'not-started' },
      { stepId: 'review-documents', state: 'completed' },
      { stepId: 'build-plan', state: 'not-started' },
      { stepId: 'address-records', state: 'not-started' },
      { stepId: 'next-steps', state: 'not-started' },
    ]);
    expect(first.resume).toEqual({
      walkthrough: 'employment-notice',
      step: 4,
      documentId: 'fictional-notice-001',
    });

    const second = store.setStep('usr_a', 'build-plan', 'in-progress', 1_002);
    expect(second.steps.find((step) => step.stepId === 'review-documents')?.state).toBe('completed');
    expect(second.steps.find((step) => step.stepId === 'build-plan')?.state).toBe('in-progress');
    expect(store.setStep('usr_a', 'review-documents', 'completed', 1_003).steps).toEqual(second.steps);
  });

  it('saves the fixed resume position without completing any step', () => {
    const { store } = harness();

    const snapshot = store.setResume(
      'usr_a',
      { walkthrough: 'employment-notice', step: 5, documentId: 'fictional-notice-001' },
      2_000,
    );

    expect(snapshot.resume).toEqual({
      walkthrough: 'employment-notice',
      step: 5,
      documentId: 'fictional-notice-001',
    });
    expect(snapshot.steps.every((step) => step.state === 'not-started')).toBe(true);
  });

  it('keeps accounts isolated and purges exactly one owner', () => {
    const { store } = harness();

    store.setStep('usr_a', 'get-started', 'completed', 1_000);
    store.setStep('usr_b', 'next-steps', 'in-progress', 1_001);
    store.setResume('usr_a', { walkthrough: 'employment-notice', step: 2, documentId: 'fictional-notice-001' });

    expect(store.read('usr_a').steps[0]?.state).toBe('completed');
    expect(store.read('usr_b').steps[0]?.state).toBe('not-started');
    expect(store.read('usr_b').resume).toBeNull();

    store.purgeOwner('usr_a');

    expect(store.read('usr_a')).toEqual({
      steps: PROGRESS_STEP_IDS.map((stepId) => ({ stepId, state: 'not-started' })),
      resume: null,
    });
    expect(store.read('usr_b').steps[4]?.state).toBe('in-progress');
  });

  it('fails closed on unknown stored step ids or states instead of coercing them', () => {
    const { db, store } = harness();

    db.prepare(
      "INSERT INTO dashboard_progress (owner_id, step_id, state, updated_at) VALUES ('usr_a', 'invented-step', 'completed', 1)",
    ).run();
    expect(() => store.read('usr_a')).toThrow();

    db.prepare("DELETE FROM dashboard_progress WHERE owner_id = 'usr_a'").run();
    db.prepare(
      "INSERT INTO dashboard_progress (owner_id, step_id, state, updated_at) VALUES ('usr_a', 'get-started', 'done', 1)",
    ).run();
    expect(() => store.read('usr_a')).toThrow();
    expect(() => store.setStep('usr_a', 'build-plan', 'in-progress')).toThrow();
  });

  it('stores only the explicitly ticked plan step for one account and subject', () => {
    const { store } = harness();
    const documentSubject = `doc_${'a'.repeat(22)}`;

    expect(store.readPlan('usr_a', 'sample')).toEqual([]);
    expect(store.setPlanStep('usr_a', 'sample', 'keep-original', true, 2_000)).toEqual(['keep-original']);
    expect(store.setPlanStep('usr_a', 'sample', 'court-records', true, 2_001)).toEqual([
      'keep-original',
      'court-records',
    ]);

    expect(store.readPlan('usr_a', 'sample')).toEqual(['keep-original', 'court-records']);
    expect(store.readPlan('usr_a', documentSubject)).toEqual([]);
    expect(store.readPlan('usr_b', 'sample')).toEqual([]);

    expect(store.setPlanStep('usr_a', 'sample', 'keep-original', false, 2_002)).toEqual([
      'court-records',
    ]);
    expect(store.setPlanStep('usr_a', 'sample', 'court-records', false, 2_003)).toEqual([]);
  });

  it('remembers an explicit not-done correction instead of deleting the row', () => {
    const { store } = harness();

    store.setPlanStep('usr_a', 'sample', 'keep-original', true, 2_000);
    store.setPlanStep('usr_a', 'sample', 'save-resource', true, 2_001);

    expect(store.setPlanStep('usr_a', 'sample', 'keep-original', false, 2_002)).toEqual([
      'save-resource',
    ]);
    expect(store.readPlanProgress('usr_a', 'sample')).toEqual({
      done: ['save-resource'],
      notDone: ['keep-original'],
    });
    expect(store.hasDonePlanStep('usr_a')).toBe(true);

    // Ticking it again clears the remembered correction.
    expect(store.setPlanStep('usr_a', 'sample', 'keep-original', true, 2_003)).toEqual([
      'keep-original',
      'save-resource',
    ]);
    expect(store.readPlanProgress('usr_a', 'sample')).toEqual({
      done: ['keep-original', 'save-resource'],
      notDone: [],
    });

    // A not-done correction remains stored even when it was never ticked.
    expect(store.setPlanStep('usr_a', 'sample', 'save-resource', false, 2_004)).toEqual([
      'keep-original',
    ]);
    expect(store.readPlanProgress('usr_a', 'sample')).toEqual({
      done: ['keep-original'],
      notDone: ['save-resource'],
    });
  });

  it('migrates a pre-existing plan table without a done column and keeps old rows as explicit done', () => {
    const db = new Database(':memory:');
    open.push(db);
    db.exec(`
      CREATE TABLE dashboard_plan_progress (
        owner_id TEXT NOT NULL,
        subject TEXT NOT NULL,
        step_id TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (owner_id, subject, step_id)
      );
    `);
    db.prepare(
      "INSERT INTO dashboard_plan_progress (owner_id, subject, step_id, updated_at) VALUES ('usr_a', 'sample', 'keep-original', 1)",
    ).run();

    const store = createProgressStore(db, () => 1_000);

    const columns = db.prepare('PRAGMA table_info(dashboard_plan_progress)').all() as Array<{
      name: string;
    }>;
    expect(columns.some((column) => column.name === 'done')).toBe(true);
    expect(store.readPlan('usr_a', 'sample')).toEqual(['keep-original']);
    expect(store.readPlanProgress('usr_a', 'sample')).toEqual({
      done: ['keep-original'],
      notDone: [],
    });

    // The migrated row can be corrected without losing the subject.
    expect(store.setPlanStep('usr_a', 'sample', 'keep-original', false, 2_000)).toEqual([]);
    expect(store.readPlanProgress('usr_a', 'sample')).toEqual({
      done: [],
      notDone: ['keep-original'],
    });
  });

  it('makes every explicit not-done subject count toward the twenty-subject limit', () => {
    const { store } = harness();
    const subject = (index: number): string => `doc_${index.toString(36).padStart(22, 'd')}`;

    for (let index = 0; index < 20; index += 1) {
      expect(
        store.setPlanStep('usr_a', subject(index), 'send-reply', false),
      ).toEqual([]);
    }
    expect(store.hasDonePlanStep('usr_a')).toBe(false);
    expect(store.readPlanProgress('usr_a', subject(0))).toEqual({
      done: [],
      notDone: ['send-reply'],
    });

    expect(() => store.setPlanStep('usr_a', subject(20), 'keep-original', true)).toThrow(
      'plan-limit-reached',
    );
    expect(() => store.setPlanStep('usr_a', subject(20), 'send-reply', false)).toThrow(
      'plan-limit-reached',
    );
    expect(store.readPlanProgress('usr_a', subject(20))).toEqual({ done: [], notDone: [] });
  });

  it('fails closed on a tampered plan done value', () => {
    const { db, store } = harness();
    store.setPlanStep('usr_a', 'sample', 'keep-original', true);

    db.prepare("UPDATE dashboard_plan_progress SET done = 2 WHERE owner_id = 'usr_a'").run();

    expect(() => store.readPlan('usr_a', 'sample')).toThrow();
    expect(() => store.readPlanProgress('usr_a', 'sample')).toThrow();
    expect(() => store.hasDonePlanStep('usr_a')).toThrow();
    expect(() => store.setPlanStep('usr_a', 'sample', 'court-records', true)).toThrow();
  });

  it('allows at most twenty subjects per account and refuses the twenty-first write', () => {
    const { store } = harness();
    const subject = (index: number): string => `doc_${index.toString(36).padStart(22, 'b')}`;

    for (let index = 0; index < 20; index += 1) {
      expect(store.setPlanStep('usr_a', subject(index), 'keep-original', true)).toEqual([
        'keep-original',
      ]);
    }
    expect(store.readPlan('usr_a', subject(19))).toEqual(['keep-original']);

    expect(() => store.setPlanStep('usr_a', subject(20), 'keep-original', true)).toThrow(
      'plan-limit-reached',
    );
    expect(store.readPlan('usr_a', subject(20))).toEqual([]);
    // An explicit not-done row is a stored subject, so it also cannot create
    // the twenty-first subject. This replaces the previous delete-on-false
    // behaviour, which could not remember a correction.
    expect(() => store.setPlanStep('usr_a', subject(20), 'keep-original', false)).toThrow(
      'plan-limit-reached',
    );
    expect(store.setPlanStep('usr_a', subject(0), 'court-records', true)).toEqual([
      'keep-original',
      'court-records',
    ]);
    expect(store.setPlanStep('usr_b', subject(20), 'keep-original', true)).toEqual([
      'keep-original',
    ]);
  });

  it('purges every plan subject for the owner and leaves another account intact', () => {
    const { store } = harness();
    const documentSubject = `doc_${'c'.repeat(22)}`;
    store.setPlanStep('usr_a', 'sample', 'keep-original', true);
    store.setPlanStep('usr_a', 'sample', 'save-resource', false);
    store.setPlanStep('usr_a', documentSubject, 'court-records', true);
    store.setPlanStep('usr_b', documentSubject, 'court-records', true);

    store.purgeOwner('usr_a');

    expect(store.readPlan('usr_a', 'sample')).toEqual([]);
    expect(store.readPlanProgress('usr_a', 'sample')).toEqual({ done: [], notDone: [] });
    expect(store.readPlan('usr_a', documentSubject)).toEqual([]);
    expect(store.readPlan('usr_b', documentSubject)).toEqual(['court-records']);
  });

  it('fails closed on a tampered resume walkthrough, step or document id', () => {
    const { db, store } = harness();

    store.setResume('usr_a', { walkthrough: 'employment-notice', step: 2, documentId: 'fictional-notice-001' });
    db.prepare("UPDATE dashboard_resume_position SET step = 9 WHERE owner_id = 'usr_a'").run();
    expect(() => store.read('usr_a')).toThrow();

    db.prepare("UPDATE dashboard_resume_position SET step = 2, walkthrough = 'other' WHERE owner_id = 'usr_a'").run();
    expect(() => store.read('usr_a')).toThrow();

    db.prepare(
      "UPDATE dashboard_resume_position SET walkthrough = 'employment-notice', document_id = 'invented' WHERE owner_id = 'usr_a'",
    ).run();
    expect(() => store.read('usr_a')).toThrow();
  });
});
