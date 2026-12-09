import { describe, expect, it } from 'vitest';
import { describeAssistAction } from './describe';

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
