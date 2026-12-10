import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { loadPrivateKeys, type PrivateKeys } from '../private/crypto';
import {
  createCorrectionStore,
  validateCorrectionInput,
  type CorrectionStore,
} from './corrections';

interface Harness {
  readonly root: string;
  readonly db: Database.Database;
  readonly keys: PrivateKeys;
  readonly store: CorrectionStore;
}

const open: Harness[] = [];

function harness(): Harness {
  const root = mkdtempSync(join(tmpdir(), 'psc-case-review-corrections-'));
  const db = new Database(join(root, 'metadata.sqlite'));
  const keys = loadPrivateKeys(join(root, 'keys'), { allowCreate: true });
  const store = createCorrectionStore({ db, keys, now: () => 1_700_000_000_000 });
  const h = { root, db, keys, store };
  open.push(h);
  return h;
}

afterEach(() => {
  for (const h of open.splice(0)) {
    try {
      h.db.close();
    } catch {
      // already closed
    }
    rmSync(h.root, { recursive: true, force: true });
  }
});

describe('Case Review correction validation', () => {
  it('accepts bounded date, label and note values', () => {
    expect(
      validateCorrectionInput({ date: '2027-03-13', label: 'Hearing moved', note: 'Ask about this.' }),
    ).toEqual({
      ok: true,
      value: { date: '2027-03-13', label: 'Hearing moved', note: 'Ask about this.' },
    });
    expect(validateCorrectionInput({ label: '  Trimmed  ' })).toEqual({
      ok: true,
      value: { label: 'Trimmed' },
    });
  });

  it('rejects malformed bodies, unknown keys, impossible dates and unbounded text', () => {
    const invalid: unknown[] = [
      null,
      [],
      {},
      { date: '2027-13-01' },
      { date: '2027-02-30' },
      { date: '1800-01-01' },
      { date: '03/13/2027' },
      { label: '' },
      { label: 'x'.repeat(121) },
      { note: 'x'.repeat(501) },
      { label: 'Hearing', extra: 'value' },
      { date: null },
      { label: 42 },
    ];
    for (const body of invalid) expect(validateCorrectionInput(body)).toEqual({ ok: false });
  });

  it('rejects control, bidi, SSN-like and card-like text', () => {
    const invalid: unknown[] = [
      { note: 'line\u0000break' },
      { note: 'left\u202eright' },
      { note: 'call 123-45-6789' },
      { note: 'card 4111 1111 1111 1111' },
      { note: 'card 4111111111111111' },
      { label: 'bad\u2066label' },
    ];
    for (const body of invalid) expect(validateCorrectionInput(body)).toEqual({ ok: false });
  });
});

describe('per-account Case Review correction store', () => {
  it('stores an encrypted overlay, reads it back, restores the indexed value and purges by owner', () => {
    const h = harness();
    const stored = h.store.upsert('usr_a', 'case_a', 'ev-notice-hearing-date', {
      date: '2027-03-13',
      label: 'Hearing date corrected',
      note: 'Synthetic note for the demonstration.',
    });
    expect(stored).toMatchObject({
      date: '2027-03-13',
      label: 'Hearing date corrected',
      note: 'Synthetic note for the demonstration.',
      correctedAt: 1_700_000_000_000,
    });

    const row = h.db
      .prepare('SELECT payload, revision FROM case_review_corrections WHERE owner_id = ?')
      .get('usr_a') as { payload: Buffer; revision: number };
    expect(row.revision).toBe(1);
    const raw = row.payload.toString('latin1');
    expect(raw).not.toContain('Synthetic note');
    expect(raw).not.toContain('Hearing date corrected');
    expect(raw).not.toContain('2027-03-13');

    expect(h.store.listForCase('usr_a', 'case_a').get('ev-notice-hearing-date')).toMatchObject({
      date: '2027-03-13',
      label: 'Hearing date corrected',
    });
    // Another account cannot see the overlay.
    expect(h.store.listForCase('usr_b', 'case_a').size).toBe(0);

    const updated = h.store.upsert('usr_a', 'case_a', 'ev-notice-hearing-date', {
      label: 'Second label',
    });
    expect(updated).not.toHaveProperty('note');
    expect(updated).not.toHaveProperty('date');
    expect(
      (h.db.prepare('SELECT revision FROM case_review_corrections').get() as { revision: number })
        .revision,
    ).toBe(2);

    expect(h.store.remove('usr_a', 'case_a', 'ev-notice-hearing-date')).toBe(true);
    expect(h.store.remove('usr_a', 'case_a', 'ev-notice-hearing-date')).toBe(false);
    expect(h.store.listForCase('usr_a', 'case_a').size).toBe(0);

    h.store.upsert('usr_a', 'case_a', 'ev-order-issued', { note: 'Synthetic note.' });
    h.store.purgeOwner('usr_a');
    expect(h.store.listForCase('usr_a', 'case_a').size).toBe(0);
  });
});
