import type { Language } from '../i18n/languages';
import type { DemoDocumentKind } from './demoDocuments';
import { JOURNEY_COPY } from './journeyCopy';
import type { Extraction, ExtractionLoad, ReadyExtraction } from './extractionTypes';

/** In-app pages a plan step may point to. Steps never link off-site. */
export type PlanLink = 'review' | 'court-records' | 'employment' | 'legal-support';

export interface PlanStep {
  id: string;
  title: string;
  detail: string;
  /** `your-review` steps come from the fictional review; `general` ones apply to anyone. */
  origin: 'your-review' | 'general';
  /** `pending-owner-decision` steps cannot be done yet and are never ticked. */
  status: 'to-do' | 'pending-owner-decision';
  link?: PlanLink;
  linkLabel?: string;
}

const en = {
  keepTitle: 'Keep the original notice somewhere safe',
  keepDetail: 'The original is what counts. Keep it unchanged so you can check anything Myra shows against it.',
  courtTitle: 'Look up court records on the official sites',
  courtDetail: 'If you need court records, the guide explains where to look. Myra does not search them for you.',
  courtLink: 'Open the official lookup guide',
  helpTitle: 'Ask a qualified person about your situation',
  helpDetail:
    'If you have questions about what the notice means for you, a legal aid organization or a qualified lawyer can help.',
  openReview: 'Open document review',
  checkedTitle: 'Check the details Myra found',
  replyTitle: 'Prepare a reply to the notice',
  replyDetail: 'Myra can help you write a draft that you approve. Preparing a reply does not send it.',
  replyLink: 'Open the employment notice help',
  sendTitle: 'Send your reply, if you decide to',
  sendDetail: 'This app cannot send anything. Mark this only after you have sent it yourself.',
  saveTitle: 'Save a resource you may want later',
  saveDetail: 'Keep a source or an organization with your account so you can find it again.',
  saveLink: 'Open legal support',
  attendTitle: 'Go to your court date, if you have one',
  attendDetail: 'Check the date and place with the court. Mark this only after you have been.',
  checkTitle: (count: number): string => `Check the ${count} ${count === 1 ? 'detail' : 'details'} Myra found`,
  checkDetail: 'Confirm each one against the original notice, or correct it. Nothing is treated as checked until you do.',
  findTitle: (label: string): string => `Look for the ${label.toLowerCase()} yourself`,
  findUnreadPages: 'Myra did not find it in the pages it could read. It may be on a page that was not read.',
  findNotThere: 'Myra did not find it in the readable text. The notice may not include it.',
  readTitle: (pages: number[]): string =>
    pages.length === 1
      ? `Read page ${pages[0]} yourself`
      : `Read pages ${pages.slice(0, -1).join(', ')} and ${pages[pages.length - 1]} yourself`,
  readDetail: (count: number): string =>
    `Myra could not read ${count === 1 ? 'this page' : 'these pages'}, so ${count === 1 ? 'it is' : 'they are'} not part of the review.`,
  datesTitle: 'Compare the dates with the original notice',
  datesDetail:
    'Myra shows dates exactly as written and does not work out deadlines. If you are not sure what a date means for you, ask a qualified person.',
  startTitle: 'Review your sample notice',
  startDetail: 'Your plan fills in once the review shows what was found. Until then only general steps are shown.',
  rerunTitle: 'Decide about the earlier review',
  rerunDetail:
    'The document reader was updated, so earlier results are not used in your plan. Document review shows when they will be deleted.',
  unreadableTitle: 'Read the notice yourself',
  unreadableDetail: 'No readable text was found, so nothing was filled in automatically.',
  manualTitle: 'Type the details yourself',
  manualDetail:
    'You can type what the notice says on the document review page. What you type is labelled as provided by you and is not independently verified, and it is used only after you confirm it.',
  unavailableTitle: 'Open document review to see where things stand',
  unavailableDetail: 'Your plan cannot use the review right now, so only general steps are shown.',
};

type Copy = typeof en;

const es: Copy = {
  keepTitle: 'Guarde el aviso original en un lugar seguro',
  keepDetail: 'El original es lo que cuenta. Consérvelo sin cambios para comparar con él lo que muestre Myra.',
  courtTitle: 'Consulte los registros judiciales en los sitios oficiales',
  courtDetail: 'Si necesita registros judiciales, la guía explica dónde buscar. Myra no los busca por usted.',
  courtLink: 'Abrir la guía de consulta oficial',
  helpTitle: 'Consulte a una persona calificada sobre su situación',
  helpDetail:
    'Si tiene preguntas sobre lo que el aviso significa para usted, una organización de ayuda legal o un abogado calificado puede ayudarle.',
  openReview: 'Abrir la revisión de documentos',
  checkTitle: (count) => (count === 1 ? 'Revise el dato que Myra encontró' : `Revise los ${count} datos que Myra encontró`),
  checkDetail: 'Confirme cada uno con el aviso original o corríjalo. Nada se considera revisado hasta que usted lo haga.',
  findTitle: (label) => `Busque usted: ${label.toLowerCase()}`,
  findUnreadPages: 'Myra no lo encontró en las páginas que pudo leer. Puede estar en una página que no se leyó.',
  findNotThere: 'Myra no lo encontró en el texto legible. Puede que el aviso no lo incluya.',
  readTitle: (pages) =>
    pages.length === 1
      ? `Lea usted la página ${pages[0]}`
      : `Lea usted las páginas ${pages.slice(0, -1).join(', ')} y ${pages[pages.length - 1]}`,
  readDetail: (count) =>
    count === 1
      ? 'Myra no pudo leer esta página, así que no forma parte de la revisión.'
      : 'Myra no pudo leer estas páginas, así que no forman parte de la revisión.',
  datesTitle: 'Compare las fechas con el aviso original',
  datesDetail:
    'Myra muestra las fechas tal como están escritas y no calcula plazos. Si no está seguro de lo que significa una fecha, consulte a una persona calificada.',
  startTitle: 'Revise su aviso de ejemplo',
  startDetail: 'Su plan se completa cuando la revisión muestre lo que se encontró. Hasta entonces solo hay pasos generales.',
  rerunTitle: 'Decida sobre la revisión anterior',
  rerunDetail:
    'El lector de documentos se actualizó, así que los resultados anteriores no se usan en su plan. La revisión de documentos muestra cuándo se eliminarán.',
  unreadableTitle: 'Lea usted el aviso',
  unreadableDetail: 'No se encontró texto legible, así que no se completó nada automáticamente.',
  manualTitle: 'Escriba usted los datos',
  manualDetail:
    'Puede escribir lo que dice el aviso en la página de revisión de documentos. Lo que escriba se marca como proporcionado por usted, no se verifica de forma independiente y se usa solo después de que lo confirme.',
  unavailableTitle: 'Abra la revisión de documentos para ver cómo va',
  unavailableDetail: 'Su plan no puede usar la revisión ahora, así que solo muestra pasos generales.',
  checkedTitle: 'Revise los datos que encontró Myra',
  replyTitle: 'Prepare una respuesta al aviso',
  replyDetail: 'Myra puede ayudarle a escribir un borrador que usted aprueba. Preparar una respuesta no la envía.',
  replyLink: 'Abrir la ayuda con el aviso de empleo',
  sendTitle: 'Envíe su respuesta, si decide hacerlo',
  sendDetail: 'Esta aplicación no puede enviar nada. Márquelo solo después de haberlo enviado usted.',
  saveTitle: 'Guarde un recurso que quiera consultar después',
  saveDetail: 'Conserve una fuente o una organización en su cuenta para volver a encontrarla.',
  saveLink: 'Abrir el apoyo legal',
  attendTitle: 'Asista a su cita en el tribunal, si tiene una',
  attendDetail: 'Confirme la fecha y el lugar con el tribunal. Márquelo solo después de haber ido.',
};

const COPY: Record<Language, Copy> = { en, es };

const generalStep = (
  id: string,
  title: string,
  detail: string,
  link?: { link: PlanLink; linkLabel: string },
): PlanStep => ({ id, title, detail, origin: 'general', status: 'to-do', ...link });

const generalSteps = (copy: Copy, kind: DemoDocumentKind): PlanStep[] => [
  { id: 'keep-original', title: copy.keepTitle, detail: copy.keepDetail, origin: 'general', status: 'to-do' },
  {
    id: 'court-records',
    title: copy.courtTitle,
    detail: copy.courtDetail,
    origin: 'general',
    status: 'to-do',
    link: 'court-records',
    linkLabel: copy.courtLink,
  },
  { id: 'qualified-help', title: copy.helpTitle, detail: copy.helpDetail, origin: 'general', status: 'to-do' },
  // Preparing and sending are separate on purpose: only the person knows about sending.
  ...(kind === 'employment-notice'
    ? [
        generalStep('prepare-reply', copy.replyTitle, copy.replyDetail, { link: 'employment', linkLabel: copy.replyLink }),
        generalStep('send-reply', copy.sendTitle, copy.sendDetail),
      ]
    : []),
  generalStep('save-resource', copy.saveTitle, copy.saveDetail, { link: 'legal-support', linkLabel: copy.saveLink }),
  ...(kind === 'court-notice' ? [generalStep('attend-court', copy.attendTitle, copy.attendDetail)] : []),
];

function withheldPages(extraction: Extraction): number[] {
  if (extraction.status === 'error') return [];
  return extraction.pages.filter((p) => p.state !== 'text' && p.state !== 'blank').map((p) => p.page);
}

function readySteps(extraction: ReadyExtraction, lang: Language): PlanStep[] {
  const copy = COPY[lang];
  const steps: PlanStep[] = [];
  const unchecked = extraction.fields.filter((f) => f.state === 'extracted');
  // The step stays once everything found has been checked, so it can show as done.
  const found = extraction.fields.some((f) => f.originalValue !== null && f.state !== 'unknown');
  if (unchecked.length > 0 || found) {
    steps.push({
      id: 'check-details',
      title: unchecked.length > 0 ? copy.checkTitle(unchecked.length) : copy.checkedTitle,
      detail: copy.checkDetail,
      origin: 'your-review',
      status: 'to-do',
      link: 'review',
      linkLabel: copy.openReview,
    });
  }
  // Only details that were looked for and not found; withheld candidates are
  // already covered by the review screen's own warning.
  for (const field of extraction.fields) {
    if (field.state !== 'unknown' || field.originalValue !== null) continue;
    if (field.unknownReason !== 'not-found' && field.unknownReason !== 'not-found-in-extracted-pages') continue;
    steps.push({
      id: `find-${field.key}`,
      title: copy.findTitle(JOURNEY_COPY[lang].fields[field.key]),
      detail: field.unknownReason === 'not-found-in-extracted-pages' ? copy.findUnreadPages : copy.findNotThere,
      origin: 'your-review',
      status: 'to-do',
    });
  }
  const notRead = withheldPages(extraction);
  if (notRead.length > 0) {
    steps.push({
      id: 'read-pages',
      title: copy.readTitle(notRead),
      detail: copy.readDetail(notRead.length),
      origin: 'your-review',
      status: 'to-do',
    });
  }
  if (extraction.fields.some((f) => f.key === 'stated-date' && f.state !== 'unknown')) {
    steps.push({
      id: 'compare-dates',
      title: copy.datesTitle,
      detail: copy.datesDetail,
      origin: 'your-review',
      status: 'to-do',
    });
  }
  return steps;
}

function reviewSteps(load: ExtractionLoad, lang: Language): PlanStep[] {
  const copy = COPY[lang];
  switch (load.kind) {
    case 'none':
      return [
        {
          id: 'start-review',
          title: copy.startTitle,
          detail: copy.startDetail,
          origin: 'general',
          status: 'to-do',
          link: 'review',
          linkLabel: copy.openReview,
        },
      ];
    case 'upgrade-invalidated':
      return [
        {
          id: 'rerun-review',
          title: copy.rerunTitle,
          detail: copy.rerunDetail,
          origin: 'your-review',
          status: 'to-do',
          link: 'review',
          linkLabel: copy.openReview,
        },
      ];
    case 'loaded': {
      const { extraction } = load;
      if (extraction.status === 'ready') return readySteps(extraction, lang);
      if (extraction.status === 'unsupported') {
        return [
          {
            id: 'read-yourself',
            title: copy.unreadableTitle,
            detail: copy.unreadableDetail,
            origin: 'your-review',
            status: 'to-do',
          },
          {
            id: 'manual-entry',
            title: copy.manualTitle,
            detail: copy.manualDetail,
            origin: 'your-review',
            status: 'to-do',
            link: 'review',
            linkLabel: copy.openReview,
          },
        ];
      }
      break;
    }
    default:
      break;
  }
  return [
    {
      id: 'review-unavailable',
      title: copy.unavailableTitle,
      detail: copy.unavailableDetail,
      origin: 'your-review',
      status: 'to-do',
      link: 'review',
      linkLabel: copy.openReview,
    },
  ];
}

/**
 * Possible next steps for the fictional case, built only from what the review
 * shows. It never states a deadline, eligibility or outcome; dated details are
 * sent back to the original notice and to qualified help.
 */
export function buildActionPlan(
  load: ExtractionLoad,
  lang: Language = 'en',
  kind: DemoDocumentKind = 'employment-notice',
): PlanStep[] {
  if (load.kind === 'loading') return [];
  return [...reviewSteps(load, lang), ...generalSteps(COPY[lang], kind)];
}
