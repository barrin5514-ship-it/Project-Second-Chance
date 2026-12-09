import { describe, expect, it } from 'vitest';
import { describeAssistAction, describeAssistCard } from './describe';

describe('describing a requested control action', () => {
  it('says in English what will be done, naming the control', () => {
    expect(describeAssistAction({ type: 'highlight-control', control: 'nav.action-plan' }, 'en')).toBe(
      'Point at "Action plan in the menu" on this page',
    );
    expect(describeAssistAction({ type: 'press-control', control: 'privacy.clear-preview' }, 'en')).toBe(
      'Press "Clear the demonstration data button" on this page',
    );
  });

  it('says it in Spanish for the person to read', () => {
    expect(describeAssistAction({ type: 'highlight-control', control: 'nav.action-plan' }, 'es')).toBe(
      'Señalar «Plan de acción en el menú» en esta página',
    );
    expect(describeAssistAction({ type: 'press-control', control: 'privacy.clear-preview' }, 'es')).toBe(
      'Pulsar «Botón para borrar los datos de demostración» en esta página',
    );
  });

  it('never makes up a label for an id that is not listed', () => {
    expect(describeAssistAction({ type: 'press-control', control: 'made.up' }, 'en')).toBe('Press an unlisted control');
  });
});

describe('describing a stage 2 card', () => {
  it('says in English what a sample document request will do', () => {
    expect(describeAssistCard({ kind: 'select-document-type', type: 'court_hearing_notice' }, 'en')).toBe(
      'Open the sample "Court Hearing Notice (Fictional)" on Document assistance',
    );
  });

  it('says in English that a proposed field value is not saved, without repeating the words', () => {
    const text = describeAssistCard({ kind: 'propose-field', field: 'review.court-name', text: 'Fictional County Court' }, 'en');
    expect(text).toBe('Put the words below in "Court name" (not saved)');
    expect(text).not.toContain('Fictional County Court');
  });

  it('says a save is a save, naming the field', () => {
    expect(describeAssistCard({ kind: 'save-field', field: 'review.case-number', text: '2026-CR-1' }, 'en')).toBe(
      'Save the correction below for "Case or reference number"',
    );
  });

  it('describes moving a walkthrough on', () => {
    expect(describeAssistCard({ kind: 'workflow-advance' }, 'en')).toBe('Go on to the next step of the walkthrough');
  });

  it('says it all in Spanish for the person to read', () => {
    expect(describeAssistCard({ kind: 'select-document-type', type: 'reentry_document' }, 'es')).toBe(
      'Abrir el ejemplo «Aviso de cita de reintegración (ficticio)» en Asistencia con documentos',
    );
    expect(describeAssistCard({ kind: 'propose-field', field: 'review.court-name', text: 'x' }, 'es')).toBe(
      'Poner las palabras de abajo en «Nombre del tribunal» (sin guardar)',
    );
    expect(describeAssistCard({ kind: 'save-field', field: 'review.case-number', text: 'x' }, 'es')).toBe(
      'Guardar la corrección de abajo en «Número de caso o de referencia»',
    );
    expect(describeAssistCard({ kind: 'workflow-advance' }, 'es')).toBe('Pasar al siguiente paso del recorrido');
  });

  it('never makes up a name for an unlisted type or field', () => {
    expect(describeAssistCard({ kind: 'select-document-type', type: 'made_up' }, 'en')).toBe('Open an unlisted sample');
    expect(describeAssistCard({ kind: 'propose-field', field: 'made.up', text: 'x' }, 'en')).toBe('Fill in an unlisted field (not saved)');
  });
});
