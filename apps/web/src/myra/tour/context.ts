/**
 * What Myra is told, through the existing silent addContext path, about the
 * tour. She is told a stop only after the app verified it, and told to narrate
 * only that stop. She is told nothing when the session itself ended, and
 * nothing about urgent help (the panel's own urgent message covers spoken
 * words, and typed words are never passed to the provider).
 */
import type { TourEvent } from './controller';

const LANGUAGE = { en: 'English', es: 'Spanish' } as const;

export function tourContext(event: TourEvent): string | null {
  if (event.type === 'verified') {
    return `Tour stop ${event.index + 1} of ${event.total} ("${event.title}") is open and the app verified it. Narrate only this stop, in your own short words and in the person's language, using this ${LANGUAGE[event.language]} text: "${event.narration}" Do not describe other parts of the screen or later stops, do not read the text word for word, and do not say a stop is open until the app tells you so.`;
  }
  switch (event.reason) {
    case 'completed':
      return 'The tour is finished. Nothing was changed on any page. Do not describe more stops.';
    case 'stopped':
      return 'The person stopped the tour. Nothing was changed. Do not describe any more stops.';
    case 'guidance-off':
      return 'The person turned guidance off, so the tour stopped. Nothing was changed. Do not describe any more stops.';
    case 'failed':
      return `The tour stopped at stop ${event.atStop ?? ''} because the app could not confirm it. ${event.detail ?? ''} Nothing after it was shown. Do not say that stop or any later stop was shown.`.replace(/\s+/g, ' ');
    default:
      return null;
  }
}
