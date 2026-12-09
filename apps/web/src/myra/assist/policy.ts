import { isAllowedSection } from '../liveJourneyActions';
import { lookupControl } from './registry';

/** What Myra asked for, before anything is looked up in the page. Values are untrusted. */
export type AssistRequest =
  | { readonly kind: 'navigate'; readonly section: unknown }
  | { readonly kind: 'highlight'; readonly control: unknown }
  | { readonly kind: 'press'; readonly control: unknown }
  | { readonly kind: 'page-state' };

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
  }
}
