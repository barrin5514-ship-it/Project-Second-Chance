import { lookupDocumentType } from './documents';
import { lookupField } from './forms';
import { lookupControl } from './registry';
import type { AssistCard, AssistLanguage } from './types';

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

/** The card for the earlier correction tool: it names the field it will open. */
export function describeCorrectionCard(field: string, lang: AssistLanguage): string {
  const spec = lookupField(`review.${field}`);
  if (lang === 'es') return `Abrir «${spec?.label.es ?? field}» con las palabras de abajo (sin guardar)`;
  return `Open "${spec?.label.en ?? field}" with the words below (not saved)`;
}

/**
 * One line saying what a stage 2 card will do. The English form is also what
 * Myra is told, so it never repeats the person's own words; the words are
 * shown only on the card. Labels come only from the registries.
 */
export function describeAssistCard(card: AssistCard, lang: AssistLanguage): string {
  const es = lang === 'es';
  switch (card.kind) {
    case 'select-document-type': {
      const type = lookupDocumentType(card.type);
      if (type === undefined) return es ? 'Abrir un ejemplo que no está en la lista' : 'Open an unlisted sample';
      return es
        ? `Abrir el ejemplo «${type.label.es}» en Asistencia con documentos`
        : `Open the sample "${type.label.en}" on Document assistance`;
    }
    case 'propose-field': {
      const field = lookupField(card.field);
      if (field === undefined) return es ? 'Rellenar un campo que no está en la lista (sin guardar)' : 'Fill in an unlisted field (not saved)';
      return es
        ? `Poner las palabras de abajo en «${field.label.es}» (sin guardar)`
        : `Put the words below in "${field.label.en}" (not saved)`;
    }
    case 'save-field': {
      const field = lookupField(card.field);
      if (field === undefined) return es ? 'Guardar un campo que no está en la lista' : 'Save an unlisted field';
      return es
        ? `Guardar la corrección de abajo en «${field.label.es}»`
        : `Save the correction below for "${field.label.en}"`;
    }
    case 'workflow-advance':
      return es ? 'Pasar al siguiente paso del recorrido' : 'Go on to the next step of the walkthrough';
    case 'case-review-open':
      return es
        ? 'Abrir el caso de práctica y guardarlo en su cuenta (datos ficticios)'
        : 'Open the practice case and keep it in your account (fictional data)';
  }
}
