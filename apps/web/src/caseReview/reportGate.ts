/**
 * The report's approval gate, as plain state. The download is allowed only
 * while the exact digest that was previewed (in the language it was previewed
 * in) is the digest the person approved. Any change to the case, or to the
 * language, throws the preview and the approval away.
 */
import type { ReportLanguage, ReportPreview } from './types';

export interface ReportGate {
  readonly preview: (ReportPreview & { readonly lang: ReportLanguage }) | null;
  readonly approvedDigest: string | null;
  /** True after a change threw away a preview or an approval, until the next preview. */
  readonly resetNotice: boolean;
}

export const initialGate: ReportGate = { preview: null, approvedDigest: null, resetNotice: false };

/** A new preview never inherits an earlier approval: approving is always the person's own step. */
export const gatePreviewed = (_state: ReportGate, preview: ReportPreview, lang: ReportLanguage): ReportGate => ({
  preview: { ...preview, lang },
  approvedDigest: null,
  resetNotice: false,
});

export const gateApproved = (state: ReportGate, digest: string): ReportGate =>
  state.preview !== null && state.preview.digest === digest ? { ...state, approvedDigest: digest } : state;

export function gateCaseChanged(state: ReportGate): ReportGate {
  const hadSomething = state.preview !== null || state.approvedDigest !== null;
  return { preview: null, approvedDigest: null, resetNotice: hadSomething || state.resetNotice };
}

export const gateLanguageChanged = (state: ReportGate, lang: ReportLanguage): ReportGate =>
  state.preview === null || state.preview.lang === lang ? state : gateCaseChanged(state);

export const canDownload = (state: ReportGate, lang: ReportLanguage): boolean =>
  state.preview !== null &&
  state.preview.lang === lang &&
  state.approvedDigest !== null &&
  state.approvedDigest === state.preview.digest;

export const reportStatus = (state: ReportGate): 'none' | 'previewed' | 'approved' =>
  state.preview === null ? 'none' : state.approvedDigest === state.preview.digest ? 'approved' : 'previewed';
