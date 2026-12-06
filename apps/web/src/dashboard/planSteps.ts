import { FIELD_LABELS } from './DocumentReview';
import type { Extraction, ExtractionLoad, ReadyExtraction } from './extractionTypes';

/** In-app pages a plan step may point to. Steps never link off-site. */
export type PlanLink = 'review' | 'court-records';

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

const GENERAL_STEPS: readonly PlanStep[] = [
  {
    id: 'keep-original',
    title: 'Keep the original notice somewhere safe',
    detail: 'The original is what counts. Keep it unchanged so you can check anything Myra shows against it.',
    origin: 'general',
    status: 'to-do',
  },
  {
    id: 'court-records',
    title: 'Look up court records on the official sites',
    detail: 'If you need court records, the guide explains where to look. Myra does not search them for you.',
    origin: 'general',
    status: 'to-do',
    link: 'court-records',
    linkLabel: 'Open the official lookup guide',
  },
  {
    id: 'qualified-help',
    title: 'Ask a qualified person about your situation',
    detail:
      'If you have questions about what the notice means for you, a legal aid organization or a qualified lawyer can help.',
    origin: 'general',
    status: 'to-do',
  },
];

function pageList(pages: number[]): string {
  if (pages.length === 1) return `page ${pages[0]}`;
  return `pages ${pages.slice(0, -1).join(', ')} and ${pages[pages.length - 1]}`;
}

function withheldPages(extraction: Extraction): number[] {
  if (extraction.status === 'error') return [];
  return extraction.pages.filter((p) => p.state !== 'text' && p.state !== 'blank').map((p) => p.page);
}

function readySteps(extraction: ReadyExtraction): PlanStep[] {
  const steps: PlanStep[] = [];
  const unchecked = extraction.fields.filter((f) => f.state === 'extracted');
  if (unchecked.length > 0) {
    steps.push({
      id: 'check-details',
      title: `Check the ${unchecked.length} ${unchecked.length === 1 ? 'detail' : 'details'} Myra found`,
      detail: 'Confirm each one against the original notice, or correct it. Nothing is treated as checked until you do.',
      origin: 'your-review',
      status: 'to-do',
      link: 'review',
      linkLabel: 'Open document review',
    });
  }
  // Only details that were looked for and not found; withheld candidates are
  // already covered by the review screen's own warning.
  for (const field of extraction.fields) {
    if (field.state !== 'unknown' || field.originalValue !== null) continue;
    if (field.unknownReason !== 'not-found' && field.unknownReason !== 'not-found-in-extracted-pages') continue;
    steps.push({
      id: `find-${field.key}`,
      title: `Look for the ${FIELD_LABELS[field.key].toLowerCase()} yourself`,
      detail:
        field.unknownReason === 'not-found-in-extracted-pages'
          ? 'Myra did not find it in the pages it could read. It may be on a page that was not read.'
          : 'Myra did not find it in the readable text. The notice may not include it.',
      origin: 'your-review',
      status: 'to-do',
    });
  }
  const notRead = withheldPages(extraction);
  if (notRead.length > 0) {
    steps.push({
      id: 'read-pages',
      title: `Read ${pageList(notRead)} yourself`,
      detail: `Myra could not read ${notRead.length === 1 ? 'this page' : 'these pages'}, so ${notRead.length === 1 ? 'it is' : 'they are'} not part of the review.`,
      origin: 'your-review',
      status: 'to-do',
    });
  }
  if (extraction.fields.some((f) => f.key === 'stated-date' && f.state !== 'unknown')) {
    steps.push({
      id: 'compare-dates',
      title: 'Compare the dates with the original notice',
      detail:
        'Myra shows dates exactly as written and does not work out deadlines. If you are not sure what a date means for you, ask a qualified person.',
      origin: 'your-review',
      status: 'to-do',
    });
  }
  return steps;
}

function reviewSteps(load: ExtractionLoad): PlanStep[] {
  switch (load.kind) {
    case 'none':
      return [
        {
          id: 'start-review',
          title: 'Review the fictional sample notice',
          detail: 'Your plan fills in once the review shows what was found. Until then only general steps are shown.',
          origin: 'general',
          status: 'to-do',
          link: 'review',
          linkLabel: 'Open document review',
        },
      ];
    case 'upgrade-invalidated':
      return [
        {
          id: 'rerun-review',
          title: 'Decide about the earlier review',
          detail:
            'The document reader was updated, so earlier results are not used in your plan. Document review shows when they will be deleted.',
          origin: 'your-review',
          status: 'to-do',
          link: 'review',
          linkLabel: 'Open document review',
        },
      ];
    case 'loaded': {
      const { extraction } = load;
      if (extraction.status === 'ready') return readySteps(extraction);
      if (extraction.status === 'unsupported') {
        return [
          {
            id: 'read-yourself',
            title: 'Read the notice yourself',
            detail: 'No readable text was found, so nothing was filled in automatically.',
            origin: 'your-review',
            status: 'to-do',
          },
          {
            id: 'manual-entry',
            title: 'Type the details yourself',
            detail:
              'You can type what the notice says on the document review page. What you type is labelled as provided by you and is not independently verified, and it is used only after you confirm it.',
            origin: 'your-review',
            status: 'to-do',
            link: 'review',
            linkLabel: 'Open document review',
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
      title: 'Open document review to see where things stand',
      detail: 'Your plan cannot use the review right now, so only general steps are shown.',
      origin: 'your-review',
      status: 'to-do',
      link: 'review',
      linkLabel: 'Open document review',
    },
  ];
}

/**
 * Possible next steps for the fictional case, built only from what the review
 * shows. It never states a deadline, eligibility or outcome; dated details are
 * sent back to the original notice and to qualified help.
 */
export function buildActionPlan(load: ExtractionLoad): PlanStep[] {
  if (load.kind === 'loading') return [];
  return [...reviewSteps(load), ...GENERAL_STEPS];
}
