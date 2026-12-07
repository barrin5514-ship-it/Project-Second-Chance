/**
 * Transcript for a live conversation. Myra's speech arrives in pieces while she
 * talks and again as a history once she stops; typed messages are known only to
 * this app. Entries are matched by id so neither source erases the other.
 */
export interface Caption {
  readonly id: string;
  readonly role: 'user' | 'myra';
  readonly text: string;
}

export const MAX_CAPTION_TEXT = 2000;
const MAX_CAPTIONS = 30;
const TYPED_PREFIX = 'typed-';

export function typedCaption(text: string, now: number): Caption {
  return { id: TYPED_PREFIX + String(now), role: 'user', text };
}

/** Replace the entry with the same id, or add it at the end. */
export function mergeCaptions(current: readonly Caption[], incoming: readonly Caption[]): Caption[] {
  const result = [...current];
  for (const caption of incoming) {
    let at = result.findIndex((item) => item.id === caption.id);
    // If the provider sends a typed message back, show it once.
    if (at < 0 && caption.role === 'user') {
      at = result.findIndex((item) => item.id.startsWith(TYPED_PREFIX) && item.text === caption.text);
    }
    if (at < 0) result.push(caption);
    else result[at] = caption;
  }
  return result.slice(-MAX_CAPTIONS);
}
