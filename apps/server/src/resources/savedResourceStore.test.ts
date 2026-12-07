import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { createSavedResourceStore } from './savedResourceStore';

const open: Database.Database[] = [];

function store(now: () => number = () => 1_000) {
  const db = new Database(':memory:');
  open.push(db);
  return createSavedResourceStore(db, now);
}

afterEach(() => {
  for (const db of open.splice(0)) db.close();
});

describe('saved resource store', () => {
  it('saves idempotently, lists newest first, and purges exactly one owner', () => {
    const saved = store();

    expect(saved.save('usr_a', 'off-ga-dol', 1_000)).toBe(true);
    expect(saved.save('usr_a', 'off-ga-dol', 2_000)).toBe(false);
    expect(saved.get('usr_a', 'off-ga-dol')).toEqual({ sourceId: 'off-ga-dol', savedAt: 1_000 });
    expect(saved.save('usr_a', 'off-hud-rental', 3_000)).toBe(true);
    expect(saved.save('usr_a', 'off-ga-dca', 3_000)).toBe(true);
    expect(saved.list('usr_a')).toEqual([
      { sourceId: 'off-ga-dca', savedAt: 3_000 },
      { sourceId: 'off-hud-rental', savedAt: 3_000 },
      { sourceId: 'off-ga-dol', savedAt: 1_000 },
    ]);

    expect(saved.save('usr_b', 'off-ga-dol', 4_000)).toBe(true);
    saved.purgeOwner('usr_a');

    expect(saved.list('usr_a')).toEqual([]);
    expect(saved.list('usr_b')).toEqual([{ sourceId: 'off-ga-dol', savedAt: 4_000 }]);
    expect(saved.remove('usr_b', 'off-ga-dol')).toBe(true);
    expect(saved.remove('usr_b', 'off-ga-dol')).toBe(false);
  });
});
