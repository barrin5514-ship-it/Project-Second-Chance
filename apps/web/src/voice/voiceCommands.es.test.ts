/** Approved requirement: spoken and typed voice commands work in Spanish, with the same refusals. */
import { describe, expect, it } from 'vitest';
import { parseVoiceCommand, voiceHelp, VOICE_HELP } from './voiceCommands';

const es = (phrase: string) => parseVoiceCommand(phrase, 'es');
const path = (phrase: string): string | undefined => {
  const command = es(phrase);
  return command.type === 'navigate' ? command.destination.path : undefined;
};

describe('Spanish voice commands', () => {
  it.each([
    'borra mi documento',
    'elimina mi cuenta',
    'envía la carta',
    'manda el correo',
    'presenta la solicitud ante el tribunal',
    'paga la multa',
    'mi contraseña es secreta',
  ])('refuses "%s" and explains why in Spanish', (phrase) => {
    const command = es(phrase);

    expect(command.type).toBe('unsupported');
    expect(command.type === 'unsupported' && command.message).toMatch(/no puedo borrar, enviar, presentar, pagar/i);
  });

  it('opens only allowlisted pages', () => {
    expect(path('abre el panel')).toBe('/dashboard');
    expect(path('abre la revisión de documentos')).toBe('/dashboard/review');
    expect(path('llévame al plan de acción')).toBe('/dashboard/action-plan');
    expect(path('abre el apoyo legal')).toBe('/dashboard/legal-support');
    expect(path('ir a ayuda legal')).toBe('/dashboard/legal-support');
    expect(path('privacidad')).toBe('/dashboard/privacy');
    expect(path('mis casos')).toBe('/cases');
  });

  it.each([
    ['deja de escuchar', { type: 'stop-listening' }],
    ['lee esta página', { type: 'read-page' }],
    ['explica esta página', { type: 'explain-page' }],
    ['baja', { type: 'scroll', direction: 'down' }],
    ['sube', { type: 'scroll', direction: 'up' }],
    ['resalta los botones', { type: 'highlight', target: 'buttons' }],
    ['señala los campos', { type: 'highlight', target: 'fields' }],
    ['guíame', { type: 'guidance', mode: 'guided' }],
    ['a mi ritmo', { type: 'guidance', mode: 'independent' }],
    ['pausa', { type: 'speech', command: 'pause' }],
    ['continúa', { type: 'speech', command: 'resume' }],
    ['repite', { type: 'speech', command: 'repeat' }],
    ['deja de leer', { type: 'speech', command: 'stop' }],
    ['atrás', { type: 'back' }],
    ['ayuda', { type: 'help' }],
    ['qué puedo decir', { type: 'help' }],
  ])('understands "%s"', (phrase, expected) => {
    expect(es(phrase)).toEqual(expected);
  });

  it('does not define legal terms and does nothing with a request it does not know', () => {
    const meaning = es('qué significa sobreseimiento');
    expect(meaning.type === 'unsupported' && meaning.message).toMatch(/no voy a inventar/i);
    expect(es('cuéntame un chiste sobre gatos y perros hoy').type).toBe('unsupported');
  });

  it('keeps English as it was', () => {
    expect(parseVoiceCommand('read this page')).toEqual({ type: 'read-page' });
    expect(voiceHelp('en')).toBe(VOICE_HELP);
    expect(voiceHelp('es')).toMatch(/^Puede decir:/);
  });
});
