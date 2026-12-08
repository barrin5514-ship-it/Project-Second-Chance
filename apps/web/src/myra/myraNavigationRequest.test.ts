/**
 * Observed live on 2026-12-07: asked to open the action plan, Myra said she was
 * opening it but the provider sent no tool call, so nothing happened. The app
 * therefore recognises an explicit request itself and offers the same
 * Confirm/Cancel card.
 */
import { describe, expect, it } from 'vitest';
import { detectNavigationRequest } from './myraNavigationRequest';

describe('explicit page requests', () => {
  it.each([
    ['Please take me to my action plan.', 'action_plan'],
    ['Yes, please open the action plan now.', 'action_plan'],
    ['Open document review', 'document_review'],
    ['Can you show me the employment notice?', 'employment_notice'],
    ['go to legal support', 'legal_support'],
    ['open privacy', 'privacy'],
    ['take me to the dashboard', 'dashboard'],
    ['Llévame al plan de acción', 'action_plan'],
    ['Abre la revisión de documentos, por favor', 'document_review'],
    ['quiero ir al apoyo legal', 'legal_support'],
    ['Open court records', 'court_records'],
    ['Take me to the court records page, please', 'court_records'],
    ['Help me find my court case', 'court_records'],
    ['Can you search my court records?', 'court_records'],
    ['Quiero buscar mi caso', 'court_records'],
    ['Abre registros judiciales', 'court_records'],
  ])('reads "%s"', (phrase, section) => {
    expect(detectNavigationRequest(phrase)).toBe(section);
  });

  it.each([
    'What is an action plan?',
    'I have a notice about my job',
    "Don't open the action plan",
    'No abra el plan de acción',
    'Open the court records of my neighbour',
    'Open the action plan and the privacy page',
    'Delete my action plan',
    `Open the action plan ${'and keep talking about many other things '.repeat(4)}`,
    '',
  ])('does nothing with "%s"', (phrase) => {
    expect(detectNavigationRequest(phrase)).toBeNull();
  });
});
