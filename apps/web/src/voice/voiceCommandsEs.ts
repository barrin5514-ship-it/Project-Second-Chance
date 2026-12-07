/**
 * Spanish side of the local voice-control parser. Same rules as the English one:
 * only allowlisted navigation and local accessibility actions, and anything
 * unknown or sensitive explains itself instead of acting. Patterns are matched
 * without accents (so "señala" is matched as "senala").
 */
import type { NavigationDestination, VoiceCommand } from './voiceCommands';

export const VOICE_HELP_ES =
  'Puede decir: lee esta página, explica esta página, baja, sube, resalta los botones, resalta los campos, abre el panel, abre la revisión de documentos, abre el plan de acción, abre el apoyo legal, abre privacidad, atrás, guíame, a mi ritmo, pausa, continúa, repite, deja de leer o deja de escuchar. No puedo borrar, enviar, pagar, presentar documentos ni usar contraseñas por voz.';

const NAVIGATION_ES: readonly { readonly tester: RegExp; readonly destination: NavigationDestination }[] = [
  { tester: /\brevision\b|\brevisar\b.*\bdocumento/, destination: { label: 'la revisión de documentos', path: '/dashboard/review' } },
  { tester: /\bempleo\b|\btrabajo\b|\baviso\b/, destination: { label: 'el aviso de empleo', path: '/dashboard/employment-notice' } },
  { tester: /\bapoyo legal\b|\bayuda legal\b|\babogad[oa]\b|\bayuda humana\b/, destination: { label: 'el apoyo legal', path: '/dashboard/legal-support' } },
  { tester: /\bplan de accion\b|\b(proximos|siguientes) pasos\b|\bmi plan\b/, destination: { label: 'el plan de acción', path: '/dashboard/action-plan' } },
  { tester: /\bprivacidad\b|\bmis datos\b/, destination: { label: 'privacidad y mis datos', path: '/dashboard/privacy' } },
  { tester: /\basistente\b/, destination: { label: 'la asistente Myra', path: '/dashboard/assistant' } },
  { tester: /\bmis casos\b|\bcasos privados\b|\blista de casos\b/, destination: { label: 'los casos privados', path: '/cases' } },
  { tester: /\bcuenta\b|\biniciar sesion\b|\bregistr/, destination: { label: 'la cuenta', path: '/account' } },
  { tester: /\binformacion legal\b/, destination: { label: 'la información legal', path: '/legal' } },
  { tester: /\bpagina principal\b|\bbienvenida\b/, destination: { label: 'la página principal', path: '/' } },
  { tester: /\bpanel\b|\binicio\b|\bresumen\b/, destination: { label: 'el panel', path: '/dashboard' } },
];

const NAVIGATION_VERBS_ES = /\b(abre|abrir|abra|ve a|ir a|vaya a|llevame|lleveme|muestrame|muestreme|visita)\b/;

const unsupported = (message: string): VoiceCommand => ({ type: 'unsupported', message });

function plain(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function destinationFor(text: string): VoiceCommand | null {
  const match = NAVIGATION_ES.find((pattern) => pattern.tester.test(text));
  return match === undefined ? null : { type: 'navigate', destination: match.destination };
}

export function parseSpanishVoiceCommand(input: string): VoiceCommand {
  const text = plain(input);
  if (text.length === 0) {
    return unsupported('No escuché ningún comando. Pruebe «lee esta página» o «abre el panel».');
  }

  if (/\b(deja de escuchar|deje de escuchar|para de escuchar|(apaga|apague|deten) el microfono)\b/.test(text)) {
    return { type: 'stop-listening' };
  }

  if (
    /\b(borr|elimin|envi|mand[aeo]|presenta[r]?\b|presente\b|pag(a|ar|ue|o)\b|compr|contrasena|clave\b)/.test(text)
  ) {
    return unsupported(
      'No puedo borrar, enviar, presentar, pagar ni usar contraseñas por voz. Use el control visible y lea la confirmación con atención. Myra nunca le pedirá una contraseña.',
    );
  }

  if (/\b(que significa|que quiere decir|definicion de|define)\b/.test(text)) {
    return unsupported(
      'Puedo explicar esta página y sus pasos, pero no voy a inventar la definición de un término legal. Lea la explicación en lenguaje sencillo de la página o consulte a una persona calificada.',
    );
  }

  if (/^(ayuda|ayudame|ayudeme)$|\bque puedo decir\b|\bcomandos\b/.test(text)) return { type: 'help' };

  if (/\b(deja de leer|deje de leer|para de leer|deten la lectura|silencio|callate)\b/.test(text)) {
    return { type: 'speech', command: 'stop' };
  }
  if (/\b(pausa|pausar|espera|espere)\b/.test(text)) return { type: 'speech', command: 'pause' };
  if (/\b(continua|continue|sigue|siga|reanuda|reanudar)\b/.test(text)) return { type: 'speech', command: 'resume' };
  if (/\b(repite|repita|repetir|repitelo|otra vez)\b/.test(text)) return { type: 'speech', command: 'repeat' };

  if (/\b(guiame|guieme|paso a paso)\b/.test(text)) return { type: 'guidance', mode: 'guided' };
  if (/\b(a mi ritmo|sin guia|por mi cuenta|yo solo|yo sola)\b/.test(text)) {
    return { type: 'guidance', mode: 'independent' };
  }

  if (/\b(baja|baje|bajar|hacia abajo)\b/.test(text)) return { type: 'scroll', direction: 'down' };
  if (/\b(sube|suba|subir|hacia arriba)\b/.test(text)) return { type: 'scroll', direction: 'up' };

  if (/\b(lee|lea|leer|leeme|leame)\b/.test(text)) return { type: 'read-page' };
  if (/\b(explica|explique|explicame|expliqueme|donde estoy|que puedo hacer aqui)\b/.test(text)) {
    return { type: 'explain-page' };
  }

  if (/\b(atras|regresa|regrese|vuelve|vuelva|pagina anterior)\b/.test(text)) return { type: 'back' };

  if (NAVIGATION_VERBS_ES.test(text)) {
    const destination = destinationFor(text);
    if (destination !== null) return destination;
  }

  if (/\b(resalta|resalte|senala|senale|muestra|muestrame|donde esta|donde estan)\b/.test(text)) {
    if (/\b(campos?|casillas?|formularios?|preguntas?)\b/.test(text)) return { type: 'highlight', target: 'fields' };
    if (/\b(menus?|navegacion|enlaces?)\b/.test(text)) return { type: 'highlight', target: 'navigation' };
    if (/\b(botones|boton|controles|acciones)\b/.test(text)) return { type: 'highlight', target: 'buttons' };
    return { type: 'highlight', target: 'all' };
  }

  // A short destination phrase alone ("privacidad", "mis casos") is enough.
  if (text.split(' ').length <= 4) {
    const destination = destinationFor(text);
    if (destination !== null) return destination;
  }

  return unsupported(
    'No entendí esa petición. Pruebe «lee esta página», «explica esta página», «baja», «resalta los botones», «abre el panel», «guíame» o «a mi ritmo».',
  );
}
