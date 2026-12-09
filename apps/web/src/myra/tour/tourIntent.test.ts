import { describe, expect, it } from 'vitest';
import { detectTourIntent } from './tourIntent';

describe('what a written request means for the tour', () => {
  it.each([
    'Show me around',
    'show me around please',
    'Give me a tour',
    'can you take me on a tour?',
    'Start the tour',
    'start the website tour',
    'Muéstrame el sitio',
    'Dame un recorrido',
    'quiero un recorrido por el sitio',
    'Muéstreme todo el sitio',
  ])('“%s” starts the tour', (text) => {
    expect(detectTourIntent(text)).toBe('start-tour');
  });

  it.each(['Guided demo', 'start the demo', 'run the guided demo please', 'Demo guiada', 'inicia la demostración guiada'])(
    '“%s” starts the guided demo',
    (text) => {
      expect(detectTourIntent(text)).toBe('start-demo');
    },
  );

  it.each(['stop the tour', 'Stop the demo', 'end the tour', 'cancel the tour', 'detén el recorrido', 'termina el recorrido', 'stop the guided demo'])(
    '“%s” stops it',
    (text) => {
      expect(detectTourIntent(text)).toBe('stop');
    },
  );

  it.each([
    ['next', 'next'],
    ['Next stop', 'next'],
    ['continue', 'next'],
    ['siguiente', 'next'],
    ['back', 'back'],
    ['previous stop', 'back'],
    ['anterior', 'back'],
    ['pause', 'pause'],
    ['Pausa', 'pause'],
    ['resume', 'resume'],
    ['reanudar', 'resume'],
  ] as const)('the short word “%s” means %s', (text, intent) => {
    expect(detectTourIntent(text)).toBe(intent);
  });

  it.each([
    '',
    ' ',
    'hello',
    'what does the review screen show?',
    "don't show me around",
    'do not give me a tour',
    'no tour',
    'I would like to stop paying rent',
    'next week my notice expires',
    'take me to legal help',
    'a'.repeat(300) + ' show me around',
  ])('“%s” is not a tour request', (text) => {
    expect(detectTourIntent(text)).toBeNull();
  });

  it('never reads a short word inside a longer sentence as a command', () => {
    expect(detectTourIntent('please continue explaining what a summons is')).toBeNull();
    expect(detectTourIntent('go back to my notice')).toBeNull();
  });
});
