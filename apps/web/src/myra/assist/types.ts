/**
 * Shared types for Myra's website-assistance framework (Phase 2, stage 1).
 *
 * Everything Myra can ask the application to do is described here. Nothing in
 * this framework accepts a free-form selector, script or text from Myra: she
 * names a fixed section or a registered control id, and the app decides.
 */

/** The only tools the assistance framework answers. */
export type AssistToolName =
  | 'navigate_to_section'
  | 'highlight_control'
  | 'press_control'
  | 'get_page_state'
  // Stage 2: document types, form edits, multistep walkthroughs.
  | 'select_document_type'
  | 'propose_field_value'
  | 'save_field_value'
  | 'workflow_start'
  | 'workflow_next'
  | 'workflow_status'
  | 'workflow_stop'
  | CaseToolName
  | TourToolName;

/** Case Review (docs/planning/CASE-REVIEW-SPEC-2026-12-09.md): the practice case screen's tools. */
export type CaseToolName =
  | 'case_review_open'
  | 'case_review_status'
  | 'case_go_to_event'
  | 'case_highlight_evidence'
  | 'case_explain_event';

/** Stage 3: the website tour's tools (see ../tour). */
export type TourToolName = 'start_tour' | 'tour_next' | 'tour_stop' | 'tour_status';

export type ActionStatus = 'done' | 'failed' | 'rejected' | 'needs_confirmation' | 'declined';

/**
 * What the application itself checked before reporting. 'none' is the only
 * value allowed on a result that is not 'done'; a 'done' result must carry one
 * of the others (see guardResult).
 */
export type VerifiedBy =
  | 'route-and-page'
  | 'element-highlighted'
  | 'control-state'
  | 'page-read'
  /** Stage 3: the app read its own tour state back (which stop is open, or that none is). */
  | 'tour-state'
  // Stage 2: a chosen document type, a value read back from a field, a saved
  // state read back after a save, a walkthrough step the app verified.
  | 'document-type'
  | 'field-value'
  | 'saved-state'
  | 'workflow-state'
  | 'none';

/** What Myra and the activity log are told. `done` only ever follows a verification. */
export interface ActionResult {
  readonly status: ActionStatus;
  readonly action: AssistToolName;
  /** One short factual sentence. For anything but 'done' it says nothing changed or what is pending. */
  readonly detail: string;
  readonly verifiedBy: VerifiedBy;
  /** Present only on a verified page read. */
  readonly data?: Readonly<Record<string, unknown>>;
}

export type AssistLanguage = 'en' | 'es';

/**
 * What a Confirm change card shows for a stage 2 request. Built by the app
 * (never by Myra), so the text on the card is the exact value that will be
 * written. `text` is the person's own words, shown to the person; it is never
 * sent to the provider in a tool result.
 */
export type AssistCard =
  | { readonly kind: 'select-document-type'; readonly type: string }
  /** `bind` names the document on screen when the card was made; Confirm refuses if it has changed. */
  | { readonly kind: 'propose-field'; readonly field: string; readonly text: string; readonly bind?: string }
  | { readonly kind: 'save-field'; readonly field: string; readonly text: string; readonly bind?: string }
  | { readonly kind: 'workflow-advance' }
  /** Opening the practice case creates a stored record in the person's account, so it always needs Confirm. */
  | { readonly kind: 'case-review-open' };

/** Answer for a request that always needs the person's Confirm: a card to show, or a result to return now. */
export type Prepared =
  | { readonly kind: 'card'; readonly card: AssistCard }
  | { readonly kind: 'result'; readonly result: ActionResult };
