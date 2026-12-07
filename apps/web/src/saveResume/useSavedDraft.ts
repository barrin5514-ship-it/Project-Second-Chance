import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeSessionChange } from '../session/sessionSignal';
import {
  AccountChanged,
  approveDraft,
  Conflict,
  deleteDraft,
  readDraft,
  saveDraft,
  SignedOut,
  withdrawDraftApproval,
  type SavedDraft,
} from './saveResumeClient';

const AUTOSAVE_DELAY_MS = 800;

/** `local` modes keep the editor working without saving anything. */
export type DraftStorage = 'checking' | 'account' | 'signed-out' | 'unavailable';

export interface DraftState {
  readonly storage: DraftStorage;
  readonly text: string;
  /** What the account holds, or null when nothing is saved. */
  readonly saved: SavedDraft | null;
  readonly approved: boolean;
  /** Approval was ticked and the server has not confirmed it yet. */
  readonly approving: boolean;
  readonly saving: boolean;
  readonly failed: boolean;
  /** A newer saved version exists; nothing is overwritten until the user chooses. */
  readonly conflict: SavedDraft | null;
  edit(text: string): void;
  approve(approved: boolean): void;
  retry(): void;
  useSaved(): void;
  keepMine(): void;
  /** Puts the saved text back into an emptied box, unapproved. */
  restore(): void;
  remove(): void;
}

interface View {
  storage: DraftStorage;
  text: string;
  saved: SavedDraft | null;
  approved: boolean;
  approving: boolean;
  saving: boolean;
  failed: boolean;
  conflict: SavedDraft | null;
}

export function useSavedDraft(seed: string | null): DraftState {
  const start = useCallback(
    (text: string): View => ({
      storage: 'checking',
      text,
      saved: null,
      approved: false,
      approving: false,
      saving: false,
      failed: false,
      conflict: null,
    }),
    [],
  );
  const [view, setView] = useState<View>(() => start(seed ?? ''));
  // The latest values, readable from timers and queued requests.
  const latest = useRef(view);
  const update = useCallback((change: Partial<View>) => {
    latest.current = { ...latest.current, ...change };
    setView(latest.current);
  }, []);
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const sessionRef = useRef('');
  const edited = useRef(false);
  // Moves on whenever consent changes, so a slow approval can tell it was taken back.
  const consent = useRef(0);
  // Set while an approval has been sent and not yet answered.
  const takeBack = useRef<(() => void) | null>(null);
  // Answers that belong to an earlier sign-in or an unmounted page are ignored.
  const generation = useRef(0);
  // One request at a time, so each save names the version before it.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<number | undefined>(undefined);
  // The autosave, defined below; the first read may need to start it.
  const saveSoon = useRef<() => void>(() => {});

  const load = useCallback(
    async (current: number) => {
      try {
        const found = await readDraft();
        if (current !== generation.current) return;
        sessionRef.current = found.sessionRef;
        const keepTyping = edited.current;
        update({
          storage: 'account',
          saved: found.draft,
          ...(found.draft === null || keepTyping
            ? {}
            : { text: found.draft.text, approved: found.draft.approved }),
          // Words typed before this answer must not silently replace what was saved.
          ...(keepTyping && found.draft !== null && found.draft.text !== latest.current.text
            ? { conflict: found.draft }
            : {}),
        });
        if (keepTyping && found.draft === null) saveSoon.current();
      } catch (error) {
        if (current !== generation.current) return;
        update({ storage: error instanceof SignedOut ? 'signed-out' : 'unavailable' });
      }
    },
    [update],
  );

  const reload = useCallback(() => {
    generation.current += 1;
    window.clearTimeout(timer.current);
    queue.current = Promise.resolve();
    takeBack.current = null;
    sessionRef.current = '';
    edited.current = false;
    // Forget the previous account's words before asking who is here now.
    latest.current = start(seedRef.current ?? '');
    setView(latest.current);
    void load(generation.current);
  }, [load, start]);

  useEffect(() => {
    void load(generation.current);
    const unsubscribe = subscribeSessionChange(reload);
    return () => {
      unsubscribe();
      generation.current += 1;
      window.clearTimeout(timer.current);
    };
  }, [load, reload]);

  /** Runs an account request after the ones before it, handling every refusal. */
  const enqueue = useCallback(
    (work: (isCurrent: () => boolean) => Promise<void>) => {
      const current = generation.current;
      const isCurrent = () => current === generation.current;
      queue.current = queue.current.then(async () => {
        if (!isCurrent() || latest.current.conflict !== null) return;
        try {
          await work(isCurrent);
        } catch (error) {
          if (!isCurrent()) return;
          if (error instanceof AccountChanged) {
            reload();
          } else if (error instanceof SignedOut) {
            update({ storage: 'signed-out', saving: false, approving: false });
          } else if (error instanceof Conflict) {
            const newer = await readDraft().catch(() => null);
            if (!isCurrent()) return;
            update({ conflict: newer?.draft ?? null, failed: newer?.draft == null, saving: false, approving: false, approved: false });
          } else {
            update({ failed: true, saving: false, approving: false });
          }
        }
      });
    },
    [reload, update],
  );

  /** Removes the approval the account holds, so changed words can never inherit it. */
  const withdraw = useCallback(
    async (isCurrent: () => boolean) => {
      const { saved } = latest.current;
      if (saved === null || !saved.approved) return;
      const stored = await withdrawDraftApproval(sessionRef.current);
      if (isCurrent()) update({ saved: stored });
    },
    [update],
  );

  /** Saves the editor's current text if the account does not already hold it. */
  const persist = useCallback(
    async (isCurrent: () => boolean) => {
      const { text, saved } = latest.current;
      if (text === saved?.text) return;
      // An empty draft is never stored over the saved one, but its approval goes.
      if (text.length === 0) return withdraw(isCurrent);
      update({ saving: true, failed: false });
      const stored = await saveDraft(text, saved?.version ?? null, sessionRef.current);
      if (isCurrent()) update({ saved: stored, saving: false });
    },
    [update, withdraw],
  );

  const scheduleSave = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => enqueue(persist), AUTOSAVE_DELAY_MS);
  }, [enqueue, persist]);

  /** Consent changed: an approval still on its way is taken back without waiting for it. */
  const revokePending = useCallback(() => {
    consent.current += 1;
    takeBack.current?.();
    takeBack.current = null;
  }, []);

  saveSoon.current = scheduleSave;

  const edit = useCallback(
    (text: string) => {
      edited.current = true;
      revokePending();
      update({ text, approved: false, approving: false });
      if (latest.current.storage !== 'account') return;
      // Not delayed with the autosave: the page may be left before it runs.
      if (latest.current.saved?.approved) enqueue(withdraw);
      scheduleSave();
    },
    [enqueue, revokePending, scheduleSave, update, withdraw],
  );

  const approve = useCallback(
    (approved: boolean) => {
      if (approved) consent.current += 1;
      else revokePending();
      const ticket = consent.current;
      if (latest.current.storage !== 'account') {
        update({ approved });
        return;
      }
      window.clearTimeout(timer.current);
      if (!approved) {
        update({ approved: false, approving: false });
        enqueue(withdraw);
        return;
      }
      update({ approving: true });
      enqueue(async (isCurrent) => {
        await persist(isCurrent);
        const { saved, text, approving } = latest.current;
        if (!isCurrent() || ticket !== consent.current || !approving || saved === null || saved.text !== text) return;
        const session = sessionRef.current;
        // Kept for this request alone: a late failure must never touch a newer approval.
        const own: { takeBack?: () => void } = {};
        let stored: SavedDraft | null;
        try {
          stored = await approveDraft(
            saved.version,
            session,
            () => ticket === consent.current,
            (back) => {
              own.takeBack = back;
              takeBack.current = back;
            },
          );
        } catch (error) {
          if (error instanceof Conflict && ticket !== consent.current) {
            // Refused because it had already been taken back. Expected; settled below.
            stored = saved;
          } else {
            // The page will show this as not approved, so the account must not keep it.
            own.takeBack?.();
            throw error;
          }
        } finally {
          if (takeBack.current === own.takeBack) takeBack.current = null;
        }
        if (stored === null) return;
        // Consent may have been taken back while the request was out (unticked,
        // edited, cleared, even if restored). Withdrawn again here because the
        // earlier withdrawal can reach the server before the approval does.
        const revoked = ticket !== consent.current || latest.current.text !== stored.text;
        const settled = revoked ? await withdrawDraftApproval(session) : stored;
        if (isCurrent()) update({ saved: settled, approving: false, approved: !revoked });
      });
    },
    [enqueue, persist, revokePending, update, withdraw],
  );

  const useSaved = useCallback(() => {
    const newer = latest.current.conflict;
    if (newer === null) return;
    edited.current = false;
    update({ text: newer.text, saved: newer, approved: newer.approved, conflict: null, failed: false });
  }, [update]);

  const keepMine = useCallback(() => {
    const newer = latest.current.conflict;
    if (newer === null) return;
    update({ saved: newer, conflict: null, failed: false });
    enqueue(persist);
  }, [enqueue, persist, update]);

  const restore = useCallback(() => {
    const { saved } = latest.current;
    if (saved === null) return;
    window.clearTimeout(timer.current);
    edited.current = false;
    revokePending();
    update({ text: saved.text, approved: false, approving: false });
  }, [revokePending, update]);

  const remove = useCallback(() => {
    window.clearTimeout(timer.current);
    enqueue(async (isCurrent) => {
      await deleteDraft(sessionRef.current);
      if (!isCurrent()) return;
      edited.current = false;
      update({ saved: null, text: seedRef.current ?? '', approved: false, failed: false });
    });
  }, [enqueue, update]);

  return {
    ...view,
    edit,
    approve,
    retry: () => {
      update({ failed: false });
      enqueue(persist);
    },
    useSaved,
    keepMine,
    restore,
    remove,
  };
}
