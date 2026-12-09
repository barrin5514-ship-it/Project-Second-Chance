import { lookupControl } from './registry';
import type { AssistLanguage } from './types';

/**
 * One line saying what a control request will do. The English form is also
 * what Myra is told, so it stays English; the Spanish form is for the card.
 * A label comes only from the registry.
 */
export function describeAssistAction(action: { type: string; control: string }, lang: AssistLanguage): string {
  const spec = lookupControl(action.control);
  const verb = action.type === 'highlight-control' ? { en: 'Point at', es: 'Señalar' } : { en: 'Press', es: 'Pulsar' };
  if (spec === undefined) return `${verb.en} an unlisted control`;
  return lang === 'es'
    ? `${verb.es} «${spec.label.es}» en esta página`
    : `${verb.en} "${spec.label.en}" on this page`;
}
