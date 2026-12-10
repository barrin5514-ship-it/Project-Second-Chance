import type { DashboardView } from '../dashboard/DashboardApp';
import { navigateApp } from '../shell/appNavigation';
import type { AssistCard } from './assist/types';

/** The only application sections Myra may navigate to. */
export const LIVE_SECTIONS: Record<string, { view: DashboardView; path: string; label: string }> = {
  dashboard: { view: 'home', path: '/dashboard', label: 'Dashboard' },
  document_review: { view: 'review', path: '/dashboard/review', label: 'Document review' },
  employment_notice: { view: 'employment', path: '/dashboard/employment-notice', label: 'Employment notice' },
  action_plan: { view: 'action-plan', path: '/dashboard/action-plan', label: 'Action plan' },
  legal_support: { view: 'legal-support', path: '/dashboard/legal-support', label: 'Legal Support Center' },
  court_records: { view: 'court-records', path: '/dashboard/court-records', label: 'Court records' },
  privacy: { view: 'privacy', path: '/dashboard/privacy', label: 'Privacy and your data' },
  myra: { view: 'assistant', path: '/dashboard/assistant', label: 'Myra assistant' },
  case_review: { view: 'case-review', path: '/dashboard/case-review', label: 'Case Review' },
};

export type LiveSection = keyof typeof LIVE_SECTIONS;

export type LiveAction =
  | { readonly type: 'navigate'; readonly section: LiveSection }
  | { readonly type: 'add-to-draft'; readonly text: string }
  | {
      readonly type: 'prefill-review-correction';
      readonly field: 'organization-name' | 'case-number' | 'court-name';
      readonly text: string;
    }
  /** Registered control ids only (see assist/registry.ts); carried out by the assist executor, not by page listeners. */
  | { readonly type: 'highlight-control'; readonly control: string }
  | { readonly type: 'press-control'; readonly control: string }
  /** Stage 2 (document type, field value, field save, walkthrough step): carried out by the assist executor or engine, never by page listeners. */
  | { readonly type: 'assist-card'; readonly card: AssistCard };

export const REVIEW_CORRECTION_FIELDS = ['organization-name', 'case-number', 'court-name'] as const;

export interface LiveActionRequest {
  readonly action: LiveAction;
  readonly description: string;
  /** A page offered because the person asked for a draft and no draft box is open. */
  readonly forDraft?: boolean;
  /** The document on screen when a draft or correction proposal was made; Confirm refuses if it has changed. */
  readonly bind?: string;
}

type Listener = (request: LiveActionRequest) => boolean;
const listeners = new Set<Listener>();

export function subscribeLiveAction(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Dispatch a Myra-initiated action only after the user confirms it in the UI.
 * A listener may handle the action; otherwise a navigation goes to the
 * allowlisted same-origin path through the shell router. Unknown actions are
 * refused.
 */
export function dispatchLiveAction(request: LiveActionRequest): boolean {
  let handled = false;
  for (const listener of listeners) {
    if (listener(request)) handled = true;
  }
  if (handled) return true;
  if (request.action.type === 'navigate') {
    const section = LIVE_SECTIONS[request.action.section];
    if (section && typeof window !== 'undefined') {
      // Inside the persistent shell this swaps only the page, keeping the live
      // session, captions and transcript; it is not a document reload.
      navigateApp(section.path);
      return true;
    }
  }
  return false;
}

let openDraftEditors = 0;

/** The draft box announces itself, so a request is only offered where it can be carried out. */
export function registerDraftEditor(): () => void {
  openDraftEditors += 1;
  let open = true;
  return () => {
    if (open) openDraftEditors -= 1;
    open = false;
  };
}

export function isDraftEditorOpen(): boolean {
  return openDraftEditors > 0;
}

export function isAllowedSection(value: unknown): value is LiveSection {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LIVE_SECTIONS, value);
}

/** Fresh copy of the client-tool definitions the Anam persona needs. */
export function liveJourneyTools(): readonly Record<string, unknown>[] {
  return [
    {
      type: 'client',
      name: 'navigate_to_section',
      description:
        'Navigate the user to one supported application section after the user has explicitly asked to go there, or while the person has turned on "Let Myra guide me around the site". Never use it otherwise. Say the page is open only when the result status is done. If the result says awaiting_user_confirmation or needs_confirmation, the app is asking the person to confirm and nothing has changed yet.',
      parameters: {
        type: 'object',
        properties: {
          section: {
            type: 'string',
            enum: Object.keys(LIVE_SECTIONS),
            description: 'The supported application section to open.',
          },
        },
        required: ['section'],
      },
    },
    {
      type: 'client',
      name: 'propose_draft_response',
      description:
        'Propose text for the supported draft-response field after the user has described what they want to say. The app will read the proposal back and ask the user to confirm or cancel before filling the field. Never include passwords, government identifiers or information the user has not provided.',
      parameters: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
            description: 'Plain text to propose for the draft response. It must be based only on information the user supplied.',
            maxLength: 4000,
          },
        },
        required: ['text'],
      },
    },
    {
      type: 'client',
      name: 'propose_review_correction',
      description:
        'Propose a corrected value for one supported document-review field after the user has told you what the document says. Only use it for the organization name, case or reference number, or court name. The app will ask the user to confirm, open the editable field with the proposed text, and require the user to save the correction. Never use it for extracted legal conclusions, eligibility or deadlines.',
      parameters: {
        type: 'object',
        properties: {
          field: {
            type: 'string',
            enum: ['organization-name', 'case-number', 'court-name'],
            description: 'The supported review field to prefill.',
          },
          text: {
            type: 'string',
            description: 'Plain text the user provided for this field.',
            maxLength: 2000,
          },
        },
        required: ['field', 'text'],
      },
    },
  ];
}

export function describeLiveAction(action: LiveAction): string {
  if (action.type === 'navigate') return `Open ${LIVE_SECTIONS[action.section]?.label ?? 'an unsupported section'}`;
  if (action.type === 'prefill-review-correction') return 'Open a document-review field with this proposed correction';
  if (action.type === 'highlight-control') return 'Point at a control on this page';
  if (action.type === 'press-control') return 'Press a control on this page';
  // The card's own description (assist/describe.ts) is what Myra and the person are shown.
  if (action.type === 'assist-card') return 'Confirm an app action';
  return 'Add these words to the draft response';
}
