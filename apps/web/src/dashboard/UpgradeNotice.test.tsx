import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import UpgradeNotice from './UpgradeNotice';
import type { UpgradeInvalidationNotice } from './extractionTypes';

const DELETION_AT = Date.UTC(2026, 11, 15, 15, 4, 5);
const NOTICE: UpgradeInvalidationNotice = {
  oldExtractorVersions: ['myra-l2-engine/r3+pdfjs-dist@6.5.438'],
  newExtractorVersion: 'myra-l2-engine/r4+pdfjs-dist@6.5.438',
  reviewLoss: true,
  deletionAt: DELETION_AT,
  deletionAtIso: '2026-12-15T15:04:05.000Z',
};

function renderNotice(props: Partial<Parameters<typeof UpgradeNotice>[0]> = {}) {
  const onAcknowledge = vi.fn();
  render(<UpgradeNotice notice={NOTICE} onAcknowledge={onAcknowledge} {...props} />);
  return { onAcknowledge, region: screen.getByRole('region', { name: /document reader was updated/i }) };
}

describe('UpgradeNotice (OD-3 / F-08, CP-P8 Option B)', () => {
  it('names the old reader generation(s) that will be deleted', () => {
    const { region } = renderNotice({
      notice: { ...NOTICE, oldExtractorVersions: ['myra-l2-engine/r2+pdfjs-dist@6.5.438', 'myra-l2-engine/r3+pdfjs-dist@6.5.438'] },
    });
    expect(region).toHaveTextContent('myra-l2-engine/r2+pdfjs-dist@6.5.438');
    expect(region).toHaveTextContent('myra-l2-engine/r3+pdfjs-dist@6.5.438');
  });

  it('shows the exact deletion date and time, in UTC, with a machine-readable instant', () => {
    const { region } = renderNotice();
    expect(region).toHaveTextContent(/December 15, 2026/);
    expect(region).toHaveTextContent(/3:04:05\s?PM UTC/);
    expect(region.querySelector('time')).toHaveAttribute('datetime', '2026-12-15T15:04:05.000Z');
    expect(region).toHaveTextContent(/deleted automatically .* even if you do nothing/i);
  });

  it('says the user’s own checks and corrections will be lost when reviewLoss is true', () => {
    const { region } = renderNotice();
    expect(region).toHaveTextContent(/details you checked or corrected .* will be deleted/i);
  });

  it('does not claim reviews will be lost when reviewLoss is false', () => {
    const { region } = renderNotice({ notice: { ...NOTICE, reviewLoss: false } });
    expect(region).not.toHaveTextContent(/details you checked or corrected .* will be deleted/i);
    expect(region).toHaveTextContent(/you had not checked or corrected any details/i);
  });

  it('is persistent: it offers no dismiss, close or hide control', () => {
    const { region } = renderNotice();
    expect(within(region).queryByRole('button', { name: /dismiss|close|hide|later|ok\b/i })).not.toBeInTheDocument();
    expect(within(region).getAllByRole('button')).toHaveLength(1);
  });

  it('acknowledges only on an explicit, clearly destructive choice and never re-runs by itself', async () => {
    const { region, onAcknowledge } = renderNotice();
    expect(onAcknowledge).not.toHaveBeenCalled();
    const button = within(region).getByRole('button', { name: /delete the earlier review now/i });
    expect(button).toHaveClass('button-danger');
    expect(region).toHaveTextContent(/cannot be undone/i);
    expect(region).toHaveTextContent(/run the review again only if you choose/i);
    await userEvent.click(button);
    expect(onAcknowledge).toHaveBeenCalledTimes(1);
  });

  it('disables the acknowledgement while busy', () => {
    const { region } = renderNotice({ busy: true });
    expect(within(region).getByRole('button', { name: /delete the earlier review now/i })).toBeDisabled();
  });

  it('keeps the original document unchanged and never claims cost or an automatic re-run', () => {
    const { region } = renderNotice();
    expect(region).toHaveTextContent(/original document is not changed/i);
    expect(region).not.toHaveTextContent(/re-?run automatically|charge|fee|paid/i);
  });
});
