import type { Language } from '../i18n/languages';
import type { CaseEvent, CaseReviewData } from './types';

/** "March 4, 2026" / "4 de marzo de 2026" from an ISO date, with no time-zone drift. */
export function formatDate(iso: string, lang: Language): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(date);
}

/** What the person sees as an event's date: their correction if they made one. */
export const shownDate = (event: CaseEvent): string | null =>
  event.corrected !== null && event.corrected.date !== undefined ? event.corrected.date : event.date;

export const shownLabel = (event: CaseEvent, lang: Language): string =>
  event.corrected?.label ?? (lang === 'es' ? event.labelEs : event.labelEn);

/** Oldest first; an event with no stated date goes last. The order of equal dates is kept. */
export function inDateOrder(events: readonly CaseEvent[]): CaseEvent[] {
  return events
    .map((event, index) => ({ event, index, date: shownDate(event) }))
    .sort((a, b) => {
      if (a.date === b.date) return a.index - b.index;
      if (a.date === null) return 1;
      if (b.date === null) return -1;
      return a.date < b.date ? -1 : 1;
    })
    .map((entry) => entry.event);
}

export function documentTitle(data: CaseReviewData, documentId: string, lang: Language): string {
  const item = data.inventory.find((entry) => entry.id === documentId);
  return item === undefined ? documentId : lang === 'es' ? item.titleEs : item.titleEn;
}

/** A link is made only for an https address; anything else is shown as text. */
export function safeHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
