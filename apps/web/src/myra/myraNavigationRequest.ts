/**
 * Recognises an explicit "open this page" request typed or said by the person
 * during a live conversation, in English or Spanish. It only ever names one of
 * the allowlisted sections, and the result is an offer: the page changes only
 * after the person presses Confirm.
 */
import type { LiveSection } from './liveJourneyActions';

const MAX_REQUEST = 120;

const VERBS =
  /\b(open|take me|go to|go back to|bring me|show me|navigate|switch to|visit|abre|abrir|abra|llevame|lleveme|ve a|vaya a|ir a|ir al|muestrame|muestreme|quiero ver)\b/;

// A negation, or a request to destroy something, is never turned into an offer.
const REFUSED = /\b(don't|dont|do not|not|never|stop|cancel|delete|remove|erase|no|nunca|cancela|borra|elimina)\b/;

const SECTIONS: readonly (readonly [LiveSection, RegExp])[] = [
  ['action_plan', /\b(action plan|next steps|plan de accion|proximos pasos)\b/],
  [
    'document_review',
    /\b(document review|document assistance|review (my )?(document|details)|revision de (los )?documentos|revisar (mi |el )?documento|asistencia con documentos)\b/,
  ],
  ['employment_notice', /\b(employment (notice|resources)|job notice|aviso de empleo)\b/],
  ['legal_support', /\b(legal (support|help|aid)|apoyo legal|ayuda legal)\b/],
  ['privacy', /\b(privacy|my data|privacidad|mis datos)\b/],
  ['court_records', /\b(court records|registros judiciales)\b(?!\s+(of|for|de|para)\b)/],
  ['dashboard', /\b(dashboard|home page|home screen|panel|pagina de inicio)\b/],
];

// "Find my case" asks for the court records screen without saying "open". The
// records of anyone else are never offered.
const COURT_SEARCH =
  /\b(find|search|look up|check|buscar|busco|encontrar|consultar)\b[^.?!]{0,20}\b(my (court )?(case|records)|mi caso|mis registros judiciales)\b/;

export function detectNavigationRequest(text: string): LiveSection | null {
  if (text.length === 0 || text.length > MAX_REQUEST) return null;
  const plain = text
    .toLowerCase()
    .replace(/’/g, "'")
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
  if (REFUSED.test(plain)) return null;
  if (COURT_SEARCH.test(plain)) return 'court_records';
  if (!VERBS.test(plain)) return null;
  const named = SECTIONS.filter(([, pattern]) => pattern.test(plain));
  return named.length === 1 ? named[0]![0] : null;
}
