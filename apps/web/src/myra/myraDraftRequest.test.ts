import { describe, expect, it } from 'vitest';
import { detectDraftRequest } from './myraDraftRequest';

describe('drafting requests', () => {
  it.each([
    'Draft a response',
    'please write a reply',
    'Okay Myra, can you help me write a letter?',
    'I want to prepare my response',
    'Redacta una respuesta',
    '¿Puedes ayudarme a escribir una carta?',
    'Quiero preparar mi respuesta',
  ])('recognises "%s" as a request with no words yet', (message) => {
    expect(detectDraftRequest(message)).toEqual({ words: null });
  });

  it.each([
    ['Write a response saying I am not able to attend that day', 'I am not able to attend that day'],
    ['Draft a letter that says: please send me a copy of the report', 'Please send me a copy of the report'],
    ['Add to my draft: i can be reached by email', 'I can be reached by email'],
    ['Agrega a mi borrador que prefiero el correo', 'Prefiero el correo'],
    ['Escribe una respuesta diciendo que necesito más tiempo', 'Necesito más tiempo'],
  ])('takes the person\'s own words from "%s"', (message, words) => {
    expect(detectDraftRequest(message)).toEqual({ words });
  });

  it.each([
    "Don't write a response",
    'Please do not draft anything',
    'No escribas una respuesta',
    'What should I write in my response?',
    'I got a letter yesterday',
    'Send my response',
    'Delete my draft',
    'Open document assistance',
  ])('leaves "%s" alone', (message) => {
    expect(detectDraftRequest(message)).toBeNull();
  });

  it('refuses text too long for the draft', () => {
    expect(detectDraftRequest(`Add to my draft: ${'a'.repeat(4001)}`)).toBeNull();
  });
});
