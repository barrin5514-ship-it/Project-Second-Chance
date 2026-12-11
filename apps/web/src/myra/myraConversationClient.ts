import type { Language } from '../i18n/languages';

export interface MyraConversationTurn {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface MyraConversationCitation {
  readonly citationId: string;
  readonly claim: string;
  readonly authority: string;
}

export interface MyraConversationReply {
  readonly text: string;
  readonly citations: readonly MyraConversationCitation[];
  readonly uncertainty: readonly string[];
  readonly fallback: boolean;
  readonly providerId: string;
  readonly usedConfirmedEntries: number;
  readonly consentGranted: boolean;
  readonly disclaimer: string;
  readonly synthetic: true;
  readonly simulated: true;
}

export interface MyraConversationInput {
  readonly question: string;
  readonly history: readonly MyraConversationTurn[];
  readonly jurisdiction: 'GA' | 'NE';
  readonly caseId?: string;
  /** Language of the scripted reply. Defaults to English. */
  readonly language?: Language;
}

export interface MyraConversationClient {
  readonly simulated: boolean;
  converse(input: MyraConversationInput): Promise<MyraConversationReply | null>;
}

// Mirrors the bounds POST /api/myra/conversation enforces, so the simulation
// cannot demonstrate input the real route would refuse.
const MAX_QUESTION = 200;
const MAX_HISTORY = 8;
const MAX_TURN = 1000;

/** Collapses line breaks and other control characters, which the route rejects, into single spaces. */
export function toSingleLineQuestion(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ');
}

export const SIMULATED_PROVIDER_ID = 'local-simulated-mock';
const DISCLAIMER =
  'Simulated conversation preview: pre-scripted replies on this device. Legal information, not legal advice.';

interface Script {
  readonly id: string;
  readonly match: RegExp;
  readonly answer: string;
  readonly citation: MyraConversationCitation;
}

const SCRIPTS: readonly Script[] = [
  {
    id: 'notice',
    match: /notice|letter|document|mean/i,
    answer:
      'A notice usually explains what happened, who sent it, and what the sender is asking for. Read it slowly and note any dates exactly as written. I can explain general terms, but I will not tell you what a date means for you.',
    citation: {
      citationId: 'sim_notice_v1',
      claim: 'Notices should be read in full and dates noted exactly as written.',
      authority: 'Synthetic Demonstration Authority',
    },
  },
  {
    id: 'help',
    match: /help|lawyer|legal aid|support|who/i,
    answer:
      'A legal aid organization or a qualified lawyer can review your situation. Many offer free first conversations. Bring your documents and a short list of questions.',
    citation: {
      citationId: 'sim_help_v1',
      claim: 'Legal aid organizations can review individual situations.',
      authority: 'Synthetic Demonstration Authority',
    },
  },
  {
    id: 'next',
    match: /next|start|do now|steps?/i,
    answer:
      'A steady next step is to gather the documents you have, confirm the details on the review screen, and write down your questions for a legal aid organization.',
    citation: {
      citationId: 'sim_next_v1',
      claim: 'Organizing documents and questions helps a legal aid review.',
      authority: 'Synthetic Demonstration Authority',
    },
  },
];

const GENERAL =
  'I can share general, synthetic legal information and help you plan questions for a legal aid organization. Could you tell me a little more about what you are looking for?';

// No False Hope: these are decisions the simulation must never appear to make.
const DECISION = /eligib|qualif|deadline|due date|how long do i have|will i win|outcome|chance|guarantee/i;
const FALLBACK_TEXT =
  'I cannot decide eligibility, deadlines or outcomes. A legal aid organization or a qualified lawyer can look at your situation and tell you what applies.';

interface Wording {
  readonly answers: Record<'notice' | 'help' | 'next', string>;
  readonly general: string;
  readonly refusal: string;
  readonly refusalNote: string;
  readonly previewNote: string;
  readonly noCaseDetails: string;
  readonly disclaimer: string;
  followUp(previous: string): string;
}

const SPANISH: Wording = {
  answers: {
    notice:
      'Un aviso suele explicar qué pasó, quién lo envió y qué pide la persona que lo envía. Léalo despacio y anote las fechas tal como están escritas. Puedo explicar términos generales, pero no le diré lo que una fecha significa para usted.',
    help: 'Una organización de ayuda legal o un abogado calificado puede revisar su situación. Muchas ofrecen una primera conversación gratis. Lleve sus documentos y una lista corta de preguntas.',
    next: 'Un buen siguiente paso es reunir los documentos que tiene, confirmar los datos en la pantalla de revisión y anotar sus preguntas para una organización de ayuda legal.',
  },
  general:
    'Puedo compartir información legal general y ficticia y ayudarle a preparar preguntas para una organización de ayuda legal. ¿Puede contarme un poco más de lo que busca?',
  refusal:
    'No puedo decidir si usted califica, ni plazos, ni resultados. Una organización de ayuda legal o un abogado calificado puede ver su situación y decirle qué se aplica.',
  refusalNote: 'Myra no decide elegibilidad, plazos ni resultados.',
  previewNote: 'Vista simulada: las respuestas están escritas de antemano y usan solo fuentes ficticias.',
  noCaseDetails: 'En esta vista simulada no leí los datos confirmados de su caso.',
  disclaimer:
    'Conversación simulada: respuestas escritas de antemano en este dispositivo. Información legal, no asesoría legal.',
  followUp: (previous) => `Sobre su pregunta anterior, «${previous}»:`,
};

const SPANISH_MATCHES: Record<'notice' | 'help' | 'next', RegExp> = {
  notice: /aviso|carta|documento|significa|notificaci/i,
  help: /ayuda|abogad|apoyo|qui[eé]n/i,
  next: /siguiente|pr[oó]ximo|empez|comenz|qu[eé] hago|pasos?/i,
};

// The same decisions as DECISION above, as they are asked in Spanish.
const DECISION_ES =
  /elegib|calific|tengo derecho|plazo|fecha l[ií]mite|cu[aá]nto tiempo|voy a ganar|ganar[eé]?\b|resultado|posibilidad|probabilidad|garant/i;

/** The refusal on its own, for replies that also point somewhere. */
export const decisionRefusal = (language: 'en' | 'es'): string => (language === 'es' ? SPANISH.refusal : FALLBACK_TEXT);

/** A question that asks for a decision Myra never makes (eligibility, deadlines, outcomes). */
export function asksForDecision(question: string): boolean {
  return DECISION.test(question) || DECISION_ES.test(question);
}

function wait(ms: number): Promise<void> {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
}

function valid(input: MyraConversationInput): boolean {
  const question = input.question.trim();
  if (question.length < 2 || question.length > MAX_QUESTION || /[\u0000-\u001f\u007f]/.test(question)) return false;
  if (input.history.length > MAX_HISTORY) return false;
  return input.history.every(
    (turn) => (turn.role === 'user' || turn.role === 'assistant') && turn.content.length >= 1 && turn.content.length <= MAX_TURN,
  );
}

function respond(input: MyraConversationInput): MyraConversationReply {
  const question = input.question.trim();
  const consentGranted = input.caseId !== undefined;
  const spanish = input.language === 'es';
  const base = {
    providerId: SIMULATED_PROVIDER_ID,
    usedConfirmedEntries: 0,
    consentGranted,
    disclaimer: spanish ? SPANISH.disclaimer : DISCLAIMER,
    synthetic: true as const,
    simulated: true as const,
  };
  // Both lists apply whatever the screen language: people mix languages.
  if (asksForDecision(question)) {
    return {
      ...base,
      text: spanish ? SPANISH.refusal : FALLBACK_TEXT,
      citations: [],
      uncertainty: [spanish ? SPANISH.refusalNote : 'Myra does not decide eligibility, deadlines or outcomes.'],
      fallback: true,
    };
  }
  const script = SCRIPTS.find((item) =>
    (spanish ? SPANISH_MATCHES[item.id as keyof typeof SPANISH_MATCHES] : item.match).test(question),
  );
  const previous = [...input.history].reverse().find((turn) => turn.role === 'user')?.content;
  const parts: string[] = [];
  if (previous !== undefined) {
    parts.push(spanish ? SPANISH.followUp(previous) : `Following up on your earlier question, “${previous}”:`);
  }
  const answer = script === undefined ? undefined : spanish ? SPANISH.answers[script.id as keyof typeof SPANISH.answers] : script.answer;
  parts.push(answer ?? (spanish ? SPANISH.general : GENERAL));
  if (consentGranted) {
    parts.push(spanish ? SPANISH.noCaseDetails : 'In this simulated preview I did not read your confirmed case details.');
  }
  return {
    ...base,
    text: parts.join(' '),
    citations: script === undefined ? [] : [script.citation],
    uncertainty: [spanish ? SPANISH.previewNote : 'Simulated preview: replies are pre-scripted and use synthetic sources only.'],
    fallback: false,
  };
}

/**
 * Deterministic stand-in for POST /api/myra/conversation. It makes no network
 * request, reads no case or document data, and never contacts an AI provider.
 */
export function createSimulatedConversationClient(
  options: { delayMs?: number; fail?: (question: string) => boolean } = {},
): MyraConversationClient {
  const delayMs = options.delayMs ?? 600;
  return {
    simulated: true,
    async converse(input) {
      await wait(delayMs);
      if (!valid(input)) return null;
      if (options.fail?.(input.question) === true) return null;
      return respond(input);
    },
  };
}
