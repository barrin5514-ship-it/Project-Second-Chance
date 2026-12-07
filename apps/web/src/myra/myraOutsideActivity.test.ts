/**
 * Owner refinement 4 (2026-12-07): Myra may ask about things done outside the
 * app. Nothing is assumed, and preparing a reply is not sending it.
 */
import { describe, expect, it } from 'vitest';
import { detectOutsideQuestion, detectOutsideStatement, isPlainYes } from './myraOutsideActivity';

describe('what the person says they have done', () => {
  it.each([
    ['I sent my reply', 'send-reply'],
    ['Myra, I mailed the letter yesterday.', 'send-reply'],
    ['I’ve already sent the response', 'send-reply'],
    ['Yes, I emailed my reply to them', 'send-reply'],
    ['I went to court', 'attend-court'],
    ['I attended my court date this morning', 'attend-court'],
    ['I have been to the hearing', 'attend-court'],
    ['I spoke with a lawyer', 'qualified-help'],
    ['I talked to an attorney today', 'qualified-help'],
    ['So I contacted legal aid', 'qualified-help'],
    ['I called a legal aid office', 'qualified-help'],
    ['Ya envié mi respuesta', 'send-reply'],
    ['Mandé la carta por correo', 'send-reply'],
    ['He enviado mi respuesta', 'send-reply'],
    ['Ya mande la carta', 'send-reply'],
    ['Fui a la corte', 'attend-court'],
    ['Sí, ya fui al tribunal', 'attend-court'],
    ['Asistí a la audiencia', 'attend-court'],
    ['Hablé con un abogado', 'qualified-help'],
    ['Ya me comuniqué con ayuda legal', 'qualified-help'],
    ['He llamado a asistencia legal', 'qualified-help'],
  ])('recognises "%s"', (said, step) => {
    expect(detectOutsideStatement(said)).toBe(step);
  });

  it.each([
    'I haven’t sent my reply',
    'I did not go to court',
    'I never talked to a lawyer',
    'I will send my reply tomorrow',
    'I am going to court on Friday',
    'I need to talk to a lawyer',
    'I want to contact legal aid',
    'Should I send my reply?',
    'Did I send the letter?',
    'I sent my reply?',
    'I prepared my reply',
    'I wrote the letter',
    'I approved the draft',
    'My friend went to court',
    'If I sent my reply, what happens',
    'Send my reply',
    'No he enviado mi respuesta',
    'Todavía no fui a la corte',
    'Voy a enviar mi respuesta',
    'Envíe mi respuesta',
    'Hable con un abogado',
    'Preparé mi respuesta',
    '¿Envié la carta?',
  ])('stays out of "%s"', (said) => {
    expect(detectOutsideStatement(said)).toBeNull();
  });
});

describe('what Myra asked', () => {
  it.each([
    ['Have you sent your reply yet?', 'send-reply'],
    ['That sounds right. Did you mail the letter?', 'send-reply'],
    ['Have you been to your court date?', 'attend-court'],
    ['Did you attend the hearing?', 'attend-court'],
    ['Have you spoken with a lawyer or legal aid?', 'qualified-help'],
    ['¿Ya envió su respuesta?', 'send-reply'],
    ['¿Ha asistido a su cita en el tribunal?', 'attend-court'],
    ['¿Ha hablado con un abogado?', 'qualified-help'],
  ])('reads "%s"', (asked, step) => {
    expect(detectOutsideQuestion(asked)).toBe(step);
  });

  it.each([
    'Would you like help preparing your reply?',
    'Have you sent your reply, or been to court?',
    'You have sent your reply.',
    'Have you approved the draft?',
    'Did you read the letter?',
    '¿Quiere ayuda para preparar su respuesta?',
  ])('does not treat "%s" as a question about one finished step', (asked) => {
    expect(detectOutsideQuestion(asked)).toBeNull();
  });
});

describe('a plain yes', () => {
  it.each(['yes', 'Yes.', 'Yeah, I have', 'I did', 'Sí', 'si, ya', 'Ya lo hice'])('"%s"', (said) => {
    expect(isPlainYes(said)).toBe(true);
  });

  it.each(['yes but not yet', 'no', 'not yet', 'yes, can you help me', 'maybe', 'si no puedo'])('not "%s"', (said) => {
    expect(isPlainYes(said)).toBe(false);
  });
});
