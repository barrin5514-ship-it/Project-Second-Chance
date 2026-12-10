import { describe, expect, it } from 'vitest';
import {
  canDownload,
  gateApproved,
  gateCaseChanged,
  gateLanguageChanged,
  gatePreviewed,
  initialGate,
  reportStatus,
} from './reportGate';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const preview = (digest: string) => ({ digest, sections: [{ id: 's', title: 'T', lines: ['x'] }] });

describe('the report approval gate', () => {
  it('cannot download before anything is previewed or approved', () => {
    expect(canDownload(initialGate, 'en')).toBe(false);
    expect(reportStatus(initialGate)).toBe('none');
  });

  it('cannot download a preview that has not been approved', () => {
    const state = gatePreviewed(initialGate, preview(A), 'en');
    expect(reportStatus(state)).toBe('previewed');
    expect(canDownload(state, 'en')).toBe(false);
  });

  it('can download once the exact previewed digest is approved', () => {
    const state = gateApproved(gatePreviewed(initialGate, preview(A), 'en'), A);
    expect(reportStatus(state)).toBe('approved');
    expect(canDownload(state, 'en')).toBe(true);
  });

  it('ignores an approval of a digest that is not the one previewed', () => {
    const state = gateApproved(gatePreviewed(initialGate, preview(A), 'en'), B);
    expect(state.approvedDigest).toBeNull();
    expect(canDownload(state, 'en')).toBe(false);
    expect(gateApproved(initialGate, A).approvedDigest).toBeNull();
  });

  it('resets the preview and the approval when the case changes, and says so', () => {
    const approved = gateApproved(gatePreviewed(initialGate, preview(A), 'en'), A);
    const changed = gateCaseChanged(approved);
    expect(changed.preview).toBeNull();
    expect(changed.approvedDigest).toBeNull();
    expect(changed.resetNotice).toBe(true);
    expect(canDownload(changed, 'en')).toBe(false);
    // Nothing to reset, nothing to announce.
    expect(gateCaseChanged(initialGate).resetNotice).toBe(false);
  });

  it('does not carry an old approval onto a new preview', () => {
    const approved = gateApproved(gatePreviewed(initialGate, preview(A), 'en'), A);
    const again = gatePreviewed(approved, preview(A), 'en');
    expect(again.approvedDigest).toBeNull();
    expect(canDownload(again, 'en')).toBe(false);
  });

  it('cannot download in a language other than the one that was previewed and approved', () => {
    const approved = gateApproved(gatePreviewed(initialGate, preview(A), 'en'), A);
    expect(canDownload(approved, 'es')).toBe(false);
    const switched = gateLanguageChanged(approved, 'es');
    expect(switched.preview).toBeNull();
    expect(switched.approvedDigest).toBeNull();
    expect(gateLanguageChanged(approved, 'en')).toBe(approved);
  });

  it('clears the reset notice when a new preview is made', () => {
    const changed = gateCaseChanged(gateApproved(gatePreviewed(initialGate, preview(A), 'en'), A));
    expect(gatePreviewed(changed, preview(B), 'en').resetNotice).toBe(false);
  });
});
