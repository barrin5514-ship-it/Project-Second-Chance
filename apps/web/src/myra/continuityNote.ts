import { detectUrgentConcern } from '../safety/detectUrgentConcern';
import { LIVE_SECTIONS } from './liveJourneyActions';
import type { Caption } from './liveCaptions';

/** How long a note may wait in memory before it is dropped. */
export const CONTINUITY_TTL_MS = 10 * 60 * 1000;
export const CONTINUITY_NOTE_PREFIX = 'App note, not spoken by the person:';
const MAX_NOTE_CHARS = 1000;
const MAX_WORDS_SHARED = 3;
const MAX_WORDS_EACH = 200;

export type ContinuityEnd = 'limit' | 'quiet' | 'hidden' | 'connection' | 'provider' | 'usage' | null;

export interface ContinuityInput {
  readonly pageName: string | null;
  readonly draftOpen: boolean;
  readonly endedBy: ContinuityEnd;
  /** The person's own words, only when they chose to share them. */
  readonly said: readonly string[];
}

/** The app section for an address, longest path first. Null when it is none of them. */
export function currentPageName(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const sections = Object.values(LIVE_SECTIONS).sort((a, b) => b.path.length - a.path.length);
  const match = sections.find((section) => clean === section.path || clean.startsWith(`${section.path}/`));
  return match?.label ?? null;
}

const ENDINGS: Record<Exclude<ContinuityEnd, null>, string> = {
  limit: 'ended at its time limit',
  quiet: 'ended after a quiet spell',
  hidden: 'ended while the page was in the background',
  connection: 'ended when the connection was lost',
  provider: 'was ended by the avatar provider',
  usage: 'ended at a usage limit',
};

/** The person's last few own words that are safe to carry over. */
export function pickRecentUserWords(captions: readonly Caption[]): string[] {
  return captions
    .filter((caption) => caption.role === 'user')
    .map((caption) => caption.text.trim().slice(0, MAX_WORDS_EACH))
    .filter(
      (text) =>
        text.length > 0 && !text.startsWith(CONTINUITY_NOTE_PREFIX) && detectUrgentConcern(text) === null,
    )
    .slice(-MAX_WORDS_SHARED);
}

/**
 * The exact text that would be sent to Myra. Null when the note would touch an
 * urgent concern: then nothing is offered at all.
 */
export function buildContinuityNote(input: ContinuityInput): string | null {
  const head = `${CONTINUITY_NOTE_PREFIX} the person is continuing an earlier conversation with you that ${
    input.endedBy === null ? 'ended' : ENDINGS[input.endedBy]
  }.`;
  const where = [
    input.pageName !== null ? `They are on the "${input.pageName}" page.` : '',
    input.draftOpen ? 'The draft box is open.' : '',
  ].filter((part) => part.length > 0);
  const tail = 'Welcome them back in one short sentence, remind them you are an AI guide, and ask what they would like to do next.';
  let said = input.said.filter((text) => text.length > 0 && detectUrgentConcern(text) === null);
  // Too long: leave out the oldest words first, never cut one in half.
  for (;;) {
    const shared =
      said.length > 0
        ? [`They chose to share some of their own words from before: ${said.map((text) => `"${text}"`).join('; ')}.`]
        : [];
    const note = [head, ...where, ...shared, tail].join(' ');
    if (note.length <= MAX_NOTE_CHARS) return detectUrgentConcern(note) === null ? note : null;
    if (said.length === 0) return null;
    said = said.slice(1);
  }
}
