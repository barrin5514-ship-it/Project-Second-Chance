import { useCallback, useEffect, useRef, useState } from 'react';
import type { Caption } from './liveCaptions';
import { isDraftEditorOpen } from './liveJourneyActions';
import {
  buildContinuityNote,
  CONTINUITY_TTL_MS,
  currentPageName,
  pickRecentUserWords,
  type ContinuityEnd,
} from './continuityNote';

interface Snapshot {
  readonly pageName: string | null;
  readonly draftOpen: boolean;
  readonly endedBy: ContinuityEnd;
  readonly recentWords: readonly string[];
}

/**
 * The optional note for Myra after a conversation ended. Everything here lives
 * in React state and refs only: never localStorage, sessionStorage or the
 * server. The note is dropped after 10 minutes, on a sign-in change, when the
 * page is left, and at once if anything urgent comes up. It is sent only if the
 * person ticked "Send this note to Myra", only after the new session is ready.
 */
export function useContinuity(options: {
  phase: string;
  sessionReady: boolean;
  urgentActive: boolean;
  captions: readonly Caption[];
  endedBy: ContinuityEnd;
  /** Sends the note to the live session; false when it could not be sent. */
  send: (note: string) => boolean;
  /** Called after the note was sent (the app's scripted greeting is then skipped). */
  onSent: () => void;
}) {
  const { phase, sessionReady, urgentActive, captions, endedBy } = options;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [includeSaid, setIncludeSaid] = useState(false);
  const [sendIt, setSendIt] = useState(false);
  const pendingRef = useRef<{ note: string; at: number } | null>(null);
  const urgentRef = useRef(urgentActive);
  urgentRef.current = urgentActive;
  const sendRef = useRef(options.send);
  sendRef.current = options.send;
  const onSentRef = useRef(options.onSent);
  onSentRef.current = options.onSent;

  const discardDraft = useCallback(() => {
    setSnapshot(null);
    setIncludeSaid(false);
    setSendIt(false);
  }, []);
  /** Drops the note whether it is still being read or already waiting to be sent. */
  const discard = useCallback(() => {
    discardDraft();
    pendingRef.current = null;
  }, [discardDraft]);

  const note =
    snapshot === null
      ? null
      : buildContinuityNote({
          pageName: snapshot.pageName,
          draftOpen: snapshot.draftOpen,
          endedBy: snapshot.endedBy,
          said: includeSaid ? snapshot.recentWords : [],
        });

  /** Reads the page and (only to offer) the person's recent words, at the moment of asking. */
  const begin = useCallback(() => {
    setIncludeSaid(false);
    setSendIt(false);
    setSnapshot({
      pageName: currentPageName(window.location.pathname),
      draftOpen: isDraftEditorOpen(),
      endedBy,
      recentWords: pickRecentUserWords(captions),
    });
  }, [captions, endedBy]);

  /** Called when the person presses Start: a ticked note is now waiting for the new session. */
  const takeForStart = useCallback(() => {
    if (snapshot !== null && sendIt && note !== null && !urgentRef.current) {
      pendingRef.current = { note, at: Date.now() };
    }
    discardDraft();
  }, [discardDraft, note, sendIt, snapshot]);

  // Anything urgent drops it at once, even a note already waiting to be sent.
  useEffect(() => {
    if (urgentActive) discard();
  }, [urgentActive, discard]);

  // The offer exists only while the ended conversation is on screen.
  useEffect(() => {
    if (phase !== 'stopped') discardDraft();
  }, [phase, discardDraft]);

  // A note waiting to be sent does not survive the new session ending or failing.
  useEffect(() => {
    if (phase === 'stopped' || phase === 'error' || phase === 'idle') pendingRef.current = null;
  }, [phase]);

  // Ten minutes at most.
  useEffect(() => {
    if (snapshot === null) return undefined;
    const timer = window.setTimeout(discard, CONTINUITY_TTL_MS);
    return () => window.clearTimeout(timer);
  }, [snapshot, discard]);

  // Leaving the page.
  useEffect(() => {
    window.addEventListener('pagehide', discard);
    return () => window.removeEventListener('pagehide', discard);
  }, [discard]);

  // Sent once, and only after the new session reports ready.
  useEffect(() => {
    if (phase !== 'live' || !sessionReady) return;
    const pending = pendingRef.current;
    if (pending === null) return;
    pendingRef.current = null;
    if (urgentRef.current || Date.now() - pending.at > CONTINUITY_TTL_MS) return;
    if (sendRef.current(pending.note)) onSentRef.current();
  }, [phase, sessionReady]);

  return {
    open: snapshot !== null,
    note,
    hasWords: snapshot !== null && snapshot.recentWords.length > 0,
    includeSaid,
    sendIt,
    begin,
    cancel: discardDraft,
    discard,
    takeForStart,
    setIncludeSaid,
    setSendIt,
  };
}
