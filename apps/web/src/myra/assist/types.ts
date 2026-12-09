/**
 * Shared types for Myra's website-assistance framework (Phase 2, stage 1).
 *
 * Everything Myra can ask the application to do is described here. Nothing in
 * this framework accepts a free-form selector, script or text from Myra: she
 * names a fixed section or a registered control id, and the app decides.
 */

/** The only tools the assistance framework answers. */
export type AssistToolName = 'navigate_to_section' | 'highlight_control' | 'press_control' | 'get_page_state' | TourToolName;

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
