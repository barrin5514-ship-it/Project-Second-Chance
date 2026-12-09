/**
 * Recognises a written request about the tour in the local written guide, in
 * English or Spanish. It only ever names one of a few fixed intents; the text
 * itself is never used for anything else. A negation, an overlong sentence or
 * a short command word inside a longer sentence is not a request.
 */
export type TourIntent = 'start-tour' | 'start-demo' | 'stop' | 'next' | 'back' | 'pause' | 'resume';

const MAX_REQUEST = 120;

// A negation is never turned into a start.
const NEGATION = /\b(don't|dont|do not|never|no|nunca|no quiero)\b/;

const STOP = /\b(stop|end|cancel|quit|leave|deten[a-z]*|detiene|termina[r]?|cancela[r]?|salir de)\b.{0,20}\b(tour|demo|demostracion|recorrido)\b/;
const DEMO = /\b(guided demo|demo|demostracion guiada|demostracion|demo guiada)\b/;
const TOUR =
  /\b(show me around|take me (around|on a tour)|give me a tour|(start|begin|want|like|need)\b.{0,20}\btour|tour of|website tour|muestra(me)? (el sitio|todo)|muestreme (el sitio|todo)|dame un recorrido|quiero un recorrido|recorrido por|inicia(r)? (el )?recorrido|llevame de paseo)\b/;

// Whole-text commands only, so "go back to my notice" or "please continue explaining" are never commands.
const WORDS: readonly (readonly [TourIntent, RegExp])[] = [
  ['next', /^(next|next stop|next step|continue|go on|siguiente|continuar|continua|adelante)$/],
  ['back', /^(back|previous|previous stop|go back|anterior|atras|volver)$/],
  ['pause', /^(pause|hold on|wait|pausa|pausar|espera)$/],
  ['resume', /^(resume|carry on|reanudar|reanuda|seguir)$/],
];

function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[?!.,¿¡]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectTourIntent(text: string): TourIntent | null {
  if (typeof text !== 'string' || text.trim().length === 0 || text.length > MAX_REQUEST) return null;
  const normal = plain(text);
  for (const [intent, pattern] of WORDS) if (pattern.test(normal)) return intent;
  if (STOP.test(normal)) return 'stop';
  if (NEGATION.test(normal)) return null;
  if (DEMO.test(normal)) return 'start-demo';
  if (TOUR.test(normal)) return 'start-tour';
  return null;
}
