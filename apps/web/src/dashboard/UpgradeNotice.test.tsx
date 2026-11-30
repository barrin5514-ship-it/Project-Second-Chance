import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import UpgradeNotice from './UpgradeNotice';

function renderNotice(props: Partial<Parameters<typeof UpgradeNotice>[0]> = {}) {
  const onRerun = vi.fn();
  const onDismiss = vi.fn();
  render(
    <UpgradeNotice
      notice={{ phase: 'removal-pending', reviewedFieldCount: 2 }}
      onRerun={onRerun}
      onDismiss={onDismiss}
      {...props}
    />,
  );
  return { onRerun, onDismiss, region: screen.getByRole('region', { name: /document reader was updated/i }) };
}

describe('UpgradeNotice (OD-3 / F-08, UI-only)', () => {
  it('warns before removal, with the count of reviewed details and the original kept', () => {
    const { region } = renderNotice();
    expect(region).toHaveTextContent(/2 details you checked or corrected will be removed/i);
    expect(region).toHaveTextContent(/original document is not changed/i);
    expect(region).toHaveTextContent(/nothing is removed or re-read until you choose/i);
  });

  it('only re-runs on an explicit choice that names the removal', async () => {
    const { region, onRerun, onDismiss } = renderNotice();
    expect(onRerun).not.toHaveBeenCalled();
    await userEvent.click(within(region).getByRole('button', { name: /remove the earlier review and run it again/i }));
    expect(onRerun).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
    // While reviews still exist the notice cannot be dismissed away.
    expect(within(region).queryByRole('button', { name: /dismiss/i })).not.toBeInTheDocument();
  });

  it('uses singular wording for one reviewed detail and general wording when the count is unknown', () => {
    const { region } = renderNotice({ notice: { phase: 'removal-pending', reviewedFieldCount: 1 } });
    expect(region).toHaveTextContent(/1 detail you checked or corrected will be removed/i);
  });

  it('does not invent a count it does not have', () => {
    const { region } = renderNotice({ notice: { phase: 'removal-pending', reviewedFieldCount: null } });
    expect(region).toHaveTextContent(/any details you checked or corrected will be removed/i);
    expect(region).not.toHaveTextContent(/\d+ details?/i);
  });

  it('explains an already-completed removal and lets the user dismiss or re-run', async () => {
    const { region, onRerun, onDismiss } = renderNotice({ notice: { phase: 'removed', reviewedFieldCount: 3 } });
    expect(region).toHaveTextContent(/3 details you checked or corrected were removed/i);
    expect(region).toHaveTextContent(/original document is not changed/i);
    await userEvent.click(within(region).getByRole('button', { name: /dismiss this notice/i }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    await userEvent.click(within(region).getByRole('button', { name: /run the review again/i }));
    expect(onRerun).toHaveBeenCalledTimes(1);
  });

  it('disables its actions while busy', () => {
    const { region } = renderNotice({ busy: true });
    expect(within(region).getByRole('button', { name: /remove the earlier review/i })).toBeDisabled();
  });

  it('never claims a server, automatic re-run or cost', () => {
    const { region } = renderNotice();
    expect(region).not.toHaveTextContent(/automatically|charge|fee|paid/i);
  });
});
