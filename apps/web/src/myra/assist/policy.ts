import { isAllowedSection } from '../liveJourneyActions';
import { lookupDocumentType } from './documents';
import { lookupField, validateFieldText } from './forms';
import { isCaseItemId } from './caseItems';
import { lookupControl } from './registry';

/** What Myra asked for, before anything is looked up in the page. Values are untrusted. */
export type AssistRequest =
  | { readonly kind: 'navigate'; readonly section: unknown }
  | { readonly kind: 'highlight'; readonly control: unknown }
  | { readonly kind: 'press'; readonly control: unknown }
  | { readonly kind: 'page-state' }
  /** Stage 2. */
  | { readonly kind: 'select-document-type'; readonly type: unknown }
  /** `bind` is set only by the app, from the card the person saw; Myra cannot send it. */
  | { readonly kind: 'propose-field'; readonly field: unknown; readonly text: unknown; readonly bind?: string }
  /** `expect` is set only by the app, from the card the person saw; Myra cannot send it. */
  | { readonly kind: 'save-field'; readonly field: unknown; readonly expect?: string; readonly bind?: string }
  /** Case Review: the id of an event or concern is untrusted text until it is found on the page. */
  | { readonly kind: 'case-open' }
  | { readonly kind: 'case-status' }
  | { readonly kind: 'case-go-to-event'; readonly event: unknown }
  | { readonly kind: 'case-highlight-evidence'; readonly item: unknown }
  | { readonly kind: 'case-explain-event'; readonly event: unknown };

export type Decision =
  | { readonly outcome: 'run' }
  | { readonly outcome: 'confirm' }
  | { readonly outcome: 'reject'; readonly reason: string };

const RUN: Decision = { outcome: 'run' };
const CONFIRM: Decision = { outcome: 'confirm' };

/**
 * The single place the tier policy is applied (see registry.ts for the table).
 * `granted` is whether the person turned assistance on for this live session.
 *
 *  - Unlisted section or control, or an action not approved for that control: reject.
 *  - Tier 0 action: run when granted, otherwise confirm first.
 *  - Tier 1 press: confirm first, always.
 *  - Pointing is display-only, so it is tier 0 even for a control that
 *    pressing would put in tier 1 (a save button).
 */
export function decide(request: AssistRequest, granted: boolean): Decision {
  switch (request.kind) {
    case 'navigate':
      if (!isAllowedSection(request.section)) return { outcome: 'reject', reason: 'unsupported_section' };
      return granted ? RUN : CONFIRM;
    case 'highlight': {
      const control = lookupControl(request.control);
      if (control === undefined || !control.actions.includes('highlight')) return { outcome: 'reject', reason: 'unknown_control' };
      return granted ? RUN : CONFIRM;
    }
    case 'press': {
      const control = lookupControl(request.control);
      if (control === undefined || !control.actions.includes('press')) return { outcome: 'reject', reason: 'control_not_pressable' };
      if (control.tier === 1) return CONFIRM;
      return granted ? RUN : CONFIRM;
    }
    case 'page-state':
      return granted ? RUN : { outcome: 'reject', reason: 'assistance_not_authorised' };
    // Stage 2. A document type is tier 0, like opening a tab. Filling or saving a
    // field is tier 1: it always asks, and it is only taken inside an authorised
    // session, so turning assistance off also withdraws a pending proposal.
    case 'select-document-type':
      if (lookupDocumentType(request.type) === undefined) return { outcome: 'reject', reason: 'unknown_document_type' };
      return granted ? RUN : CONFIRM;
    case 'propose-field': {
      const field = lookupField(request.field);
      if (field === undefined) return { outcome: 'reject', reason: 'unknown_field' };
      const checked = validateFieldText(field, request.text);
      if (!checked.ok) return { outcome: 'reject', reason: `text_${checked.reason}` };
      return granted ? CONFIRM : { outcome: 'reject', reason: 'assistance_not_authorised' };
    }
    case 'save-field': {
      const field = lookupField(request.field);
      if (field === undefined) return { outcome: 'reject', reason: 'unknown_field' };
      if (field.kind !== 'correction') return { outcome: 'reject', reason: 'field_not_savable' };
      return granted ? CONFIRM : { outcome: 'reject', reason: 'assistance_not_authorised' };
    }
    case 'case-open':
      return granted ? CONFIRM : { outcome: 'reject', reason: 'assistance_not_authorised' };
    case 'case-status':
      return granted ? RUN : { outcome: 'reject', reason: 'assistance_not_authorised' };
    case 'case-go-to-event':
    case 'case-explain-event':
      if (!granted) return { outcome: 'reject', reason: 'assistance_not_authorised' };
      return isCaseItemId(request.event) ? RUN : { outcome: 'reject', reason: 'unknown_case_item' };
    case 'case-highlight-evidence':
      if (!granted) return { outcome: 'reject', reason: 'assistance_not_authorised' };
      return isCaseItemId(request.item) ? RUN : { outcome: 'reject', reason: 'unknown_case_item' };
  }
}
