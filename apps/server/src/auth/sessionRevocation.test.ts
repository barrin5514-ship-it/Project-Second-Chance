import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteSessionStore } from './sessionStore';

const databases: Database.Database[] = [];

function store() {
  const db = new Database(':memory:');
  databases.push(db);
  return { db, sessions: new SqliteSessionStore({ db, now: () => 1_700_000_000_000, pruneIntervalMs: 0 }) };
}

function save(sessions: SqliteSessionStore, sid: string, userId: string | null, expiresAt = 1_900_000_000_000) {
  sessions.set(sid, {
    cookie: { expires: new Date(expiresAt) },
    ...(userId === null ? {} : { passport: { user: userId } }),
  } as never);
}

afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

describe('global session revocation primitive', () => {
  it('destroys every session for one account and leaves other accounts intact', () => {
    const { db, sessions } = store();
    save(sessions, 'sid-a1', 'usr_a');
    save(sessions, 'sid-a2', 'usr_a');
    save(sessions, 'sid-b1', 'usr_b');
    save(sessions, 'sid-anon', null);
    expect(sessions.destroyAllForUser?.('usr_a')).toBe(2);
    const rows = db.prepare('SELECT sid FROM auth_sessions ORDER BY sid').all() as Array<{ sid: string }>;
    expect(rows.map((row) => row.sid)).toEqual(['sid-anon', 'sid-b1']);
  });

  it('propagates database deletion failures instead of reporting success', () => {
    const { db, sessions } = store();
    save(sessions, 'sid-a1', 'usr_a');
    db.exec("CREATE TRIGGER fail_session_delete BEFORE DELETE ON auth_sessions BEGIN SELECT RAISE(ABORT, 'injected'); END;");
    expect(() => sessions.destroyAllForUser?.('usr_a')).toThrow();
    expect(db.prepare('SELECT sid FROM auth_sessions').all()).toEqual([{ sid: 'sid-a1' }]);
  });
  it('is idempotent and never destroys sessions on parse failures', () => {
    const { db, sessions } = store();
    save(sessions, 'sid-a1', 'usr_a');
    db.prepare('INSERT INTO auth_sessions (sid, sess, expires_at) VALUES (?, ?, ?)').run(
      'sid-corrupt',
      '{not-json',
      1_900_000_000_000,
    );
    expect(sessions.destroyAllForUser?.('usr_a')).toBe(1);
    expect(sessions.destroyAllForUser?.('usr_a')).toBe(0);
    expect(db.prepare('SELECT sid FROM auth_sessions ORDER BY sid').all()).toEqual([
      { sid: 'sid-corrupt' },
    ]);
  });
});
