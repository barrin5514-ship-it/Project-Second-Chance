/**
 * The written Myra's guided goals: she recognises what the person is trying to
 * do, asks one question, and lays out ordered steps that open existing pages.
 * Fixed, local text. Nothing here is saved, sent or decided: each page is
 * opened only when the person presses its button.
 */
import type { Language } from '../i18n/languages';
import type { LiveSection } from './liveJourneyActions';

export type GoalId = 'employment' | 'document' | 'court';

export interface GoalStep {
  readonly section: LiveSection;
  readonly text: string;
}

export interface GoalChoice {
  readonly id: string;
  readonly label: string;
  readonly steps: readonly GoalStep[];
}

export interface Goal {
  readonly title: string;
  readonly intro: string;
  readonly question: string;
  readonly choices: readonly GoalChoice[];
}

export interface GuidedCopy {
  readonly regionLabel: string;
  readonly replied: string;
  readonly open: (page: string) => string;
  readonly opened: string;
  readonly close: string;
  readonly changeAnswer: string;
  readonly stepOf: (step: number, total: number) => string;
  readonly showNext: string;
  readonly lastStep: string;
  readonly professional: string;
  readonly nothingSaved: string;
  readonly pages: Partial<Record<LiveSection, string>>;
  readonly goals: Record<GoalId, Goal>;
}

const EN: GuidedCopy = {
  regionLabel: 'Step by step with Myra',
  replied: 'I can take this with you one step at a time. Answer the question below and I will lay out the steps.',
  open: (page) => `Open ${page}`,
  opened: 'Opened',
  close: 'Close this guide',
  changeAnswer: 'Choose a different answer',
  stepOf: (step, total) => `Step ${step} of ${total}`,
  showNext: 'Done here, show the next step',
  lastStep: 'That was the last step. Take your time, and come back to Myra if something else comes up.',
  professional:
    'A legal aid organization or a qualified lawyer can tell you what applies to you. Myra gives information, not legal advice.',
  nothingSaved: 'Opening a page saves and sends nothing. This demonstration uses made-up papers only.',
  pages: {
    employment_notice: 'Document assistance',
    document_review: 'Document review',
    action_plan: 'Action plan',
    legal_support: 'Legal Support Center',
    case_review: 'Case Review',
  },
  goals: {
    employment: {
      title: 'Finding work with a background',
      intro: 'That can be discouraging, and there are practical things you can do. I cannot promise a result.',
      question: 'What happened most recently?',
      choices: [
        {
          id: 'notice',
          label: 'An employer sent me a notice about my background',
          steps: [
            { section: 'employment_notice', text: 'Practise on the made-up employment notice: read it and check each detail. Correct anything that is wrong.' },
            { section: 'employment_notice', text: 'On the same page, say why you are writing and what you want to happen. Read the draft before you copy it.' },
            { section: 'action_plan', text: 'Keep track of what to do next, such as asking for a copy of the report the employer used.' },
            { section: 'legal_support', text: 'Find official legal help for your state.' },
          ],
        },
        {
          id: 'turned-down',
          label: 'I keep getting turned down and do not know why',
          steps: [
            { section: 'legal_support', text: 'Find official legal help. Ask whether you may see the background report an employer used and how to dispute a mistake in it.' },
            { section: 'action_plan', text: 'Work through your next steps one at a time and mark each one as you finish it.' },
            { section: 'employment_notice', text: 'If an employer gave you a paper, use the made-up notice to learn what to look for.' },
          ],
        },
      ],
    },
    document: {
      title: 'Understanding a paper',
      intro: 'We can go through it together, using a made-up sample of the same kind.',
      question: 'What kind of paper is it?',
      choices: [
        {
          id: 'employer',
          label: 'From an employer',
          steps: [
            { section: 'employment_notice', text: 'Choose the made-up employment notice and read what each part says.' },
            { section: 'employment_notice', text: 'Check each detail and note the dates exactly as written. I will not tell you what a date means for you.' },
            { section: 'legal_support', text: 'Find official help if the paper asks you to answer or do something.' },
          ],
        },
        {
          id: 'court',
          label: 'From a court',
          steps: [
            { section: 'employment_notice', text: 'Choose the made-up court hearing notice and read what each part says.' },
            { section: 'document_review', text: 'Compare the names, numbers and dates with your own paper. I will not tell you what a date means for you.' },
            { section: 'legal_support', text: 'Contact the court or a legal aid organization before relying on any date.' },
          ],
        },
        {
          id: 'reentry',
          label: 'About a reentry appointment',
          steps: [
            { section: 'employment_notice', text: 'Choose the made-up reentry appointment notice and read what each part says.' },
            { section: 'action_plan', text: 'Write down what to bring and what to ask.' },
            { section: 'legal_support', text: 'Find official help if you are unsure what is required.' },
          ],
        },
      ],
    },
    court: {
      title: 'Putting court papers together',
      intro: 'Case Review shows how this works with a practice case. Its timeline was prepared in advance from made-up papers; it is not read from your files.',
      question: 'What would help most?',
      choices: [
        {
          id: 'timeline',
          label: 'Seeing what happened, in order',
          steps: [
            { section: 'case_review', text: 'Open the practice case and read the Timeline. Each event shows which paper and page it comes from.' },
            { section: 'case_review', text: 'Open the exact words behind an event, and correct anything that is wrong.' },
            { section: 'legal_support', text: 'Find a lawyer or legal aid organization to go through your own papers.' },
          ],
        },
        {
          id: 'concerns',
          label: 'Finding things to ask a lawyer about',
          steps: [
            { section: 'case_review', text: 'Open the practice case and read Concerns to review. Each one is a question for an attorney, not a finding.' },
            { section: 'case_review', text: 'Read Missing information to see which papers you may need to ask for.' },
            { section: 'legal_support', text: 'Take your questions to a lawyer or legal aid organization.' },
          ],
        },
        {
          id: 'report',
          label: 'Preparing a summary for an attorney',
          steps: [
            { section: 'case_review', text: 'Open the practice case and check the Timeline and Concerns to review first.' },
            { section: 'case_review', text: 'Preview the report, read it, and approve it only if it is right.' },
            { section: 'legal_support', text: 'Find an attorney or legal aid organization to share it with. The app sends nothing for you.' },
          ],
        },
      ],
    },
  },
};

const ES: GuidedCopy = {
  regionLabel: 'Paso a paso con Myra',
  replied: 'Puedo acompañarle paso a paso. Conteste la pregunta de abajo y le mostraré los pasos.',
  open: (page) => `Abrir ${page}`,
  opened: 'Abierto',
  close: 'Cerrar esta guía',
  changeAnswer: 'Elegir otra respuesta',
  stepOf: (step, total) => `Paso ${step} de ${total}`,
  showNext: 'Listo aquí, ver el siguiente paso',
  lastStep: 'Ese fue el último paso. Tómese su tiempo y vuelva con Myra si surge algo más.',
  professional:
    'Una organización de ayuda legal o un abogado calificado puede decirle qué se aplica a usted. Myra da información; no es asesoría legal.',
  nothingSaved: 'Abrir una página no guarda ni envía nada. Esta demostración usa solo papeles inventados.',
  pages: {
    employment_notice: 'Ayuda con documentos',
    document_review: 'Revisión de documentos',
    action_plan: 'Plan de acción',
    legal_support: 'Centro de apoyo legal',
    case_review: 'Revisión del caso',
  },
  goals: {
    employment: {
      title: 'Buscar trabajo con antecedentes',
      intro: 'Eso puede desanimar, y hay cosas prácticas que puede hacer. No puedo prometer un resultado.',
      question: '¿Qué pasó más recientemente?',
      choices: [
        {
          id: 'notice',
          label: 'Un empleador me envió un aviso sobre mis antecedentes',
          steps: [
            { section: 'employment_notice', text: 'Practique con el aviso de empleo inventado: léalo y revise cada dato. Corrija lo que esté mal.' },
            { section: 'employment_notice', text: 'En la misma página, diga por qué escribe y qué quiere que pase. Lea el borrador antes de copiarlo.' },
            { section: 'action_plan', text: 'Anote qué hacer después, como pedir una copia del informe que usó el empleador.' },
            { section: 'legal_support', text: 'Busque ayuda legal oficial en su estado.' },
          ],
        },
        {
          id: 'turned-down',
          label: 'Me siguen rechazando y no sé por qué',
          steps: [
            { section: 'legal_support', text: 'Busque ayuda legal oficial. Pregunte si puede ver el informe de antecedentes que usó un empleador y cómo disputar un error.' },
            { section: 'action_plan', text: 'Avance en sus próximos pasos uno por uno y marque cada uno al terminarlo.' },
            { section: 'employment_notice', text: 'Si un empleador le dio un papel, use el aviso inventado para saber qué buscar.' },
          ],
        },
      ],
    },
    document: {
      title: 'Entender un papel',
      intro: 'Podemos revisarlo juntos con un ejemplo inventado del mismo tipo.',
      question: '¿Qué tipo de papel es?',
      choices: [
        {
          id: 'employer',
          label: 'De un empleador',
          steps: [
            { section: 'employment_notice', text: 'Elija el aviso de empleo inventado y lea lo que dice cada parte.' },
            { section: 'employment_notice', text: 'Revise cada dato y anote las fechas tal como están escritas. No le diré lo que una fecha significa para usted.' },
            { section: 'legal_support', text: 'Busque ayuda oficial si el papel le pide contestar o hacer algo.' },
          ],
        },
        {
          id: 'court',
          label: 'De un tribunal',
          steps: [
            { section: 'employment_notice', text: 'Elija el aviso de audiencia inventado y lea lo que dice cada parte.' },
            { section: 'document_review', text: 'Compare nombres, números y fechas con su propio papel. No le diré lo que una fecha significa para usted.' },
            { section: 'legal_support', text: 'Comuníquese con el tribunal o con ayuda legal antes de confiar en una fecha.' },
          ],
        },
        {
          id: 'reentry',
          label: 'Sobre una cita de reintegración',
          steps: [
            { section: 'employment_notice', text: 'Elija el aviso de cita de reintegración inventado y lea lo que dice cada parte.' },
            { section: 'action_plan', text: 'Anote qué llevar y qué preguntar.' },
            { section: 'legal_support', text: 'Busque ayuda oficial si no sabe qué se requiere.' },
          ],
        },
      ],
    },
    court: {
      title: 'Ordenar papeles del tribunal',
      intro: 'Revisión del caso muestra cómo funciona con un caso de práctica. Su cronología se preparó de antemano con papeles inventados; no se lee de sus archivos.',
      question: '¿Qué le ayudaría más?',
      choices: [
        {
          id: 'timeline',
          label: 'Ver qué pasó, en orden',
          steps: [
            { section: 'case_review', text: 'Abra el caso de práctica y lea la Cronología. Cada hecho muestra de qué papel y página viene.' },
            { section: 'case_review', text: 'Abra las palabras exactas de un hecho y corrija lo que esté mal.' },
            { section: 'legal_support', text: 'Busque un abogado o ayuda legal para revisar sus propios papeles.' },
          ],
        },
        {
          id: 'concerns',
          label: 'Encontrar qué preguntar a un abogado',
          steps: [
            { section: 'case_review', text: 'Abra el caso de práctica y lea Puntos para revisar. Cada uno es una pregunta para un abogado, no una conclusión.' },
            { section: 'case_review', text: 'Lea Información que falta para ver qué papeles quizá deba pedir.' },
            { section: 'legal_support', text: 'Lleve sus preguntas a un abogado o a ayuda legal.' },
          ],
        },
        {
          id: 'report',
          label: 'Preparar un resumen para un abogado',
          steps: [
            { section: 'case_review', text: 'Abra el caso de práctica y revise primero la Cronología y los Puntos para revisar.' },
            { section: 'case_review', text: 'Vea el informe previo, léalo y apruébelo solo si está bien.' },
            { section: 'legal_support', text: 'Busque un abogado o ayuda legal con quien compartirlo. La aplicación no envía nada por usted.' },
          ],
        },
      ],
    },
  },
};

export const GUIDED_COPY: Record<Language, GuidedCopy> = { en: EN, es: ES };

/** Lower case without accents, so "antecedentes" and "revisión" match either way. */
const plain = (value: string): string => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const COURT = /\b(?:court|judicial\w*|tribunal(?:es)?|corte)\b/;
const PAPERS = /\b(?:documents?|papers?|paperwork|documentos?|papeles)\b/;
const MAKING_SENSE =
  /\b(?:understand\w*|fits?|together|sense|confus\w*|help|several|entiendo|entender|encaja\w*|juntos|confund\w*|ayuda|varios)\b/;
const WORK = /\b(?:jobs?|employment|employers?|work|hired|hiring|empleo|empleador\w*|trabajo|trabajar|contrata\w*)\b/;
const BARRIER =
  /\b(?:background|record|conviction|felony|criminal|reentry|re-entry|trouble|turned down|rejected|can(?:'|’)?t (?:find|get)|cannot (?:find|get)|antecedentes|historial|condena|dificultad\w*|problemas?|rechaz\w*|no (?:me contratan|consigo|encuentro))\b/;
const ASKS_ABOUT_PAPER =
  /\b(?:understand\w*|explain\w*|help|entender|entiendo|explica\w*|ayuda)\b[^.?!]{0,60}\b(?:document|letter|notice|paper|documento|carta|aviso|papel)\b/;

/** What the person is trying to do, or null. Court papers are checked before "a document". */
export function detectGoal(text: string): GoalId | null {
  const value = plain(text);
  if (COURT.test(value) && PAPERS.test(value) && MAKING_SENSE.test(value)) return 'court';
  if (WORK.test(value) && BARRIER.test(value)) return 'employment';
  if (ASKS_ABOUT_PAPER.test(value)) return 'document';
  return null;
}

const RECORD = String.raw`(?:record|background (?:check|report)|rap sheet|criminal history|antecedentes|expediente)`;
/** Up to a few words, never running on into the work part of the sentence. */
const NEARBY = String.raw`(?:(?!\b(?:jobs?|work|employment|hired|because|due|trabajo|empleo|porque|por|debido)\b)[^.?!,;]){0,30}?`;

/** Something is asked about the record itself: get it, see it, clear it, fix it. */
const ASKS_ABOUT_RECORD = new RegExp(
  String.raw`\bexpung\w*|\b(?:get|obtain|request|order|copy|copies|see|view|find|look up|check|review|seal|clear|clean|fix|correct|dispute|remove|erase|help (?:me )?with` +
    String.raw`|obtener|obtengo|consigo|conseguir|pedir|pido|solicitar|solicito|ver|revisar|reviso|corregir|corrijo|disputar|borrar|borro|limpiar|limpio|sellar|sello|eliminar|elimino|quitar|quito|copia|ayuda con)\b` +
    NEARBY +
    String.raw`\b${RECORD}\b` +
    // Said with a pronoun once the record is named: "how can I fix it", "corregirlos".
    String.raw`|\b(?:get|obtain|see|view|check|seal|clear|clean|fix|correct|dispute|remove|erase) (?:a copy of )?(?:it|them)\b` +
    String.raw`|\b(?:obtener|conseguir|pedir|solicitar|ver|revisar|corregir|disputar|borrar|limpiar|sellar|eliminar|quitar)l[oa]s?\b`,
);

/** Asking for a person: the places are listed, whatever else was said. */
const ASKS_FOR_LEGAL_HELP = /\blawyers?\b|\battorneys?\b|\blegal (?:aid|help)\b|\babogad\w*|\b(?:ayuda|asistencia) legal\b/;

/** The record is given as the reason: "because of my record", "my record keeps me from". */
const RECORD_AS_CAUSE = new RegExp(
  String.raw`\b(?:because of|due to|on account of|over|with|por(?! favor)|debido a|a causa de|con)\b[^.?!,;]{0,30}?\b${RECORD}\b` +
    String.raw`|\b${RECORD}\b[^.?!,;]{0,20}?\b(?:keeps?|keeping|stops?|stopping|prevents?|preventing|no me (?:deja|permite)n?|me impiden?)\b`,
);

const RECORD_MENTIONS = new RegExp(String.raw`\b${RECORD}\b`, 'g');

/** Talk of changing the record, or of what is written in it, wherever it falls. */
const ASKS_MORE = new RegExp(
  String.raw`\b(?:sealed|seal|expung\w*|cleared|clear|clean|erased?|removed?|deleted?|fix(?:ed)?|corrected|correct|dispute[d]?)\b` +
    String.raw`|\b(?:borrar\w*|limpiar\w*|sellar\w*|eliminar\w*|corregir\w*|quitar\w*)\b` +
    String.raw`|\bwhat(?:'s| is| does)? (?:on|in) (?:it|there)\b|\bwhat does it (?:say|show)\b` +
    String.raw`|\bque (?:dice|dicen|aparece|sale|hay)\b`,
);

/** A plain plea for help, which asks nothing about the record. */
const PLEA = String.raw`(?:(?:can|could|will) you (?:please )?help(?: me)?|(?:please )?help(?: me)?|i need (?:help|a job|work)|what (?:can|should) i do|how (?:do|can) i (?:find|get) help|please|(?:me )?(?:puede|puedes|podria|podrias) ayudar(?:me)?|ayud[ae]me|necesito (?:ayuda|trabajo|un trabajo|empleo)|que (?:puedo hacer|hago)|por favor)`;
/** "My record keeps me from getting a job" and its Spanish forms. */
const KEPT_FROM = String.raw`(?:(?:keeps?|keeping|stops?|stopping|prevents?|preventing) me from (?:getting|finding) (?:a job|work|hired)|no me (?:deja|dejan|permite|permiten) (?:encontrar|conseguir|tener) (?:un )?(?:trabajo|empleo)|me impiden? (?:encontrar|conseguir) (?:trabajo|empleo))`;
const ONLY_PLEAS_FOLLOW = new RegExp(
  String.raw`^(?: penales)?(?:\s+${KEPT_FROM})?(?:[\s,.;:!?¿¡-]+(?:(?:and|so|y|myra)\b[\s,]*)?${PLEA})*[\s.,;:!?-]*$`,
);
const PLEA_QUESTION = new RegExp(String.raw`\b${PLEA}\s*\?`, 'g');

/**
 * Whether a record is only named as the reason work is hard to find, so the
 * work guide should answer rather than a list of places about records. This is
 * an allow-list: one mention, given as the cause, no other question before it
 * and only pleas for help after it. Anything unrecognised lists the places, as
 * before the guides existed, so a new way of asking cannot lose them.
 */
export function recordIsOnlyTheReason(text: string, topics: readonly string[]): boolean {
  const said = plain(text);
  if (topics.length !== 1 || topics[0] !== 'records' || !RECORD_AS_CAUSE.test(said)) return false;
  const mentions = [...said.matchAll(RECORD_MENTIONS)];
  const mention = mentions[0];
  if (mentions.length !== 1 || mention === undefined) return false;
  const before = said.slice(0, mention.index).replace(PLEA_QUESTION, '');
  const after = said.slice((mention.index ?? 0) + mention[0].length);
  return (
    !before.includes('?') &&
    ONLY_PLEAS_FOLLOW.test(after) &&
    !ASKS_ABOUT_RECORD.test(said) &&
    !ASKS_MORE.test(said) &&
    !ASKS_FOR_LEGAL_HELP.test(said)
  );
}
